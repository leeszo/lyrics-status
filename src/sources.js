import { execFileSync } from 'node:child_process';
import { getConfig, updateConfig } from './config.js';

/**
 * Media source allowlist.
 *
 * Windows SMTC exposes one session per player app. This module decides which
 * session the app is allowed to read from. Only sources explicitly enabled in
 * config.json produce a Discord status — everything else is ignored, never
 * silently promoted to the active player.
 *
 * `match` entries are lowercase substrings tested against
 * `SourceAppUserModelId` (e.g. "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify",
 * "chrome.exe"). Substrings are used instead of exact AUMIDs because store
 * packages change their package family suffix between builds.
 */

const MAX_SOURCES = 20;
const MAX_MATCH_TOKENS = 12;
const MAX_MATCH_LEN = 80;
const MAX_LABEL_LEN = 40;

export const SOURCE_PRESETS = [
  {
    id: 'spotify',
    label: 'Spotify',
    match: ['spotifyab.spotifymusic', 'spotify.exe', 'spotify'],
    enabled: true,
    recommended: true,
  },
  {
    id: 'apple-music',
    label: 'Apple Music',
    match: ['applemusicwin', 'applemusic'],
    enabled: false,
  },
  {
    id: 'deezer',
    label: 'Deezer',
    match: ['deezer'],
    enabled: false,
  },
  {
    id: 'tidal',
    label: 'TIDAL',
    match: ['tidal'],
    enabled: false,
  },
  {
    id: 'amazon-music',
    label: 'Amazon Music',
    match: ['amazonmusic', 'amazon music'],
    enabled: false,
  },
  {
    id: 'browser-chrome',
    label: 'Chrome (todas as abas)',
    match: ['chrome.exe'],
    enabled: false,
    warning: 'O navegador reporta um único player: qualquer aba com áudio entra, não só um site.',
  },
  {
    id: 'browser-edge',
    label: 'Edge (todas as abas)',
    match: ['msedge.exe'],
    enabled: false,
    warning: 'O navegador reporta um único player: qualquer aba com áudio entra, não só um site.',
  },
  {
    id: 'browser-firefox',
    label: 'Firefox (todas as abas)',
    match: ['firefox.exe'],
    enabled: false,
    warning: 'O navegador reporta um único player: qualquer aba com áudio entra, não só um site.',
  },
];

// ── Sanitizing ────────────────────────────────────────────────────────────────

function normalizeMatch(match) {
  const list = Array.isArray(match) ? match : [match];
  const out = [];
  for (const entry of list) {
    if (typeof entry !== 'string') continue;
    const token = entry.trim().toLowerCase().slice(0, MAX_MATCH_LEN);
    if (token.length < 2) continue;
    if (!out.includes(token)) out.push(token);
    if (out.length >= MAX_MATCH_TOKENS) break;
  }
  return out;
}

function cleanLabel(label, fallback) {
  const text = typeof label === 'string' ? label.trim().slice(0, MAX_LABEL_LEN) : '';
  return text || fallback;
}

export function slugify(label) {
  const base = String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'fonte';
}

function uniqueId(base, taken) {
  let id = base;
  let n = 2;
  while (taken.has(id)) {
    id = `${base}-${n++}`;
  }
  return id;
}

/** Drop entries that cannot match anything, coerce types, cap the list. */
function sanitizeSources(raw) {
  if (!Array.isArray(raw)) return [];
  const taken = new Set();
  const out = [];

  for (const entry of raw.slice(0, MAX_SOURCES)) {
    if (!entry || typeof entry !== 'object') continue;
    const match = normalizeMatch(entry.match);
    if (match.length === 0) continue;
    const label = cleanLabel(entry.label, match[0]);
    const wanted = cleanLabel(entry.id, slugify(label));
    const id = uniqueId(wanted, taken);
    taken.add(id);
    out.push({
      id,
      label,
      match,
      enabled: entry.enabled === true,
      preset: entry.preset === true,
    });
  }

  return out;
}

// ── Persistence ───────────────────────────────────────────────────────────────

/**
 * Returns the source list, seeding Spotify on first run (and for configs
 * written by older versions of the app).
 */
export function getSources() {
  const stored = getConfig().sources;

  if (!Array.isArray(stored)) {
    const seeded = sanitizeSources(
      SOURCE_PRESETS.filter((p) => p.id === 'spotify').map((p) => ({ ...p, preset: true }))
    );
    updateConfig({ sources: seeded });
    return seeded;
  }

  return sanitizeSources(stored);
}

export function getEnabledSources() {
  return getSources().filter((s) => s.enabled);
}

export function saveSources(list) {
  const clean = sanitizeSources(list);
  updateConfig({ sources: clean });
  return clean;
}

/**
 * Add a source. `input` may reference a preset by id, or carry a custom
 * label + match token (usually a SourceAppUserModelId copied from Settings).
 */
export function addSource(input) {
  const sources = getSources();
  if (sources.length >= MAX_SOURCES) {
    return { ok: false, error: `Limite de ${MAX_SOURCES} fontes atingido. Remova uma antes de adicionar.` };
  }

  let candidate = null;
  if (input && typeof input.id === 'string') {
    const preset = SOURCE_PRESETS.find((p) => p.id === input.id);
    if (preset) candidate = { ...preset, preset: true, enabled: true };
  }
  if (!candidate) {
    candidate = {
      id: input?.id,
      label: input?.label,
      match: input?.match,
      enabled: input?.enabled !== false,
      preset: false,
    };
  }

  const match = normalizeMatch(candidate.match);
  if (match.length === 0) {
    return { ok: false, error: 'Informe o ID do app (ou um trecho dele) para essa fonte.' };
  }

  const label = cleanLabel(candidate.label, match[0]);
  const taken = new Set(sources.map((s) => s.id));
  const id = uniqueId(slugify(candidate.id || label), taken);

  const next = [...sources, { id, label, match, enabled: true, preset: !!candidate.preset }];
  return { ok: true, sources: saveSources(next), id };
}

