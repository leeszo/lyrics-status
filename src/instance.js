import { readFileSync, writeFileSync, unlinkSync, linkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { getConfigDir } from './config.js';

// Small lock/descriptor file so a second launch of the exe can detect the
// instance already running in the background, open its window, or ask it to
// quit — instead of starting a duplicate monitor. The lock is written with
// the pid before the Settings server is ready, so a launch that happens while
// the first one is still starting waits for it instead of duplicating it.

export function instanceFilePath() {
  return join(getConfigDir(), 'instance.json');
}

export function writeInstanceFile(info) {
  const dir = getConfigDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    instanceFilePath(),
    JSON.stringify({
      pid: info.pid,
      port: info.port,
      url: info.url,
      starting: false,
      startedAt: new Date().toISOString(),
    }),
    'utf8'
  );
}

/**
 * Claim the single-instance lock. Returns `{ created: true }` when this
 * process owns it, or `{ created: false, info }` with the current owner.
 * Uses the exclusive `wx` flag so two simultaneous launches cannot both win.
 */
function parseInstance(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Number.isInteger(raw.pid) || raw.pid <= 0) return null;
  const port = Number.isInteger(raw.port) && raw.port > 0 ? raw.port : 0;
  const url = typeof raw.url === 'string' && raw.url ? raw.url : '';
  return {
    pid: raw.pid,
    port,
    url,
    starting: !url,
    startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : '',
  };
}

export function createInstanceLock(pid = process.pid) {
  const dir = getConfigDir();
  mkdirSync(dir, { recursive: true });
  const info = {
    pid,
    port: 0,
    url: '',
    starting: true,
    startedAt: new Date().toISOString(),
  };
  // Write the full content to a private temp file first and publish it with an
  // atomic hard link, so another launch never reads a half-written lock. If the
  // filesystem refuses hard links, fall back to exclusive create.
  const dest = instanceFilePath();
  const tmp = `${dest}.${pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(info), 'utf8');
    linkSync(tmp, dest);
    try { unlinkSync(tmp); } catch {}
    return { created: true, info };
  } catch (err) {
    try { unlinkSync(tmp); } catch {}
    if (err && err.code === 'EEXIST') {
      return { created: false, info: readInstanceFile() };
    }
  }
  try {
    writeFileSync(dest, JSON.stringify(info), { encoding: 'utf8', flag: 'wx' });
    return { created: true, info };
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      return { created: false, info: readInstanceFile() };
    }
    return { created: false, info: null };
  }
}

export function readInstanceFile() {
  for (let attempt = 0; attempt < 8; attempt++) {
    let text;
    try {
      text = readFileSync(instanceFilePath(), 'utf8');
    } catch {
      return null;
    }
    try {
      const parsed = parseInstance(JSON.parse(text));
      if (parsed) return parsed;
    } catch {}
    // The file can be mid-write by another launch; give it a few ms.
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
    } catch {}
  }
  return null;
}

/** Remove the descriptor only when it still belongs to `pid`. */
export function clearInstanceFile(pid = process.pid) {
  try {
    const current = readInstanceFile();
    if (current && current.pid !== pid) return;
    unlinkSync(instanceFilePath());
  } catch {}
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * The app binds to 127.0.0.1, while the friendly URL uses `localhost`. Inside
 * the packaged exe (Node 18) `localhost` may resolve to ::1 first and fail, so
 * internal probes always target the IPv4 loopback directly.
 */
export function probeBaseUrl(url) {
  return String(url || '').replace(/^(https?:\/\/)localhost(?=[:/]|$)/i, '$1127.0.0.1');
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** True when the instance described by `info` is alive and is Lyrics Status. */
export async function probeInstance(info, timeoutMs = 1000) {
  if (!info || !info.url) return null;
  try {
    const res = await fetchWithTimeout(
      `${probeBaseUrl(info.url)}/api/health`,
      { headers: { Accept: 'application/json' } },
      timeoutMs
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.ok !== true || data.app !== 'lyrics-status') return null;
    if (info.pid && data.pid && data.pid !== info.pid) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Wait until an instance that is still booting publishes its URL. Returns the
 * descriptor with a `health` payload when it is ready, or null when the lock
 * turned stale. A live pid that never publishes is returned with
 * `starting: true` so the caller can avoid launching a duplicate.
 */
export async function waitForInstance(info, { timeoutMs = 12_000, intervalMs = 250 } = {}) {
  let current = info;
  const deadline = Date.now() + timeoutMs;
  while (current) {
    if (!isProcessAlive(current.pid)) return null;
    if (current.url) {
      const health = await probeInstance(current);
      return health ? { ...current, health } : null;
    }
    if (Date.now() >= deadline) return current;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    const next = readInstanceFile();
    if (!next || next.pid !== info.pid) return null;
    current = next;
  }
  return null;
}

export async function requestInstance(info, path, timeoutMs = 2000) {
  if (!info || !info.url) return { ok: false };
  try {
    const res = await fetchWithTimeout(
      `${probeBaseUrl(info.url)}${path}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
      timeoutMs
    );
    if (!res.ok) return { ok: false };
    return await res.json().catch(() => ({ ok: true }));
  } catch {
    return { ok: false };
  }
}