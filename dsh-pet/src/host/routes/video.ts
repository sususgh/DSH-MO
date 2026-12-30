/**
 * 视频附件分片上传：将大视频作为 DSH 通用持久文件附件保存。
 *
 * 不把整段视频读入内存；浏览器按顺序上传小块，完成时通过 ctx.attachments.saveFileStream
 * 交给宿主附件服务。持久引用只包含 attachmentId/name/bytes，不把本机路径写回客户端事件。
 */
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import type { RouteResult } from '../http.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';

const VIDEO_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.ogv': 'video/ogg',
  '.avi': 'video/x-msvideo',
  '.3gp': 'video/3gpp',
});
const UPLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const VIDEO_CHUNK_BYTES = 4 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_ACTIVE_UPLOADS = 4;
const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

interface FileAttachmentRef {
  readonly attachmentId: string;
  readonly name: string;
  readonly bytes: number;
}
interface PetFileSink {
  saveFileStream(input: { data: AsyncIterable<Uint8Array>; name?: string }): Promise<FileAttachmentRef>;
  fileHostPath(ref: FileAttachmentRef): string | undefined;
}
interface UploadMeta {
  uploadId: string;
  name: string;
  mediaType: string;
  expectedBytes: number;
  receivedBytes: number;
  nextChunk: number;
  createdAt: string;
}

const locks = new Map<string, Promise<void>>();

async function withUploadLock<T>(id: string, action: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.then(() => gate);
  locks.set(id, tail);
  await previous;
  try {
    return await action();
  } finally {
    release();
    if (locks.get(id) === tail) locks.delete(id);
  }
}

function jsonBody(body: string | undefined): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(body ?? 'null');
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

function safeDisplayName(raw: unknown): { name: string; mediaType: string } | undefined {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 240) return undefined;
  const leaf = basename(raw.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!leaf || leaf === '.' || leaf === '..') return undefined;
  const mediaType = VIDEO_TYPES[extname(leaf).toLowerCase()];
  return mediaType ? { name: leaf, mediaType } : undefined;
}

function uploadDir(userRoot: string, id: string): string {
  return join(userRoot, 'video-uploads', id);
}
function metaPath(userRoot: string, id: string): string {
  return join(userRoot, 'video-uploads', id + '.json');
}
function chunkPath(userRoot: string, id: string, index: number): string {
  return join(uploadDir(userRoot, id), String(index).padStart(8, '0') + '.chunk');
}
async function pruneAndCountUploads(userRoot: string): Promise<number> {
  const root = join(userRoot, 'video-uploads');
  await mkdir(root, { recursive: true });
  let active = 0;
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json') || entry.name.endsWith('.tmp')) continue;
    const id = entry.name.slice(0, -'.json'.length);
    if (!UPLOAD_ID.test(id)) continue;
    const meta = await readMeta(userRoot, id);
    if (!meta) continue;
    const created = Date.parse(meta.createdAt);
    if (!Number.isFinite(created) || Date.now() - created > UPLOAD_TTL_MS) {
      await rm(uploadDir(userRoot, id), { recursive: true, force: true });
      await rm(metaPath(userRoot, id), { force: true });
      continue;
    }
    active += 1;
  }
  return active;
}

async function readMeta(userRoot: string, id: string): Promise<UploadMeta | undefined> {
  try {
    return JSON.parse(await readFile(metaPath(userRoot, id), 'utf8')) as UploadMeta;
  } catch {
    return undefined;
  }
}
async function writeMeta(userRoot: string, meta: UploadMeta): Promise<void> {
  const target = metaPath(userRoot, meta.uploadId);
  const temporary = target + '.tmp';
  await writeFile(temporary, JSON.stringify(meta), { encoding: 'utf8', flag: 'w' });
  await rename(temporary, target);
}
async function* readChunks(userRoot: string, id: string, count: number): AsyncIterable<Uint8Array> {
  for (let index = 0; index < count; index += 1) {
    const path = chunkPath(userRoot, id, index);
    for await (const chunk of createReadStream(path)) yield new Uint8Array(chunk);
  }
}

export function resolveVideoAttachmentPath(deps: PetRouteDeps, ref: FileAttachmentRef): string | undefined {
  const sink = deps.optionalService('attachments') as PetFileSink | undefined;
  if (typeof sink?.fileHostPath !== 'function') return undefined;
  try {
    return sink.fileHostPath(ref);
  } catch {
    return undefined;
  }
}

