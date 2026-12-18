import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';

// Opens the Settings page in a chromeless browser window (--app) when the
// Windows default browser is Chromium-based. Falls back to the normal browser
// when the default is Firefox or anything else.

const CHROMIUM_EXE = /^(?:chrome|msedge|brave|vivaldi|opera|yandex|chromium|thorium|arc)\.exe$/i;

/** Extract the executable path from a shell\open\command value. */
export function parseExecutableFromCommand(command) {
  const raw = String(command || '').trim();
  if (!raw) return '';
  if (raw.startsWith('"')) {
    const end = raw.indexOf('"', 1);
    return end > 1 ? raw.slice(1, end) : '';
  }
  const match = /^(.+?\.exe)\b/i.exec(raw);
  return match ? match[1] : '';
}

export function isChromiumExecutable(exePath) {
  return CHROMIUM_EXE.test(basename(String(exePath || '')));
}

export function buildAppWindowArgs(url, profileDir) {
  return [
    `--app=${url}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,900',
  ];
}

export function readDefaultBrowserProgId() {
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync(
      'reg',
      [
        'query',
        'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice',
        '/v',
        'ProgId',
      ],
      { encoding: 'utf8', timeout: 2000, windowsHide: true }
    );
    const match = /ProgId\s+REG_SZ\s+([^\r\n]+)/i.exec(out);
    return match ? match[1].trim() : '';
  } catch {
    return '';
  }
}

export function findDefaultBrowserExecutable() {
  if (process.platform !== 'win32') return '';
  const progId = readDefaultBrowserProgId();
  if (!progId) return '';
  try {
    const out = execFileSync('reg', ['query', `HKCR\\${progId}\\shell\\open\\command`, '/ve'], {
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
    });
    const match = /REG_(?:EXPAND_)?SZ\s+([^\r\n]+)/i.exec(out);
    const exe = parseExecutableFromCommand(match ? match[1] : '');
    return exe && existsSync(exe) ? exe : '';
  } catch {
    return '';
  }
}

/**
 * Launch `url` as an app window. Returns true when a Chromium browser was
 * started, false when the caller should fall back to the default handler.
 */
export function openSettingsAppWindow(url, options = {}) {
  if (process.platform !== 'win32') return false;
  const exe = options.executable || findDefaultBrowserExecutable();
  if (!exe || !isChromiumExecutable(exe)) return false;
  if (!options.profileDir) return false;

  try {
    mkdirSync(options.profileDir, { recursive: true });
  } catch {}

  try {
    const child = spawn(exe, buildAppWindowArgs(url, options.profileDir), {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
