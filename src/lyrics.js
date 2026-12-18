// LRCLIB — free, no API key, no rate limit sign-up required
// Docs: https://lrclib.net/docs
const BASE_URL = 'https://lrclib.net/api';
const REQUEST_TIMEOUT_MS = 6_000;

/** In-memory cache: trackId → lyricsArray | null */
const cache = new Map();

// ── LRC parser ────────────────────────────────────────────────────────────────

/**
 * Parse an LRC string into an array of { timeMs, text } objects.
 * Supports [mm:ss.xx] and [mm:ss.xxx] formats.
 */
export function parseLRC(lrc) {
  const lines = [];
  const regex = /^\[(\d{2}):(\d{2})\.(\d{2,3})\]\s*(.*)$/;

  for (const rawLine of lrc.split('\n')) {
    const match = rawLine.trim().match(regex);
    if (!match) continue;

    const [, mm, ss, cs, text] = match;
    const ms =
      parseInt(mm, 10) * 60_000 +
      parseInt(ss, 10) * 1_000 +
      (cs.length === 3 ? parseInt(cs, 10) : parseInt(cs, 10) * 10);

    lines.push({ timeMs: ms, text: text.trim() });
  }

  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

// ── Query strategies ──────────────────────────────────────────────────────────
// SMTC metadata is messier than an API payload: artists arrive as
// "A, B & C feat. D", album names carry suffixes like "(Deluxe Edition)", and
// durations come from the player rather than the release. Each strategy below
// is progressively looser; the first synced hit wins and negatives are cached.

function firstArtist(artist) {
  return String(artist || '')
    .split(/\s*(?:,|&|;|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)[0]
    .trim();
}

function buildStrategies(trackName, artistName, albumName, durationMs) {
  const strategies = [];

  if (albumName && durationMs > 0) {
    strategies.push({ track_name: trackName, artist_name: artistName, album_name: albumName, duration: Math.round(durationMs / 1000).toString() });
  }
  strategies.push({ track_name: trackName, artist_name: artistName });

  const primary = firstArtist(artistName);
  if (primary && primary.toLowerCase() !== String(artistName).toLowerCase()) {
    strategies.push({ track_name: trackName, artist_name: primary });
  }

  return strategies;
}

async function fetchJSON(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB HTTP ${res.status}`);
  return res.json();
}

function extractSynced(data) {
  const synced = typeof data?.syncedLyrics === 'string' ? data.syncedLyrics : '';
  if (!synced) return null;
  const lines = parseLRC(synced);
  return lines.length > 0 ? lines : null;
}

/** Last resort: full-text search, first entry that actually has synced lyrics. */
async function searchFallback(trackName, artistName) {
  const query = `${trackName} ${firstArtist(artistName) || artistName}`.trim();
  const params = new URLSearchParams({ q: query });
  const results = await fetchJSON(`${BASE_URL}/search?${params}`);
  if (!Array.isArray(results)) return null;

  for (const entry of results.slice(0, 5)) {
    const lines = extractSynced(entry);
    if (lines) return lines;
  }
  return null;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Fetch and parse synced lyrics from LRCLIB (free, no key needed).
 * Returns an array of { timeMs, text } or null if not found.
 *
 * @param {string} trackId    Synthetic track ID (for caching only)
 * @param {string} trackName
 * @param {string} artistName
 * @param {string} albumName
 * @param {number} durationMs
 * @returns {Promise<Array<{timeMs: number, text: string}>|null>}
 */
export async function getLyrics(trackId, trackName, artistName, albumName = '', durationMs = 0) {
  if (!trackName || !artistName) return null;
  if (cache.has(trackId)) return cache.get(trackId);

  const strategies = buildStrategies(trackName, artistName, albumName, durationMs);

  for (const strategy of strategies) {
    try {
      const params = new URLSearchParams(strategy);
      const data = await fetchJSON(`${BASE_URL}/get?${params}`);
      const lines = extractSynced(data);
      if (lines) {
        console.log(`[Lyrics] Loaded ${lines.length} synced lines for "${trackName}"`);
        cache.set(trackId, lines);
        return lines;
      }
    } catch (err) {
      // A network blip on one strategy must not kill the whole lookup
      console.error('[Lyrics] Request error:', err.message);
    }
  }

  try {
    const lines = await searchFallback(trackName, artistName);
    if (lines) {
      console.log(`[Lyrics] Loaded ${lines.length} synced lines via search for "${trackName}"`);
      cache.set(trackId, lines);
      return lines;
    }
  } catch (err) {
    console.error('[Lyrics] Search error:', err.message);
  }

  console.log(`[Lyrics] Not found on LRCLIB: "${trackName}" by ${artistName}`);
  cache.set(trackId, null);
  return null;
}