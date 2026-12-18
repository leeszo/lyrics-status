import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const configDir = mkdtempSync(join(tmpdir(), 'lyrics-status-life-'));
process.env.LYRICS_STATUS_CONFIG_DIR = configDir;
process.env.LYRICS_STATUS_NO_BROWSER = '1';
process.env.LYRICS_STATUS_NO_TRAY = '1';
process.env.LYRICS_STATUS_PORT = '20678';

const { startSettingsServer, closeSettingsServer, getPreferences } = await import('../src/setup.js');
const { saveToken } = await import('../src/config.js');
const instance = await import('../src/instance.js');
const { startTray, buildTrayArgs, isTraySupported } = await import('../src/tray.js');

async function postJson(url, body = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test('servidor de Ajustes continua de pé depois de /api/finish', async () => {
  saveToken('token-de-teste-com-tamanho-suficiente-123');
  let finished = 0;
  const controller = await startSettingsServer({
    open: false,
    onFinish: () => { finished += 1; },
  });
  assert.ok(controller.port > 0);
  assert.equal(controller.isRunning(), true);
  const base = instance.probeBaseUrl(controller.url);

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.app, 'lyrics-status');
  assert.equal(health.pid, process.pid);

  const finish = await postJson(`${base}/api/finish`);
  assert.equal(finish.data.ok, true);
  assert.equal(finished, 1);
  await new Promise((r) => setTimeout(r, 600));

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  const healthAfter = await fetch(`${base}/api/health`);
  assert.equal(healthAfter.status, 200);
  assert.equal(controller.isRunning(), true);
  closeSettingsServer();
});

test('startSettingsServer é único e /api/quit chama onQuit', async () => {
  let quitCalls = 0;
  const first = await startSettingsServer({
    open: false,
    onQuit: () => {
      quitCalls += 1;
      closeSettingsServer();
    },
  });
  const second = await startSettingsServer({ open: false });
  assert.equal(first, second);

  const quit = await postJson(`${instance.probeBaseUrl(first.url)}/api/quit`);
  assert.equal(quit.data.ok, true);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(quitCalls, 1);
  assert.equal(first.isRunning(), false);
  closeSettingsServer();
});

test('preferência de iniciar em segundo plano é sanitizada e preservada', async () => {
  const defaults = getPreferences();
  assert.equal(typeof defaults.startInBackground, 'boolean');
  const { updateConfig } = await import('../src/config.js');
  updateConfig({ preferences: { ...defaults, startInBackground: true } });
  assert.equal(getPreferences().startInBackground, true);
  updateConfig({ preferences: { ...defaults, startInBackground: 'sim' } });
  assert.equal(getPreferences().startInBackground, false);
});

test('arquivo de instância identifica o processo e é limpo com segurança', () => {
  instance.clearInstanceFile();
  instance.writeInstanceFile({ pid: 12345, port: 20679, url: 'http://localhost:20679' });
  const info = instance.readInstanceFile();
  assert.equal(info.pid, 12345);
  assert.equal(info.port, 20679);
  assert.equal(info.url, 'http://localhost:20679');

  // Another pid must not wipe the descriptor.
  instance.clearInstanceFile(999);
  assert.ok(instance.readInstanceFile());
  instance.clearInstanceFile(12345);
  assert.equal(instance.readInstanceFile(), null);
});

test('tray só no Windows, com argumentos próprios e respeitando desativação', () => {
  const args = buildTrayArgs('C:\\tmp\\tray.ps1', 'http://localhost:20678', 42, 'C:\\app\\icon.ico');
  assert.ok(args.includes('-WindowStyle'));
  assert.equal(args[args.indexOf('-BaseUrl') + 1], 'http://localhost:20678');
  assert.equal(args[args.indexOf('-AppPid') + 1], '42');
  if (process.platform === 'win32') {
    assert.equal(isTraySupported(), false, 'LYRICS_STATUS_NO_TRAY=1 desativa');
  } else {
    assert.equal(isTraySupported(), false);
  }
  assert.equal(startTray({ url: 'http://localhost:1' }), false);
});

test('trava de instancia unica e exclusiva e publica o pid antes do servidor', () => {
  instance.clearInstanceFile();
  const first = instance.createInstanceLock(process.pid);
  assert.equal(first.created, true);
  const info = instance.readInstanceFile();
  assert.equal(info.pid, process.pid);
  assert.equal(info.starting, true);
  assert.equal(info.url, '');
  const second = instance.createInstanceLock(99999);
  assert.equal(second.created, false);
  assert.equal(second.info.pid, process.pid);
  instance.clearInstanceFile();
  assert.equal(instance.readInstanceFile(), null);
});

test('sondas internas usam 127.0.0.1 no lugar de localhost (IPv6 no exe empacotado)', () => {
  assert.equal(instance.probeBaseUrl('http://localhost:6768'), 'http://127.0.0.1:6768');
  assert.equal(instance.probeBaseUrl('http://localhost'), 'http://127.0.0.1');
  assert.equal(instance.probeBaseUrl('http://127.0.0.1:6768'), 'http://127.0.0.1:6768');
  assert.equal(instance.probeBaseUrl(''), '');
});
