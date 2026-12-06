/** Tests for the voice-session orchestration state machine. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { VoiceSessionController } from './voice-session.ts';

describe('VoiceSessionController', () => {
  test('one toggle starts persistent listening; the next releases it', async () => {
    let starts = 0;
    let stops = 0;
    const controller = new VoiceSessionController({
      listener: { async start() { starts++; }, async stop() { stops++; } },
      chat: { async reply() { return '答复'; } },
      speech: { async speak() {}, stop() {} },
    });
    await controller.toggle();
    assert.equal(controller.getState(), 'listening');
    await controller.toggle();
    assert.equal(controller.getState(), 'off');
    assert.equal(starts, 1);
    assert.equal(stops, 1);
  });

  test('new utterance invalidates previous turns and stops current speech', async () => {
    let onUtterance: ((text: string) => void) | undefined;
    let speechStops = 0;
    const replies: string[] = [];
    const controller = new VoiceSessionController({
      listener: { async start(callback) { onUtterance = callback; }, async stop() {} },
      chat: { async reply(text) { replies.push(text); return '回复：' + text; } },
      speech: { async speak() {}, stop() { speechStops++; } },
    });
    await controller.start();
    onUtterance?.('第一句');
    await new Promise((resolve) => setImmediate(resolve));
    onUtterance?.('第二句');
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(replies, ['第一句', '第二句']);
    assert.ok(speechStops >= 2);
    assert.equal(controller.getState(), 'listening');
    await controller.stop();
  });

  test('blank transcripts are ignored', async () => {
    let onUtterance: ((text: string) => void) | undefined;
    let calls = 0;
    const controller = new VoiceSessionController({
      listener: { async start(callback) { onUtterance = callback; }, async stop() {} },
      chat: { async reply() { calls++; return '不应出现'; } },
      speech: { async speak() {}, stop() {} },
    });
    await controller.start();
    onUtterance?.('   ');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls, 0);
    assert.equal(controller.getState(), 'listening');
    await controller.stop();
  });
});