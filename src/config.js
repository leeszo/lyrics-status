import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, statSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

// Resolved lazily so tests can point LYRICS_STATUS_CONFIG_DIR at a scratch
// directory before the module is imported.
const APP_DIR_NAME = 'lyrics-status';

function appDataRoot() {
  return process.env.APPDATA || join(homedir(), '.config');
}

function configDir() {
  if (process.env.LYRICS_STATUS_CONFIG_DIR) return process.env.LYRICS_STATUS_CONFIG_DIR;
  return join(appDataRoot(), APP_DIR_NAME);
}

export function getConfigDir() {
  return configDir();
}

function configFile() {
  return join(configDir(), 'config.json');
}

function configTmp() {
  return `${configFile()}.tmp`;
}

let _cache = null;
let _cacheStamp = '';

function fileStamp() {
  try {
    const st = statSync(configFile());
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

function read() {
  const stamp = fileStamp();
  // Reload when another process (or the user) edits the file on disk.
  if (_cache && stamp === _cacheStamp) return _cache;
  try {
    if (stamp) {
      const parsed = JSON.parse(readFileSync(configFile(), 'utf8'));
      // A malformed root (string, array, null) would poison every getter.
      _cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      _cacheStamp = stamp;
      return _cache;
    }
  } catch {}
  if (!stamp) {
    _cache = {};
    _cacheStamp = '';
  }
  return _cache || {};
}

/** Atomic write: a crash mid-write must never leave an empty config behind. */
function write(data) {
  mkdirSync(configDir(), { recursive: true });
  writeFileSync(configTmp(), JSON.stringify(data, null, 2), 'utf8');
  renameSync(configTmp(), configFile());
  _cache = data;
  _cacheStamp = fileStamp();
}

// ── Token ────────────────────────────────────────────────────────────────────

/**
 * Returns the Discord user token.
 * Priority: env var -> config file.
 */
export function getToken() {
  if (process.env.DISCORD_USER_TOKEN) return process.env.DISCORD_USER_TOKEN;
  return read().userToken || null;
}

/** True when a token exists (env or config) without exposing it to callers. */
export function hasToken() {
  return !!getToken();
}

/** Remove the saved token from the local config file. */
export function clearToken() {
  try {
    if (existsSync(configFile())) {
      const updated = { ...read() };
      delete updated.userToken;
      write(updated);
    }
  } catch {}
  console.log('[Config] Token removido.');
}

/** Persist a new token to the local config file. */
export function saveToken(token) {
  const updated = { ...read(), userToken: token };
  write(updated);
  console.log(`[Config] Token salvo em ${configFile()}`);
}

// ── Generic config surface ───────────────────────────────────────────────────

/** Shallow copy of the stored config. */
export function getConfig() {
  return { ...read() };
}

/** Merge a partial patch into the stored config and persist it. */
export function updateConfig(patch) {
  const updated = { ...read(), ...patch };
  write(updated);
  return { ...updated };
}
