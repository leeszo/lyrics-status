import 'dotenv/config';
import { getCurrentTrack } from './media.js';
import { getLyrics } from './lyrics.js';
import { setCustomStatus, clearCustomStatus, onUnauthorized } from './status.js';
import { LyricScheduler } from './scheduler.js';
import { getToken, clearToken } from './config.js';
import { getEnabledSources, ensureDefaultBrowserSource } from './sources.js';
import {
  startSettingsServer,
  closeSettingsServer,
  getPreferences,
} from './setup.js';
import { installConsoleCapture } from './logs.js';
import {
  createInstanceLock,
  readInstanceFile,
  writeInstanceFile,
  clearInstanceFile,
  isProcessAlive,
  waitForInstance,
  probeInstance,
  requestInstance,
} from './instance.js';
import { startTray } from './tray.js';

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
let awaitingNewToken = false;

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

let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
  stopScheduler();
  try {
    clearCustomStatus();
  } catch {}
  try {
    closeSettingsServer();
  } catch {}
  try {
    clearInstanceFile(process.pid);
  } catch {}
  // Give the queued "clear status" request a moment to leave.
  setTimeout(() => process.exit(code), 450);
}

/**
 * Reuse the instance described by `info`: reopen its window, ask it to quit,
 * or restart it for --reset. Returns true when this launch is done (the other
 * instance handled it) and false when a new instance should start.
 */
async function tryReuseInstance(info, opts) {
  if (!info) return false;
  const ready = info.url && !info.starting ? info : await waitForInstance(info);
  const alive = ready
    ? ready.health || (ready.url ? await probeInstance(ready) : null)
    : null;

  if (!alive) {
    if (ready && ready.starting && isProcessAlive(ready.pid)) {
      console.log('[App] Lyrics Status já está iniciando — aguarde a janela abrir.');
      return true;
    }
    return false;
  }

  if (opts.quitOnly) {
    await requestInstance(ready, '/api/quit');
    console.log('[App] Lyrics Status encerrado.');
    return true;
  }

  if (opts.resetRequested) {
    await requestInstance(ready, '/api/quit');
    await new Promise((resolve) => setTimeout(resolve, 900));
    clearInstanceFile(ready.pid);
    return false;
  }

  if (opts.openOnly || opts.openSettings || !opts.noWindow) {
    await requestInstance(ready, '/api/open-window');
    console.log(`[App] Lyrics Status já está rodando — janela aberta em ${ready.url}`);
  } else {
    console.log('[App] Lyrics Status já está rodando em segundo plano.');
  }
  return true;
}

