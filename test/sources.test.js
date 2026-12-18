import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Isolate config before the modules are evaluated.
process.env.LYRICS_STATUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'lyrics-status-config-'));

const sources = await import('../src/sources.js');

const SPOTIFY_AUMID = 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify';

test('primeira execução habilita apenas o Spotify', () => {
  const list = sources.getSources();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'spotify');
  assert.equal(list[0].enabled, true);
  assert.equal(sources.getEnabledSources().length, 1);
});

test('presets prontos não repetem o que já está na lista', () => {
  const presets = sources.availablePresets().map((p) => p.id);
  assert.ok(!presets.includes('spotify'), 'Spotify já está habilitado e não deve reaparecer');
  assert.ok(presets.includes('browser-chrome'));
  assert.equal(presets.length, 7);
});

test('isSourceEnabled aceita apenas IDs habilitados', () => {
  assert.equal(sources.isSourceEnabled(SPOTIFY_AUMID), true);
  assert.equal(sources.isSourceEnabled('Spotify.exe'), true);
  assert.equal(sources.isSourceEnabled('chrome.exe'), false);
  assert.equal(sources.isSourceEnabled(''), false);
  assert.equal(sources.isSourceEnabled(null), false);
});

test('pickSession ignora players não habilitados', () => {
  const sessions = [
    { sourceApp: 'chrome.exe', isPlaying: true, title: 'YouTube Music' },
    { sourceApp: SPOTIFY_AUMID, isPlaying: true, title: 'Faixa do Spotify' },
  ];
  const picked = sources.pickSession(sessions);
  assert.equal(picked.source.id, 'spotify');
  assert.equal(picked.session.title, 'Faixa do Spotify');
});

test('pickSession não cai para "qualquer sessão ativa"', () => {
  const sessions = [
    { sourceApp: 'chrome.exe', isPlaying: true, title: 'YouTube Music' },
    { sourceApp: SPOTIFY_AUMID, isPlaying: false, title: 'Spotify pausado' },
  ];
  assert.equal(sources.pickSession(sessions), null);
});

test('ignoredSessions lista o que está tocando fora da allowlist', () => {
  const sessions = [
    { sourceApp: 'chrome.exe', isPlaying: true, title: 'YouTube Music' },
    { sourceApp: SPOTIFY_AUMID, isPlaying: true, title: 'Spotify' },
  ];
  const ignored = sources.ignoredSessions(sessions).map((s) => s.sourceApp);
  assert.deepEqual(ignored, ['chrome.exe']);
});

test('fonte personalizada entra desabilitável e removível', () => {
  const added = sources.addSource({ label: 'Navegador', match: 'chrome.exe' });
  assert.equal(added.ok, true);
  assert.equal(sources.getEnabledSources().length, 2);

  sources.setSourceEnabled(added.id, false);
  assert.deepEqual(
    sources.getEnabledSources().map((s) => s.id),
    ['spotify']
  );

  sources.removeSource(added.id);
  assert.deepEqual(
    sources.getSources().map((s) => s.id),
    ['spotify']
  );
});

test('fonte sem match é recusada em vez de criar config morta', () => {
  const before = sources.getSources().length;
  const result = sources.addSource({ label: 'Vazia', match: '   ' });
  assert.equal(result.ok, false);
  assert.equal(sources.getSources().length, before);
});

test('match inválido é sanitizado (maiúsculas, duplicatas, curto demais)', () => {
  const added = sources.addSource({ label: 'Teste', match: ['  VLC.EXE  ', 'vlc.exe', 'x'] });
  assert.equal(added.ok, true);
  const entry = sources.getSources().find((s) => s.id === added.id);
  assert.deepEqual(entry.match, ['vlc.exe']);
  assert.equal(sources.isSourceEnabled('vlc.exe'), true);
  sources.removeSource(added.id);
});
test('lista de fontes vazia volta ao padrão (Spotify) em vez de ficar sem monitorar', async () => {
  const { updateConfig } = await import('../src/config.js');
  updateConfig({ sources: [] });
  const list = sources.getSources();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'spotify');
  assert.equal(list[0].enabled, true);
  assert.equal(sources.getEnabledSources().length, 1);
});
