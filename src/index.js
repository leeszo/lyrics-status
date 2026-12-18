import 'dotenv/config';
import { getCurrentTrack } from './media.js';
import { getLyrics } from './lyrics.js';
import { setCustomStatus, clearCustomStatus, onUnauthorized } from './status.js';
import { LyricScheduler } from './scheduler.js';
import { getToken, clearToken } from './config.js';
import { getEnabledSources } from './sources.js';
import { runSetup } from './setup.js';
import { installConsoleCapture } from './logs.js';

const POLL_INTERVAL_MS = 1_000;
const SEEK_THRESHOLD_MS = 3_000;
// A blocked player is the intended behavior, not an error: stay quiet unless
// explicitly diagnosing an empty status.
const DEBUG_IGNORED =
  process.env.DEBUG_SOURCES === '1' || process.argv.includes('--verbose');

// ── State ─────────────────────────────────────────────────────────────────────

let currentTrackId = null;
let scheduler = null;
let lastProgressMs = 0;
let lastPollTime = 0;
let pollInFlight = false;
const ignoredLogged = new Set();

// ── Lyric change handler ──────────────────────────────────────────────────────

function onLineChange(line) {
  const rawText = line.text?.trim() || '';
  const text = rawText.length >= 2 ? rawText : `${rawText} ♪`.trim();

  console.log(`[Lyric] ${text}`);
  setCustomStatus(text);
}

// ── Poll loop ─────────────────────────────────────────────────────────────────

function stopScheduler() {
  if (scheduler) {
    scheduler.stop();
    scheduler = null;
  }
}

async function poll() {
  // PowerShell takes longer than the interval on a slow machine; overlapping
  // polls would spawn a second process per tick and duplicate lyric timers.
  if (pollInFlight) return;
  pollInFlight = true;

  try {
    const { track, ignored } = await getCurrentTrack();
    const now = Date.now();

    // Sessions the user is playing but has not allowed. Off by default: the
    // status staying empty is the restriction working. --verbose turns it on.
    if (DEBUG_IGNORED) {
      for (const entry of ignored) {
        if (ignoredLogged.has(entry.sourceApp)) continue;
        ignoredLogged.add(entry.sourceApp);
        console.log(`[Main] Fonte ignorada: ${entry.sourceApp} (${entry.title})`);
      }
    }

    // ── Nothing allowed is playing ───────────────────────────────────────────
    if (!track || !track.isPlaying) {
      if (currentTrackId !== null) {
        console.log('[Main] Playback stopped, paused, or source not allowed. Clearing status.');
        stopScheduler();
        currentTrackId = null;
        clearCustomStatus();
      }

      lastPollTime = now;
      return;
    }

    // ── Track changed ────────────────────────────────────────────────────────
    if (track.trackId !== currentTrackId) {
      console.log(
        `[Main] ${track.sourceLabel} → "${track.trackName}" by ${track.artistName}`
      );

      currentTrackId = track.trackId;
      stopScheduler();

      const lyrics = await getLyrics(
        track.trackId,
        track.trackName,
        track.artistName,
        track.albumName,
        track.durationMs
      );

      if (lyrics && lyrics.length > 0) {
        scheduler = new LyricScheduler(lyrics, onLineChange);
        scheduler.start(track.progressMs);
      } else {
        setCustomStatus(`♪ ${track.trackName} — ${track.artistName}`);
      }
    }

    // ── Seek detection (same track) ──────────────────────────────────────────
    else if (scheduler && lastPollTime > 0) {
      const elapsed = now - lastPollTime;
      const expectedProgress = lastProgressMs + elapsed;
      const drift = Math.abs(track.progressMs - expectedProgress);

      if (drift > SEEK_THRESHOLD_MS) {
        console.log(
          `[Main] Seek detected (drift ${(drift / 1000).toFixed(1)}s). Resyncing scheduler.`
        );
        scheduler.restart(track.progressMs);
      }
    }

    lastProgressMs = track.progressMs;
    lastPollTime = now;
  } catch (err) {
    console.error('[Main] Poll error:', err.message);
    // Never crash — just log and continue
  } finally {
    pollInFlight = false;
  }
}

// ── Entry point ───────────────────────────────────────────────────────────────

let pollInterval = null;

function resetState() {
  currentTrackId = null;
  lastProgressMs = 0;
  lastPollTime = 0;
  ignoredLogged.clear();
  stopScheduler();
}

async function startPolling() {
  if (pollInterval) clearInterval(pollInterval);
  // Reset track state so the next poll re-fetches everything fresh
  resetState();
  await poll();
  pollInterval = setInterval(poll, POLL_INTERVAL_MS);
}

function logEnabledSources() {
  const sources = getEnabledSources();
  const labels = sources.map((s) => s.label).join(', ');
  console.log(`   Fontes habilitadas: ${labels || '(nenhuma — abra Ajustes)'}`);
}

async function main() {
  console.log('Lyrics Status — iniciando...');

  // --reset: clear saved token and re-run setup
  if (process.argv.includes('--reset')) {
    console.log('[Setup] --reset: limpando token e abrindo Ajustes…');
    clearToken();
  }

  // Register 401 handler — stop everything, re-run setup, then resume
  onUnauthorized(async () => {
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    resetState();

    console.log('\n[Setup] Token expirado. Abrindo Ajustes no navegador…');
    await runSetup();
    console.log('[Setup] ✓ Novo token salvo. Retomando o monitoramento.\n');
    await startPolling();
  });

  const openSettings = process.argv.includes('--settings');
  const noWindow =
    process.argv.includes('--no-window') || process.env.LYRICS_STATUS_NO_WINDOW === '1';

  if (!getToken() || openSettings) {
    console.log(
      openSettings && getToken()
        ? '[Setup] Abrindo Ajustes…'
        : '[Setup] Sem token. Abrindo Ajustes no navegador…'
    );
    await runSetup();
    console.log('[Setup] ✓ Ajustes salvos. Iniciando monitoramento.\n');
  } else {
    console.log('   Token: OK  |  Ctrl+C para parar.\n');
    // Open the Settings window together with the console, without blocking the
    // monitor: lyrics start publishing right away.
    if (!noWindow) {
      console.log('[Setup] Abrindo a janela do app junto com o console…');
      runSetup({ companion: true }).catch(() => {});
    }
  }

  logEnabledSources();
  await startPolling();
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[Main] Shutting down…');
  stopScheduler();
  clearCustomStatus();
  process.exit(0);
});

// Keep the in-app console (Settings → Logs) in sync with the terminal.
installConsoleCapture();

main();