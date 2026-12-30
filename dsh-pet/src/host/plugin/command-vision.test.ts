import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import type { ContentBlock, UserMessage } from '@deepseek-ai/dsh-llm';
import type { HostContext } from './context.ts';
import { registerVisionCommand } from './command-vision.ts';

interface Invocation {
  agent: { steer(message: UserMessage): void };
  rawInput: string;
  attachments: readonly ContentBlock[];
  signal: AbortSignal;
}
interface RegisteredCommand {
  name: string;
  input?: { attachments?: boolean };
  handler(invocation: Invocation): { kind: string; text?: string };
}

function command(): RegisteredCommand {
  let registered: RegisteredCommand | undefined;
  const ctx = {
    effect: (setup: () => (() => void) | void) => { setup(); },
    commands: {
      register: (definition: RegisteredCommand) => {
        registered = definition;
        return () => { registered = undefined; };
      },
    },
  };
  registerVisionCommand(ctx as unknown as HostContext);
  assert.ok(registered);
  return registered;
}

const IMAGE: ContentBlock = {
  type: 'image',
  attachment: {
    attachmentId: 'sha256:' + 'a'.repeat(64),
    mediaType: 'image/png',
    bytes: 12,
    width: 2,
    height: 2,
  },
};
const VIDEO: ContentBlock = {
  type: 'file',
  attachment: {
    attachmentId: 'sha256:' + 'b'.repeat(64),
    name: 'clip.mp4',
    bytes: 128,
  },
};

describe('/vision — send media into the current DSH session', () => {
  test('declares attachment support and steers ordered image/video blocks to the same Agent', () => {
    const registered = command();
    assert.equal(registered.name, 'vision');
    assert.equal(registered.input?.attachments, true);
    let received: UserMessage | undefined;
    const result = registered.handler({
      agent: { steer: (message) => { received = message; } },
      rawInput: '识别人物结构并准备建模参考',
      attachments: [IMAGE, VIDEO],
      signal: new AbortController().signal,
    });
    assert.equal(result.kind, 'success');
    assert.ok(received);
    assert.deepEqual(received.content.slice(0, 2), [IMAGE, VIDEO]);
    assert.deepEqual(received.content[2], { type: 'text', text: '识别人物结构并准备建模参考' });
    assert.deepEqual(received.source, { kind: 'user' });
  });

  test('uses the default vision workflow prompt when the user gives no extra instruction', () => {
    const registered = command();
    let received: UserMessage | undefined;
    const result = registered.handler({
      agent: { steer: (message) => { received = message; } },
      rawInput: '',
      attachments: [VIDEO],
      signal: new AbortController().signal,
    });
    assert.equal(result.kind, 'success');
    const text = received?.content.at(-1);
    assert.ok(text && text.type === 'text');
    assert.match(text.text, /不要只看首帧/);
    assert.match(text.text, /当前 DSH 会话/);
  });

  test('rejects missing attachments, unsupported file types and cancelled requests', () => {
    const registered = command();
    let steered = false;
    const agent = { steer: () => { steered = true; } };
    const noFiles = registered.handler({
      agent, rawInput: '', attachments: [], signal: new AbortController().signal,
    });
    assert.equal(noFiles.kind, 'error');
    const unsupported = registered.handler({
      agent, rawInput: '', attachments: [{
        type: 'file',
        attachment: { attachmentId: 'sha256:' + 'c'.repeat(64), name: 'notes.pdf', bytes: 100 },
      }], signal: new AbortController().signal,
    });
    assert.equal(unsupported.kind, 'error');
    const controller = new AbortController();
    controller.abort();
    const cancelled = registered.handler({
      agent, rawInput: '', attachments: [VIDEO], signal: controller.signal,
    });
    assert.equal(cancelled.kind, 'error');
    assert.equal(steered, false);
  });
});