export function removeSource(id) {
  const sources = getSources().filter((s) => s.id !== id);
  return { ok: true, sources: saveSources(sources) };
}

export function setSourceEnabled(id, enabled) {
  const sources = getSources().map((s) => (s.id === id ? { ...s, enabled: !!enabled } : s));
  return { ok: true, sources: saveSources(sources) };
}

// ── Default browser detection ────────────────────────────────────────────────
// The browser that opens the Settings page is the one the user is most likely
// playing media in, so it is added as an enabled source on first setup (or
// when Ajustes is opened via --settings) alongside Spotify.

const BROWSER_WARNING =
  'O navegador reporta um único player: qualquer aba com áudio entra, não só um site.';

/**
 * Turn a Windows URL-association ProgId (e.g. "ChromeHTML", "MSEdgeHTM",
 * "FirefoxURL-308046B0AF4A39CB", "VivaldiHTM") into a source descriptor.
 * Pure function so it can be tested without touching the registry.
 */
export function browserSourceFromProgId(progId) {
  const raw = String(progId || '').trim();
  if (!raw) return null;

  const base = raw
    .replace(/(?:html|htm|url|stable)(?:-[a-z0-9]+)?$/i, '')
    .replace(/[^a-z0-9]/gi, '');
  if (base.length < 2) return null;

  let name = base[0].toUpperCase() + base.slice(1);
  let token = base.toLowerCase();
  if (token === 'msedge') {
    name = 'Edge';
    token = 'msedge';
  }

  const preset = SOURCE_PRESETS.find(
    (p) => p.id.startsWith('browser-') && p.match.some((m) => m.replace(/\.exe$/, '') === token)
  );

  if (preset) {
    return {
      id: preset.id,
      label: preset.label,
      match: [...preset.match],
      presetId: preset.id,
      warning: preset.warning || BROWSER_WARNING,
    };
  }

  return {
    id: `browser-${slugify(name)}`,
    label: `${name} (todas as abas)`,
    match: [`${token}.exe`, token],
    presetId: null,
    warning: BROWSER_WARNING,
  };
}

function readDefaultBrowserProgId() {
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

export function detectDefaultBrowserSource() {
  return browserSourceFromProgId(readDefaultBrowserProgId());
}

/**
 * Add the Windows default browser as an enabled source if it is not already
 * represented in the allowlist. Returns { added, source }.
 */
export function ensureDefaultBrowserSource() {
  const detected = detectDefaultBrowserSource();
  if (!detected) return { added: false, source: null };

  const sources = getSources();
  const alreadyThere = sources.some(
    (s) => s.id === detected.id || s.match.some((m) => detected.match.includes(m))
  );
  if (alreadyThere) return { added: false, source: null };

  const result = addSource(
    detected.presetId
      ? { id: detected.presetId }
      : { id: detected.id, label: detected.label, match: detected.match }
  );
  if (!result.ok) return { added: false, source: null };
  return { added: true, source: { id: result.id, label: detected.label } };
}

/** Presets not yet present in the allowlist, for the Settings page. */
export function availablePresets() {
  const have = new Set(getSources().flatMap((s) => [s.id, ...s.match]));
  return SOURCE_PRESETS.filter((p) => !p.match.some((m) => have.has(m))).map((p) => ({
    id: p.id,
    label: p.label,
    match: p.match,
    enabled: p.enabled,
    recommended: !!p.recommended,
    warning: p.warning || null,
  }));
}

// ── Matching ──────────────────────────────────────────────────────────────────

/** True when `sourceApp` belongs to an enabled source. */
export function isSourceEnabled(sourceApp, sources = getEnabledSources()) {
  if (typeof sourceApp !== 'string' || sourceApp.length === 0) return false;
  const app = sourceApp.toLowerCase();
  return sources.some((s) => s.match.some((token) => app.includes(token)));
}

/**
 * Pick the session to display: only playing sessions whose app id matches an
 * enabled source. There is deliberately no fallback to "whatever is active" —
 * that fallback is what leaked other sites into the status.
 *
 * @param {Array<{sourceApp: string, isPlaying: boolean}>} sessions
 * @param {Array<{id: string, label: string, match: string[]}>} sources ordered by priority
 * @returns {{session: object, source: object}|null}
 */
export function pickSession(sessions, sources = getEnabledSources()) {
  if (!Array.isArray(sessions) || sources.length === 0) return null;

  for (const source of sources) {
    for (const session of sessions) {
      if (!session || session.isPlaying !== true) continue;
      if (typeof session.sourceApp !== 'string') continue;
      const app = session.sourceApp.toLowerCase();
      if (source.match.some((token) => app.includes(token))) {
        return { session, source };
      }
    }
  }

  return null;
}

/** Sessions the app saw but is not allowed to read from (for logging only). */
export function ignoredSessions(sessions, sources = getEnabledSources()) {
  if (!Array.isArray(sessions)) return [];
  return sessions.filter(
    (s) => s && s.isPlaying === true && !isSourceEnabled(s.sourceApp, sources)
  );
}