export async function handleVideoRoutes(
  deps: PetRouteDeps,
  input: RouteInput,
): Promise<RouteResult | undefined> {
  const { method, rest, body } = input;
  if (!rest.startsWith('vision/video/')) return undefined;
  const sink = deps.optionalService('attachments') as PetFileSink | undefined;
  if (typeof sink?.saveFileStream !== 'function') {
    return { kind: 'text', status: 503, body: 'dsh-pet: durable file attachments are unavailable' };
  }

  if (rest === 'vision/video/start') {
    if (method !== 'POST') return { kind: 'text', status: 405, body: 'dsh-pet: method not allowed' };
    const parsed = jsonBody(body);
    const file = safeDisplayName(parsed?.name);
    const expectedBytes = parsed?.sizeBytes;
    if (!file || !Number.isSafeInteger(expectedBytes) || Number(expectedBytes) <= 0 || Number(expectedBytes) > VIDEO_MAX_BYTES) {
      return { kind: 'text', status: 400, body: 'dsh-pet: invalid video name or size' };
    }
    if (await pruneAndCountUploads(deps.userRoot) >= MAX_ACTIVE_UPLOADS) {
      return { kind: 'text', status: 429, body: 'dsh-pet: too many active video uploads' };
    }
    const uploadId = randomUUID();
    const meta: UploadMeta = {
      uploadId, name: file.name, mediaType: file.mediaType,
      expectedBytes: Number(expectedBytes), receivedBytes: 0, nextChunk: 0,
      createdAt: new Date().toISOString(),
    };
    await mkdir(uploadDir(deps.userRoot, uploadId), { recursive: true });
    await writeMeta(deps.userRoot, meta);
    return { kind: 'json', status: 201, obj: { ok: true, uploadId, chunkBytes: VIDEO_CHUNK_BYTES } };
  }

  if (rest === 'vision/video/chunk') {
    if (method !== 'POST') return { kind: 'text', status: 405, body: 'dsh-pet: method not allowed' };
    const parsed = jsonBody(body);
    const id = typeof parsed?.uploadId === 'string' ? parsed.uploadId : '';
    const index = parsed?.index;
    const encoded = parsed?.data;
    if (!UPLOAD_ID.test(id) || !Number.isSafeInteger(index) || Number(index) < 0 ||
        typeof encoded !== 'string' || encoded.length === 0) {
      return { kind: 'text', status: 400, body: 'dsh-pet: invalid video chunk request' };
    }
    return withUploadLock(id, async () => {
      const meta = await readMeta(deps.userRoot, id);
      if (!meta) return { kind: 'text', status: 404, body: 'dsh-pet: video upload not found' };
      if (Number(index) !== meta.nextChunk) {
        return { kind: 'json', status: 409, obj: { ok: false, expectedChunk: meta.nextChunk } };
      }
      const bytes = Buffer.from(encoded, 'base64');
      if (bytes.length === 0 || bytes.length > VIDEO_CHUNK_BYTES || bytes.toString('base64') !== encoded) {
        return { kind: 'text', status: 400, body: 'dsh-pet: invalid or oversized base64 chunk' };
      }
      if (meta.receivedBytes + bytes.length > meta.expectedBytes) {
        return { kind: 'text', status: 413, body: 'dsh-pet: video exceeds declared size' };
      }
      const stagedChunk = chunkPath(deps.userRoot, id, meta.nextChunk);
      try {
        const existing = await readFile(stagedChunk);
        if (!existing.equals(bytes)) {
          return { kind: 'json', status: 409, obj: { ok: false, expectedChunk: meta.nextChunk, reason: 'chunk-conflict' } };
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        await writeFile(stagedChunk, bytes, { flag: 'wx' });
      }
      meta.receivedBytes += bytes.length;
      meta.nextChunk += 1;
      await writeMeta(deps.userRoot, meta);
      return { kind: 'json', status: 200, obj: { ok: true, receivedBytes: meta.receivedBytes, nextChunk: meta.nextChunk } };
    });
  }

  if (rest === 'vision/video/complete') {
    if (method !== 'POST') return { kind: 'text', status: 405, body: 'dsh-pet: method not allowed' };
    const parsed = jsonBody(body);
    const id = typeof parsed?.uploadId === 'string' ? parsed.uploadId : '';
    if (!UPLOAD_ID.test(id)) return { kind: 'text', status: 400, body: 'dsh-pet: invalid upload id' };
    return withUploadLock(id, async () => {
      const meta = await readMeta(deps.userRoot, id);
      if (!meta) return { kind: 'text', status: 404, body: 'dsh-pet: video upload not found' };
      if (meta.receivedBytes !== meta.expectedBytes || meta.nextChunk === 0) {
        return { kind: 'json', status: 409, obj: { ok: false, expectedBytes: meta.expectedBytes, receivedBytes: meta.receivedBytes } };
      }
      const ref = await sink.saveFileStream({ data: readChunks(deps.userRoot, id, meta.nextChunk), name: meta.name });
      if (ref.bytes !== meta.expectedBytes) {
        return { kind: 'text', status: 500, body: 'dsh-pet: attachment store returned an unexpected byte count' };
      }
      await rm(uploadDir(deps.userRoot, id), { recursive: true, force: true });
      await rm(metaPath(deps.userRoot, id), { force: true });
      return {
        kind: 'json', status: 201,
        obj: { ok: true, attachment: ref, mediaType: meta.mediaType, storage: 'dsh-attachments' },
      };
    });
  }

  if (rest === 'vision/video/abort') {
    if (method !== 'POST') return { kind: 'text', status: 405, body: 'dsh-pet: method not allowed' };
    const parsed = jsonBody(body);
    const id = typeof parsed?.uploadId === 'string' ? parsed.uploadId : '';
    if (!UPLOAD_ID.test(id)) return { kind: 'text', status: 400, body: 'dsh-pet: invalid upload id' };
    await withUploadLock(id, async () => {
      await rm(uploadDir(deps.userRoot, id), { recursive: true, force: true });
      await rm(metaPath(deps.userRoot, id), { force: true });
    });
    return { kind: 'json', status: 200, obj: { ok: true } };
  }

  return { kind: 'text', status: 404, body: 'dsh-pet: unknown video route' };
}
