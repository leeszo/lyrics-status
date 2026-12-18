import { getMediaSessions } from './smtc.js';
import { getEnabledSources, pickSession, ignoredSessions } from './sources.js';

/** Normalized, cache-stable track identity. Source is part of the key so the
 * same song on two players never shares lyrics/scheduler state. */
export function makeTrackId(sourceId, title, artist) {
  const slug = [sourceId, title, artist]
    .filter((part) => typeof part === 'string' && part.trim())
    .join('|')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[^a-z0-9 |._-]/g, '');
  return slug || 'unknown';
}

/** Raw sessions, for the Settings page "detected players" list. */
export async function getDetectedSessions() {
  return getMediaSessions();
}

/**
 * Returns the track the app is allowed to display.
 *
 * @returns {Promise<{
 *   track: null | {
 *     isPlaying: boolean, trackId: string, trackName: string, artistName: string,
 *     albumName: string, progressMs: number, durationMs: number,
 *     sourceId: string, sourceLabel: string, sourceApp: string,
 *   },
 *   ignored: Array<{sourceApp: string, title: string}>,
 *   enabledSources: number,
 * }>}
 */
export async function getCurrentTrack() {
  const sources = getEnabledSources();
  const sessions = await getMediaSessions();

  if (sources.length === 0) {
    return { track: null, ignored: [], enabledSources: 0 };
  }

  const picked = pickSession(sessions, sources);
  const ignored = ignoredSessions(sessions, sources)
    .filter((s) => s.title)
    .map((s) => ({ sourceApp: s.sourceApp, title: s.title }));

  if (!picked) return { track: null, ignored, enabledSources: sources.length };

  const { session, source } = picked;
  if (!session.title) return { track: null, ignored, enabledSources: sources.length };

  // SMTC reports position at lastUpdatedMs; extrapolate while playing, then
  // clamp so a stale duration can never produce a negative or past-end seek.
  const age = Math.max(0, Date.now() - (session.lastUpdatedMs || Date.now()));
  const rawProgress = session.isPlaying ? session.positionMs + age : session.positionMs;
  const progressMs = session.durationMs > 0
    ? Math.min(Math.max(0, rawProgress), session.durationMs)
    : Math.max(0, rawProgress);

  return {
    track: {
      isPlaying: session.isPlaying,
      trackId: makeTrackId(source.id, session.title, session.artist),
      trackName: session.title,
      artistName: session.artist,
      albumName: session.albumTitle || '',
      progressMs,
      durationMs: session.durationMs || 0,
      sourceId: source.id,
      sourceLabel: source.label,
      sourceApp: session.sourceApp,
    },
    ignored,
    enabledSources: sources.length,
  };
}