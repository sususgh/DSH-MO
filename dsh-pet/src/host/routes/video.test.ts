import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { PetRouteDeps, RouteInput } from './types.ts';
import { handleVideoRoutes, resolveVideoAttachmentPath } from './video.ts';

const roots: string[] = [];
function root(): string {
  const value = mkdtempSync(join(tmpdir(), 'dsh-pet-video-test-'));
  roots.push(value);
  return value;
}
afterEach(() => {
  for (const value of roots.splice(0)) rmSync(value, { recursive: true, force: true });
});

function deps(userRoot: string, sink?: Record<string, unknown>): PetRouteDeps {
  return {
    userRoot,
    optionalService: (name: string) => name === 'attachments' ? sink : undefined,
  } as unknown as PetRouteDeps;
}
function input(rest: string, body?: unknown, method = 'POST'): RouteInput {
  return {
    url: new URL('http://127.0.0.1/dsh-pet-7340/' + rest),
    rest, method, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}
function json(result: Awaited<ReturnType<typeof handleVideoRoutes>>) {
  assert.ok(result && result.kind === 'json');
  return result.obj as Record<string, unknown>;
}

describe('handleVideoRoutes — durable chunked video uploads', () => {
  test('stores ordered chunks as one durable DSH file attachment', async () => {
    const userRoot = root();
    const expected = Buffer.from('small-video-fixture-bytes');
    let stored = Buffer.alloc(0);
    const sink = {
      saveFileStream: async ({ data, name }: { data: AsyncIterable<Uint8Array>; name?: string }) => {
        const parts: Buffer[] = [];
        for await (const part of data) parts.push(Buffer.from(part));
        stored = Buffer.concat(parts);
        assert.equal(name, 'clip.mp4');
        return { attachmentId: 'sha256:' + 'a'.repeat(64), name: 'clip.mp4', bytes: stored.length };
      },
      fileHostPath: () => undefined,
    };
    const d = deps(userRoot, sink);
    const started = json(await handleVideoRoutes(d, input('vision/video/start', {
      name: 'clip.mp4', sizeBytes: expected.length,
    })));
    assert.equal(started.ok, true);
    const uploadId = String(started.uploadId);
    const chunk = json(await handleVideoRoutes(d, input('vision/video/chunk', {
      uploadId, index: 0, data: expected.toString('base64'),
    })));
    assert.equal(chunk.receivedBytes, expected.length);
    const completed = json(await handleVideoRoutes(d, input('vision/video/complete', { uploadId })));
    assert.equal(completed.ok, true);
    assert.deepEqual(stored, expected);
    assert.equal((completed.attachment as { bytes: number }).bytes, expected.length);
    assert.equal(completed.mediaType, 'video/mp4');
    assert.equal(resolveVideoAttachmentPath(d, completed.attachment as { attachmentId: string; name: string; bytes: number }), undefined);
  });

  test('rejects unsupported extensions and blank names', async () => {
    const d = deps(root(), { saveFileStream: async () => { throw new Error('must not save'); } });
    for (const name of ['clip.exe', '', '   ']) {
      const result = await handleVideoRoutes(d, input('vision/video/start', { name, sizeBytes: 10 }));
      assert.ok(result && result.kind === 'text');
      assert.equal(result.status, 400);
    }
  });

  test('rejects out-of-order chunks and refuses incomplete completion', async () => {
    const d = deps(root(), { saveFileStream: async () => { throw new Error('must not save'); } });
    const started = json(await handleVideoRoutes(d, input('vision/video/start', {
      name: 'clip.webm', sizeBytes: 8,
    })));
    const uploadId = String(started.uploadId);
    const outOfOrder = await handleVideoRoutes(d, input('vision/video/chunk', {
      uploadId, index: 1, data: Buffer.from('12345678').toString('base64'),
    }));
    assert.ok(outOfOrder && outOfOrder.kind === 'json');
    assert.equal(outOfOrder.status, 409);
    const incomplete = await handleVideoRoutes(d, input('vision/video/complete', { uploadId }));
    assert.ok(incomplete && incomplete.kind === 'json');
    assert.equal(incomplete.status, 409);
  });

  test('resolves a durable video ref through the host attachment service', () => {
    const expectedPath = '/trusted/attachments/video-object';
    const d = deps(root(), {
      saveFileStream: async () => ({ attachmentId: 'sha256:' + 'b'.repeat(64), name: 'clip.mov', bytes: 42 }),
      fileHostPath: (ref: { attachmentId: string; name: string; bytes: number }) =>
        ref.attachmentId === 'sha256:' + 'b'.repeat(64) ? expectedPath : undefined,
    });
    assert.equal(resolveVideoAttachmentPath(d, {
      attachmentId: 'sha256:' + 'b'.repeat(64), name: 'clip.mov', bytes: 42,
    }), expectedPath);
  });

  test('rejects chunk requests when the durable attachment service is missing', async () => {
    const result = await handleVideoRoutes(deps(root()), input('vision/video/start', {
      name: 'clip.mp4', sizeBytes: 10,
    }));
    assert.ok(result && result.kind === 'text');
    assert.equal(result.status, 503);
  });
});
