// In-memory log ring buffer shared by the monitor and the Settings console.
// Console output is captured so the "Logs" tab shows exactly what the terminal
// shows, without spawning a second process or reading files.

const MAX_LINES = 400;
const entries = [];
const subscribers = new Set();
let installed = false;

function formatArg(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.stack || value.message;
  if (value === undefined) return 'undefined';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function levelFor(text, fallback) {
  const line = String(text || '');
  if (line.startsWith('[Lyric]')) return 'lyric';
  if (line.startsWith('[Main]')) return 'main';
  if (line.startsWith('[Setup]')) return 'setup';
  if (line.startsWith('[Status]')) return 'status';
  return fallback;
}

function push(level, args) {
  const text = args.map(formatArg).join(' ');
  const entry = { time: Date.now(), level, text };
  entries.push(entry);
  if (entries.length > MAX_LINES) entries.splice(0, entries.length - MAX_LINES);
  for (const fn of subscribers) {
    try {
      fn(entry);
    } catch {}
  }
  return entry;
}

/** Append a line to the in-app console. */
export function addLog(text, level = 'info') {
  return push(level, [String(text)]);
}

export function getLogs() {
  return entries.slice();
}

export function clearLogs() {
  entries.length = 0;
}

/** Register a listener for new lines. Returns an unsubscribe function. */
export function subscribeLogs(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

/** Mirror console.log/warn/error into the in-app console (once). */
export function installConsoleCapture() {
  if (installed) return;
  installed = true;

  const original = {
    log: console.log.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  };

  console.log = (...args) => {
    push(levelFor(args[0], 'info'), args);
    original.log(...args);
  };
  console.warn = (...args) => {
    push(levelFor(args[0], 'warn'), args);
    original.warn(...args);
  };
  console.error = (...args) => {
    push(levelFor(args[0], 'error'), args);
    original.error(...args);
  };
}