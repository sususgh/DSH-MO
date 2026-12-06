'use strict';
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createRecycleBinManager, CONFIRM_TTL_MS } = require('./recycle-bin.js');

async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-recycle-bin-'));
  let currentTime = 1_000_000;
  let count = 3;
  let bytes = 4096;
  let fingerprint = 'snapshot-a';
  const calls = [];
  const run = async (_file, args) => {
    const script = args.at(-1);
    calls.push(script);
    if (script.includes('Clear-RecycleBin')) {
      count = 0;
      bytes = 0;
      fingerprint = 'snapshot-empty';
      return { stdout: 'ok' };
    }
    return { stdout: JSON.stringify({ count, bytes, fingerprint }) };
  };
  const manager = createRecycleBinManager({
    app: { getPath: () => dir },
    platform: 'win32',
    run,
    now: () => currentTime,
    setInterval: () => ({ unref() {} }),
    clearInterval() {},
    logger: {},
  });
  return { manager, calls, dir, setTime: (value) => { currentTime = value; }, setFingerprint: (value) => { fingerprint = value; } };
}

describe('Recycle Bin manager', () => {
  test('manual empty requires a fresh, time-limited confirmation token', async () => {
    const f = await fixture();
    const pending = await f.manager.requestEmpty();
    assert.equal(pending.count, 3);
    assert.equal(pending.confirmationRequired, true);
    await assert.rejects(f.manager.confirmEmpty('not-a-token'), /确认已失效/);
    const second = await f.manager.requestEmpty();
    const result = await f.manager.confirmEmpty(second.token);
    assert.equal(result.success, true);
    assert.equal(result.remainingCount, 0);
    assert.ok(f.calls.some((script) => script.includes('Clear-RecycleBin')));
    await fs.rm(f.dir, { recursive: true, force: true });
  });

  test('changed Recycle Bin contents require a fresh inspection and confirmation', async () => {
    const f = await fixture();
    const pending = await f.manager.requestEmpty();
    f.setFingerprint('snapshot-b');
    await assert.rejects(f.manager.confirmEmpty(pending.token), /内容发生变化/);
    assert.equal(f.calls.some((script) => script.includes('Clear-RecycleBin')), false);
    await fs.rm(f.dir, { recursive: true, force: true });
  });

  test('confirmation expires after 30 seconds', async () => {
    const f = await fixture();
    const pending = await f.manager.requestEmpty();
    f.setTime(1_000_000 + CONFIRM_TTL_MS + 1);
    await assert.rejects(f.manager.confirmEmpty(pending.token), /确认已失效/);
    assert.equal(f.calls.some((script) => script.includes('Clear-RecycleBin')), false);
    await fs.rm(f.dir, { recursive: true, force: true });
  });

  test('scheduled cleanup cannot be enabled without explicit permanent-deletion acknowledgement', async () => {
    const f = await fixture();
    await assert.rejects(
      f.manager.setSchedule({ enabled: true, cadence: 'weekly' }),
      /必须明确确认/,
    );
    const schedule = await f.manager.setSchedule({
      enabled: true,
      cadence: 'weekly',
      acknowledgedPermanentDeletion: true,
    });
    assert.equal(schedule.enabled, true);
    assert.equal(schedule.cadence, 'weekly');
    const paused = await f.manager.setSchedule({ enabled: false });
    assert.equal(paused.enabled, false);
    await fs.rm(f.dir, { recursive: true, force: true });
  });

  test('unsupported platforms fail closed', async () => {
    const f = await fixture();
    const unsupported = createRecycleBinManager({
      app: { getPath: () => f.dir },
      platform: 'linux',
      run: async () => { throw new Error('must not run'); },
    });
    await assert.rejects(unsupported.inspect(), /仅支持 Windows/);
    await fs.rm(f.dir, { recursive: true, force: true });
  });
});
