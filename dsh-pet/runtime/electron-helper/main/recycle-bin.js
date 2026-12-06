'use strict';

/**
 * Confirmation-gated Recycle Bin operations for the optional desktop companion.
 * Windows-only in this milestone; unsupported platforms fail closed.
 */
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const execFileAsync = promisify(execFile);
const CONFIRM_TTL_MS = 30_000;
const SCHEDULE_TICK_MS = 30_000;
const INTERVAL_MS = Object.freeze({
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
});

/** Fixed PowerShell program: no user text, paths, or shell fragments are interpolated. */
const INSPECT_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$shell = New-Object -ComObject Shell.Application",
  "$bin = $shell.Namespace(10)",
  "if ($null -eq $bin) { throw 'Recycle Bin is unavailable' }",
  "$items = $bin.Items()",
  "$bytes = [int64]0",
  "$signature = @()",
  "foreach ($item in $items) { $bytes += [int64]$item.Size; $signature += ([string]$item.Path + '|' + [string]$item.Size) }",
  "$fingerprintInput = ($signature | Sort-Object) -join [Environment]::NewLine",
  "$sha = [System.Security.Cryptography.SHA256]::Create()",
  "$fingerprint = [System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($fingerprintInput))).Replace('-', '')",
  "[pscustomobject]@{ count = [int]$items.Count; bytes = $bytes; fingerprint = $fingerprint } | ConvertTo-Json -Compress",
].join('; ');

const EMPTY_SCRIPT = "$ErrorActionPreference = 'Stop'; Clear-RecycleBin -Force -ErrorAction Stop; 'ok'";

/**
 * @param {object} options
 * @param {object} options.app Electron app.
 * @param {string} options.platform Runtime platform.
 * @param {(file: string, args: string[], options: object) => Promise<{stdout:string}>} [options.run]
 * @param {() => number} [options.now]
 * @param {(fn: () => void, ms: number) => NodeJS.Timeout} [options.setInterval]
 * @param {(timer: NodeJS.Timeout) => void} [options.clearInterval]
 * @param {{info?:Function,warn?:Function,error?:Function}} [options.logger]
 */
function createRecycleBinManager(options) {
  const {
    app,
    platform = process.platform,
    run = (file, args, opts) => execFileAsync(file, args, opts),
    now = Date.now,
    setInterval: scheduleInterval = setInterval,
    clearInterval: cancelInterval = clearInterval,
    logger = console,
  } = options;
  const settingsPath = path.join(app.getPath('userData'), 'recycle-bin-schedule.json');
  const confirmations = new Map();
  let schedule = { enabled: false, cadence: 'weekly', nextRunAt: null };
  let timer = null;
  let initialized = false;

  function assertSupported() {
    if (platform !== 'win32') throw new Error('当前版本仅支持 Windows 回收站操作；其他系统暂不可用');
  }

  async function powershell(script) {
    assertSupported();
    const result = await run('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script,
    ], { windowsHide: true, timeout: 20_000, maxBuffer: 1024 * 1024 });
    return String(result.stdout || '').trim();
  }

  async function inspect() {
    const raw = await powershell(INSPECT_SCRIPT);
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error('无法解析 Windows 回收站状态'); }
    const count = Number(parsed.count);
    const bytes = Number(parsed.bytes);
    const fingerprint = typeof parsed.fingerprint === 'string' ? parsed.fingerprint : '';
    if (!Number.isSafeInteger(count) || count < 0 || !Number.isFinite(bytes) || bytes < 0 || !fingerprint) {
      throw new Error('Windows 回收站返回了无效统计信息');
    }
    return { count, bytes, fingerprint };
  }

  async function requestEmpty() {
    const snapshot = await inspect();
    if (snapshot.count === 0) return { ...snapshot, confirmationRequired: false, token: null };
    const token = randomUUID();
    confirmations.set(token, { expiresAt: now() + CONFIRM_TTL_MS, snapshot });
    return { ...snapshot, confirmationRequired: true, token, expiresInMs: CONFIRM_TTL_MS };
  }

  async function confirmEmpty(token) {
    const pending = confirmations.get(String(token || ''));
    confirmations.clear();
    if (!pending || pending.expiresAt < now()) throw new Error('确认已失效，请重新检查回收站');
    const current = await inspect();
    if (current.fingerprint !== pending.snapshot.fingerprint) {
      throw new Error('确认期间回收站内容发生变化，请重新检查并确认');
    }
    await powershell(EMPTY_SCRIPT);
    const after = await inspect();
    return { success: after.count === 0, remainingCount: after.count, remainingBytes: after.bytes };
  }

  async function persist() {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    const temp = settingsPath + '.tmp';
    await fs.writeFile(temp, JSON.stringify(schedule, null, 2), { mode: 0o600 });
    await fs.rename(temp, settingsPath);
  }

  async function load() {
    try {
      const value = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
      if (value && value.enabled === true && Object.hasOwn(INTERVAL_MS, value.cadence) &&
          Number.isFinite(value.nextRunAt)) {
        schedule = { enabled: true, cadence: value.cadence, nextRunAt: value.nextRunAt };
      }
    } catch (error) {
      if (error && error.code !== 'ENOENT') logger.warn?.('[companion] recycle-bin schedule load failed:', error);
    }
    initialized = true;
    return getSchedule();
  }

  function getSchedule() {
    return { ...schedule, warning: '定时执行会永久清空回收站中的全部项目；请勿存放待恢复文件。' };
  }

  async function setSchedule(input) {
    if (!input || typeof input.enabled !== 'boolean') throw new Error('缺少定时清理启用状态');
    if (input.enabled) {
      if (!Object.hasOwn(INTERVAL_MS, input.cadence)) throw new Error('清理周期无效');
      if (input.acknowledgedPermanentDeletion !== true) {
        throw new Error('启用定时清理前必须明确确认：每次执行都会永久清空回收站全部项目');
      }
      assertSupported();
      schedule = { enabled: true, cadence: input.cadence, nextRunAt: now() + INTERVAL_MS[input.cadence] };
    } else {
      schedule = { enabled: false, cadence: schedule.cadence, nextRunAt: null };
    }
    await persist();
    return getSchedule();
  }

  async function runScheduledCleanup() {
    if (!schedule.enabled || !Number.isFinite(schedule.nextRunAt) || now() < schedule.nextRunAt) return;
    // Advance and persist before execution: a crash/restart cannot cause a rapid retry loop.
    schedule.nextRunAt = now() + INTERVAL_MS[schedule.cadence];
    await persist();
    try {
      const before = await inspect();
      if (before.count > 0) {
        await powershell(EMPTY_SCRIPT);
        logger.info?.('[companion] scheduled Recycle Bin cleanup completed', { count: before.count, bytes: before.bytes });
      }
    } catch (error) {
      logger.error?.('[companion] scheduled Recycle Bin cleanup failed:', error);
    }
  }

  async function start() {
    if (!initialized) await load();
    if (timer) return;
    timer = scheduleInterval(() => { void runScheduledCleanup(); }, SCHEDULE_TICK_MS);
    timer.unref?.();
  }

  function stop() {
    if (timer) cancelInterval(timer);
    timer = null;
    confirmations.clear();
  }

  return { start, stop, inspect, requestEmpty, confirmEmpty, getSchedule, setSchedule, runScheduledCleanup };
}

module.exports = { createRecycleBinManager, CONFIRM_TTL_MS, INTERVAL_MS };
