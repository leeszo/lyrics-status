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
  assert.ok(presets.includes('browser-brave'));
  assert.equal(presets.length, 8);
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

test('adicionar uma fonte que já existe apenas religa, sem duplicar', () => {
  const added = sources.addSource({ label: 'Navegador', match: 'chrome.exe' });
  assert.equal(added.ok, true);
  sources.setSourceEnabled(added.id, false);
  assert.equal(sources.isSourceEnabled('chrome.exe'), false);

  const again = sources.addSource({ label: 'Chrome', match: ['chrome.exe'] });
  assert.equal(again.ok, true);
  assert.equal(again.enabledExisting, true);
  assert.equal(sources.isSourceEnabled('chrome.exe'), true);
  assert.equal(
    sources.getSources().filter((s) => s.match.includes('chrome.exe')).length,
    1
  );
  sources.removeSource(again.id);
});

test('ProgId do navegador padrão vira uma fonte reconhecível', () => {
  assert.equal(sources.browserSourceFromProgId(''), null);
  assert.equal(sources.browserSourceFromProgId('ChromeHTML').id, 'browser-chrome');
  assert.equal(sources.browserSourceFromProgId('MSEdgeHTM').id, 'browser-edge');
  assert.equal(
    sources.browserSourceFromProgId('FirefoxURL-308046B0AF4A39CB').id,
    'browser-firefox'
  );
  assert.equal(sources.browserSourceFromProgId('BraveHTML').id, 'browser-brave');
  assert.equal(sources.browserSourceFromProgId('VivaldiHTM').id, 'browser-vivaldi');
  assert.equal(sources.isBrowserApp('Brave'), true);
  assert.equal(sources.isBrowserApp('chrome.exe'), true);
  assert.equal(sources.isBrowserApp('Spotify.exe'), false);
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

test('navegador padrao entra habilitado uma unica vez, ao lado do Spotify', async () => {
  const { updateConfig } = await import('../src/config.js');
  updateConfig({
    browserSourceSeeded: false,
    sources: [
      { id: 'spotify', label: 'Spotify', match: ['spotify'], enabled: true, preset: true },
    ],
  });
  assert.equal(sources.getSources().length, 1);

  const detected = sources.browserSourceFromProgId('BraveHTML');
  assert.equal(detected.id, 'browser-brave');
  assert.deepEqual(detected.match, ['brave.exe', 'brave']);

  const first = sources.ensureDefaultBrowserSource(detected);
  assert.equal(first.added, true);
  const list = sources.getSources();
  assert.equal(list.length, 2);
  const browser = list.find((s) => s.id === 'browser-brave');
  assert.equal(browser.enabled, true);
  assert.equal(browser.browser, true);
  assert.equal(sources.isSourceEnabled('Brave'), true);

  const second = sources.ensureDefaultBrowserSource(detected);
  assert.equal(second.added, false);
  assert.equal(sources.getSources().length, 2);
});

test('Só música ignora TikTok/YouTube e aceita uma faixa do Spotify Web', () => {
  const brave = sources.getSources().find((s) => s.browser);
  assert.ok(brave, 'o navegador padrão deve estar na lista');
  assert.equal(brave.musicOnly, true);
  sources.setSourceEnabled(brave.id, true);

  const tiktok = {
    sourceApp: 'Brave',
    isPlaying: true,
    title: 'TikTok - Make Your Day',
    artist: '',
    albumTitle: '',
  };
  const youtube = {
    sourceApp: 'Brave',
    isPlaying: true,
    title: 'Vídeo qualquer',
    artist: 'Canal',
    albumTitle: '',
  };
  const youtubeNamed = {
    sourceApp: 'Brave',
    isPlaying: true,
    title: 'Vídeo qualquer',
    artist: 'Canal',
    albumTitle: 'YouTube',
  };
  const spotifyWeb = {
    sourceApp: 'Brave',
    isPlaying: true,
    title: 'Faixa do Spotify Web',
    artist: 'Artista',
    albumTitle: 'Álbum',
  };

  assert.equal(sources.looksLikeNonMusicSession(tiktok), true);
  assert.equal(sources.looksLikeNonMusicSession(youtube), true);
  assert.equal(sources.looksLikeNonMusicSession(youtubeNamed), true);
  assert.equal(sources.looksLikeNonMusicSession(spotifyWeb), false);

  assert.equal(sources.pickSession([tiktok]), null);
  assert.equal(sources.pickSession([youtube]), null);
  assert.equal(sources.pickSession([youtubeNamed]), null);
  assert.equal(sources.pickSession([spotifyWeb]).session.title, 'Faixa do Spotify Web');
  assert.equal(sources.ignoredSessions([tiktok, spotifyWeb]).length, 1);

  sources.setSourceMusicOnly(brave.id, false);
  assert.equal(sources.pickSession([tiktok]).session.title, 'TikTok - Make Your Day');
  sources.setSourceMusicOnly(brave.id, true);
});

test('atualizacao re-habilita o navegador padrao uma vez com Só música', async () => {
  const { updateConfig } = await import('../src/config.js');
  updateConfig({
    browserSourceSeeded: true,
    browserMusicOnlySeeded: false,
    sources: [
      { id: 'spotify', label: 'Spotify', match: ['spotify'], enabled: true, preset: true },
    ],
  });

  const detected = sources.browserSourceFromProgId('BraveHTML');
  const first = sources.ensureDefaultBrowserSource(detected);
  assert.equal(first.added, true);
  const brave = sources.getSources().find((s) => s.id === 'browser-brave');
  assert.ok(brave);
  assert.equal(brave.musicOnly, true);
  assert.equal(sources.isSourceEnabled('Brave'), true);

  const second = sources.ensureDefaultBrowserSource(detected);
  assert.equal(second.added, false);
  assert.equal(sources.getSources().filter((s) => s.browser).length, 1);
});