async function main() {
  const openSettings = process.argv.includes('--settings');
  const openOnly = process.argv.includes('--open');
  const quitOnly = process.argv.includes('--quit');
  const resetRequested = process.argv.includes('--reset');
  const noWindow =
    process.argv.includes('--no-window') ||
    process.argv.includes('--background') ||
    process.env.LYRICS_STATUS_NO_WINDOW === '1';

  // ── Already running? Reopen its window, or ask it to quit ────────────────
  const reuse = { quitOnly, resetRequested, openOnly, openSettings, noWindow };
  const existing = readInstanceFile();
  if (await tryReuseInstance(existing, reuse)) return;
  if (existing) clearInstanceFile(existing.pid);

  if (quitOnly) {
    console.log('[App] Nenhuma instância do Lyrics Status está rodando.');
    return;
  }

  // Claim the lock before starting the Settings server: a second launch that
  // happens during startup sees the pid and waits instead of starting a
  // duplicate monitor. If another launch won the race, attach to it.
  let lockOwned = false;
  for (let attempt = 0; attempt < 4 && !lockOwned; attempt++) {
    const lock = createInstanceLock(process.pid);
    if (lock.created) {
      lockOwned = true;
      break;
    }
    const info = lock.info || readInstanceFile();
    if (!info) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      continue;
    }
    if (await tryReuseInstance(info, reuse)) return;
    clearInstanceFile(info.pid);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  console.log('Lyrics Status — iniciando...');

  // --reset: clear saved token and re-run setup
  if (resetRequested) {
    console.log('[Setup] --reset: limpando token e abrindo Ajustes…');
    clearToken();
  }

  // First start after this version: Spotify can be played in a browser tab,
  // and Windows reports that as the browser. Enable the default browser next to
  // Spotify once; after that the user is free to disable or remove it.
  try {
    const browserSource = ensureDefaultBrowserSource();
    if (browserSource.added && browserSource.source) {
      console.log(`[Fontes] Navegador padrão habilitado como fonte: ${browserSource.source.label}`);
    }
  } catch {}

  // Register 401 handler — stop everything, reopen the Settings window, then
  // resume as soon as a new token is confirmed. Reuses the same server.
  onUnauthorized(async () => {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    resetState();

    console.log('\n[Setup] Token expirado. Abrindo Ajustes…');
    awaitingNewToken = true;
    try {
      const setup = await startSettingsServer({ open: false });
      const waitForFinish = setup.waitForFinish();
      setup.openWindow();
      await waitForFinish;
      awaitingNewToken = false;
      console.log('[Setup] ✓ Novo token salvo. Retomando o monitoramento.\n');
      await startPolling();
    } catch (err) {
      awaitingNewToken = false;
      console.error('[Setup] Não foi possível abrir os Ajustes:', err.message);
    }
  });

  const hasSavedToken = !!getToken();
  const prefs = getPreferences();
  const shouldOpen =
    openSettings ||
    openOnly ||
    resetRequested ||
    (!hasSavedToken && !noWindow) ||
    (hasSavedToken && !noWindow && !prefs.startInBackground);

  let setup = null;
  try {
    setup = await startSettingsServer({
      open: shouldOpen,
      onQuit: () => shutdown(0),
      onFinish: () => {
        // First run: saving a valid token starts the monitor right away.
        // Later: re-evaluate the current track so the first lyric after setup
        // shows up without waiting for a track change.
        if (awaitingNewToken || !getToken()) return;
        if (pollInterval) {
          resetState();
        } else {
          console.log('[Setup] Token salvo — iniciando o monitoramento.\n');
          logEnabledSources();
          startPolling().catch((err) => console.error('[Main] Poll error:', err.message));
        }
      },
    });
    writeInstanceFile({ pid: process.pid, port: setup.port, url: setup.url });
    startTray({ url: setup.url });
    if (shouldOpen) {
      console.log('[Setup] Janela do app aberta junto com o console — fechar a janela mantém o app em segundo plano.');
    } else if (!noWindow && prefs.startInBackground) {
      console.log('[Setup] Iniciando em segundo plano (preferência ativa) — use o .exe ou o ícone da bandeja para abrir a janela.');
    } else if (noWindow) {
      console.log('[Setup] Janela suprimida (--no-window) — use o .exe ou o ícone da bandeja para abrir quando quiser.');
    }
  } catch (err) {
    console.error('[Setup] Não foi possível iniciar o servidor dos Ajustes:', err.message);
    if (lockOwned) clearInstanceFile(process.pid);
  }

  console.log(
    hasSavedToken
      ? '   Token: OK  |  Ctrl+C para parar.\n'
      : '   Token: ainda não salvo — salve nos Ajustes para publicar as letras.\n'
  );
  logEnabledSources();
  // With a saved token the monitor starts right away and never waits for the
  // Settings window. Without a token, saving one in the window starts it.
  if (getToken()) await startPolling();
}

// Handle graceful shutdown (Ctrl+C, console close, tray "Sair", UI button)
process.on('SIGINT', () => {
  console.log('\n[Main] Encerrando…');
  shutdown(0);
});
process.on('SIGTERM', () => shutdown(0));
process.on('exit', () => {
  try {
    clearInstanceFile(process.pid);
  } catch {}
});

// Keep the in-app console (Settings → Logs) in sync with the terminal.
installConsoleCapture();

main().catch((err) => {
  console.error('[Main] Erro fatal:', err);
  process.exit(1);
});