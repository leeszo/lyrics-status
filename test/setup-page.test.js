import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LYRICS_STATUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'lyrics-status-html-'));

const { SETUP_HTML, THEMES, sanitizeTheme, sanitizePreferences, DEFAULT_THEME } = await import('../src/setup.js');
const { THEME_BACKGROUNDS } = await import('../src/theme-assets.js');
const { THEME_INFO } = await import('../src/theme-info.js');
const { buildStoreHtml } = await import('../src/pages/store.js');
const { buildThemeDetailHtml, buildThemeNotFoundHtml } = await import('../src/pages/theme.js');
const { escapeHtml } = await import('../src/pages/shared.js');

const NEW_THEME_IDS = [
  'your-name', 'toji-fushiguro', 'spirit-blossom', 'black-city', 'evangelion',
  'horizon-zero-dawn', 'nervozeus', 'ken-kaneki', 'miku', 'date-a-live',
  'csgo', 'gojo-blue', 'hisoka', 'akame', 'rem', 'miku-winter', 'levi',
  'akane-kurokawa', 'stockings', 'kanna', 'hollow-knight-art', 'hollow-knight-blue',
  'hu-tao', 'satoru-gojo', 'dazai', 'astolfo',
];

const OLD_THEME_IDS = [
  'midnight', 'aurora', 'nerv', 'kirby', 'zero-two', 'sword-art', 'pretty-dark',
  'solyanka', 'gojo', 'kobayashi', 'blue-sphere', 'anime-blue',
];

function inlineScript(html) {
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, 'script inline não encontrado');
  return match[1];
}

test('a página de Ajustes tem o script inline sintaticamente válido', () => {
  // new Function só compila: nenhum DOM é tocado aqui.
  assert.doesNotThrow(() => new Function(inlineScript(SETUP_HTML)));
});

test('a identidade do app é Lyrics Status, sem resquícios de nomes antigos ou dados locais', () => {
  assert.match(SETUP_HTML, /<title>Lyrics Status — Ajustes<\/title>/);
  assert.match(SETUP_HTML, /<b>Lyrics Status<\/b>/);
  assert.match(SETUP_HTML, /%APPDATA%\\lyrics-status\\config\.json/);
  assert.doesNotMatch(SETUP_HTML, /C:\\Users\\/i);
});

test('a página de Ajustes tem navegação por abas e mantém sugestões, players e tutorial', () => {
  assert.match(SETUP_HTML, /data-pane="appearance"/);
  assert.match(SETUP_HTML, /data-pane="token"/);
  assert.match(SETUP_HTML, /data-pane="sources"/);
  assert.match(SETUP_HTML, /data-pane="players"/);
  assert.match(SETUP_HTML, /data-pane="logs"/);
  assert.match(SETUP_HTML, /data-pane="suggestions"/);
  assert.match(SETUP_HTML, /data-pane="help"/);
  assert.match(SETUP_HTML, /id="log-view"/);
  assert.match(SETUP_HTML, /Só linhas de letra/);
  assert.match(SETUP_HTML, /rel="icon"[^>]*href="\/favicon\.ico"/);
  assert.match(SETUP_HTML, /rel="manifest"[^>]*href="\/manifest\.webmanifest"/);
  assert.match(SETUP_HTML, /sugestões de sites/);
  assert.match(SETUP_HTML, /Tutorial/);
  assert.match(SETUP_HTML, /Players/);
  assert.match(SETUP_HTML, /Opções avançadas/);
  assert.match(SETUP_HTML, /id="opt-bg"/);
  assert.match(SETUP_HTML, /id="opt-blur"/);
  assert.match(SETUP_HTML, /id="opt-dim"/);
  assert.match(SETUP_HTML, /id="opt-panel"/);
  assert.match(SETUP_HTML, /id="opt-accent"/);
  assert.match(SETUP_HTML, /id="opt-file"/);
  assert.match(SETUP_HTML, /Abrir loja de temas/);
  assert.match(SETUP_HTML, /href="\/themes"/);
  assert.doesNotMatch(SETUP_HTML, /<script>[\s\S]*?\\`/, 'não deve sobrar escape de template no HTML');
});

test('os 38 temas existem com CSS, card e imagem de fundo servida pelo app', () => {
  assert.equal(THEMES.length, 38);
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length, 'ids de tema devem ser únicos');
  for (const id of [...OLD_THEME_IDS, ...NEW_THEME_IDS]) {
    assert.ok(THEMES.some((t) => t.id === id), `tema ausente: ${id}`);
    assert.match(SETUP_HTML, new RegExp(`html\\[data-theme="${id}"\\]`), `CSS ausente: ${id}`);
    assert.match(SETUP_HTML, new RegExp(`"id":"${id}"`), `card ausente: ${id}`);
    assert.match(
      SETUP_HTML,
      new RegExp(`\\.theme-thumb\\[data-preview="${id}"\\]`),
      `miniatura ausente: ${id}`
    );
    if (id !== 'midnight') {
      assert.match(THEME_BACKGROUNDS[id] || '', /^data:image\/webp;base64,/, `fundo embutido ausente: ${id}`);
      assert.match(
        SETUP_HTML,
        new RegExp(`html\\[data-theme="${id}"\\][\\s\\S]*?--bg-image: url\\("/theme-bg/${id}\\.webp"\\)`),
        `fundo CSS ausente: ${id}`
      );
    }
  }
  assert.ok(THEMES.some((t) => t.id === DEFAULT_THEME));
  // As imagens agora são servidas por /theme-bg/<id>.webp; o HTML não carrega mais os data URIs gigantes.
  assert.ok(SETUP_HTML.length < 400_000, 'HTML dos Ajustes ficou grande demais');
  assert.doesNotMatch(SETUP_HTML, /--bg-image: url\("data:image\/webp/);
});

test('os cards dos temas não mostram legenda de cores e têm o botão Saiba mais', () => {
  assert.doesNotMatch(SETUP_HTML, /"hint"\s*:/, 'metadados de tema não devem ter hint de cores');
  assert.doesNotMatch(SETUP_HTML, /class="thint"/, 'card não deve renderizar legenda de cores');
  assert.doesNotMatch(SETUP_HTML, /branco \+ ciano/);
  assert.match(SETUP_HTML, /Saiba mais/);
  assert.match(SETUP_HTML, /href="\/themes\/' \+ t\.id \+ '"/);
  assert.doesNotMatch(SETUP_HTML, /class="theme-more"[^>]*target=/, 'Saiba mais deve abrir na mesma janela');
});

test('a página usa ícones SVG no lugar de emojis e tem neon nos painéis', () => {
  assert.match(SETUP_HTML, /<symbol id="i-palette"/);
  assert.match(SETUP_HTML, /<symbol id="i-sliders"/);
  assert.match(SETUP_HTML, /<symbol id="i-store"/);
  assert.match(SETUP_HTML, /<use href="#i-note"/);
  assert.match(SETUP_HTML, /<use href="#i-eye"/);
  assert.doesNotMatch(SETUP_HTML, /\p{Extended_Pictographic}/u, 'não deve haver emoji no HTML');
  assert.match(SETUP_HTML, /--neon: var\(--accent\)/);
  assert.match(SETUP_HTML, /\.panel::before/);
  assert.match(SETUP_HTML, /color-mix\(in srgb, var\(--neon\)/);
});

test('tema desconhecido ou inválido cai no padrão', () => {
  assert.equal(sanitizeTheme('aurora'), 'aurora');
  assert.equal(sanitizeTheme('your-name'), 'your-name');
  assert.equal(sanitizeTheme('toji-fushiguro'), 'toji-fushiguro');
  assert.equal(sanitizeTheme('nao-existe'), DEFAULT_THEME);
  assert.equal(sanitizeTheme('<script>'), DEFAULT_THEME);
  assert.equal(sanitizeTheme(undefined), DEFAULT_THEME);
});

test('preferências de aparência são sanitizadas e limitadas', () => {
  const clean = sanitizePreferences({
    theme: 'gojo',
    background: false,
    bgBlur: 999,
    bgDim: -10,
    panelOpacity: 5,
    accent: '#ABCDEF',
    customBg: 'javascript:alert(1)',
  });
  assert.equal(clean.theme, 'gojo');
  assert.equal(clean.background, false);
  assert.equal(clean.bgBlur, 24);
  assert.equal(clean.bgDim, 0);
  assert.equal(clean.panelOpacity, 35);
  assert.equal(clean.accent, '#abcdef');
  assert.equal(clean.customBg, '');

  const fallback = sanitizePreferences({ theme: 'hack', accent: 'red', bgBlur: 'x' });
  assert.equal(fallback.theme, DEFAULT_THEME);
  assert.equal(fallback.accent, '');
  assert.equal(fallback.bgBlur, 4);
  assert.equal(fallback.background, true);

  const dataUrl = 'data:image/webp;base64,UklGRg==';
  assert.equal(sanitizePreferences({ customBg: dataUrl }).customBg, dataUrl);
  assert.equal(sanitizePreferences({ theme: 'astolfo' }).theme, 'astolfo');
});

test('a loja de temas é uma página própria, organizada e sem emojis', () => {
  const html = buildStoreHtml('kirby');
  assert.doesNotThrow(() => new Function(inlineScript(html)));
  assert.match(html, /<html lang="pt-BR" data-theme="kirby"/);
  assert.match(html, /Loja de temas/);
  assert.match(html, /<title>Loja de temas — Lyrics Status<\/title>/);
  assert.match(html, /<b>Lyrics Status<\/b>/);
  assert.match(html, /id="store-search"/);
  assert.match(html, /id="store-sort"/);
  assert.match(html, /id="store-grid"/);
  assert.match(html, /data-cat="anime"/);
  assert.match(html, /data-cat="games"/);
  assert.match(html, /data-cat="dark"/);
  assert.match(html, /data-cat="original"/);
  assert.match(html, /Limpar filtros/);
  assert.match(html, /Usar tema/);
  assert.match(html, /Saiba mais/);
  assert.doesNotMatch(html, /\p{Extended_Pictographic}/u, 'não deve haver emoji na loja');
  assert.doesNotMatch(html, /"hint"\s*:/);
  assert.doesNotMatch(html, /class="thint"/);
  assert.equal((html.match(/class="store-card/g) || []).length, THEMES.length);
  for (const theme of THEMES) {
    assert.match(html, new RegExp(`href="/themes/${theme.id}"`), `link do tema ausente na loja: ${theme.id}`);
    assert.match(html, new RegExp(`data-use="${theme.id}"`), `botão de aplicar ausente: ${theme.id}`);
  }
  // Navegação interna (loja -> detalhes e loja -> ajustes) fica na mesma janela.
  assert.doesNotMatch(html, /href="\/(?:themes)?[^"]*"[^>]*target="_blank"/);
  assert.match(html, /href="\/"/);
  // O tema atual aparece marcado.
  assert.match(html, /class="store-card is-active" data-id="kirby"/);
  assert.match(html, /html\[data-theme="kirby"\][\s\S]*?--bg-image: url\("\/theme-bg\/kirby\.webp"\)/);
});

test('cada tema tem uma página Saiba mais extensa com origem, créditos e links', () => {
  for (const theme of THEMES) {
    const info = THEME_INFO[theme.id];
    assert.ok(info, `ficha ausente: ${theme.id}`);
    assert.ok(Array.isArray(info.about) && info.about.length >= 3, `texto curto demais: ${theme.id}`);
    assert.ok(info.adaptation && info.adaptation.length > 40, `adaptação ausente: ${theme.id}`);

    const html = buildThemeDetailHtml(theme.id);
    assert.ok(html, `página ausente: ${theme.id}`);
    assert.doesNotThrow(() => new Function(inlineScript(html)), `script inválido: ${theme.id}`);
    assert.doesNotThrow(() => new Function(inlineScript(buildStoreHtml(theme.id))));
    assert.doesNotMatch(html, /\p{Extended_Pictographic}/u, `emoji na página: ${theme.id}`);
    assert.match(html, new RegExp(`<html lang="pt-BR" data-theme="${theme.id}"`));
    assert.match(html, new RegExp(`data-preview="${theme.id}"`));
    assert.match(html, new RegExp(`<title>${theme.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} —`));
    assert.ok(html.includes(escapeHtml(info.author)), `autor ausente: ${theme.id}`);
    assert.match(html, /Lyrics Status/);
    assert.match(html, /Sobre este tema/);
    assert.match(html, /Créditos e direitos/);
    assert.match(html, /Aviso de crédito/);
    assert.match(html, /VSThemes/);
    assert.match(html, /Saiba mais/);
    assert.match(html, /href="\/themes"/);
    assert.match(html, /href="\/"/);
    assert.match(html, /id="use-theme-btn"/);
    assert.doesNotMatch(html, /href="\/(?:themes)?[^"]*"[^>]*target="_blank"/);
    assert.ok(html.includes(escapeHtml(info.about[0])), `primeiro parágrafo ausente: ${theme.id}`);
    if (info.sourceUrl) {
      assert.ok(
        html.includes(`href="${escapeHtml(info.sourceUrl)}" target="_blank" rel="noopener noreferrer"`),
        `link externo do VSThemes ausente: ${theme.id}`
      );
    }
    if (info.authorUrl) {
      assert.ok(
        html.includes(`href="${escapeHtml(info.authorUrl)}" target="_blank" rel="noopener noreferrer"`),
        `link externo do autor ausente: ${theme.id}`
      );
    }
  }
  assert.equal(buildThemeDetailHtml('nao-existe'), null);
  assert.equal(buildThemeDetailHtml('<script>'), null);

  const notFound = buildThemeNotFoundHtml();
  assert.match(notFound, /Tema não encontrado/);
  assert.match(notFound, /href="\/themes"/);
  assert.doesNotMatch(notFound, /\p{Extended_Pictographic}/u);
});

test('Ajustes tem segundo plano, sair com confirmacao e nao troca a tela por Tudo pronto', () => {
  assert.match(SETUP_HTML, /id="opt-background"/);
  assert.match(SETUP_HTML, /id="quit-btn"/);
  assert.match(SETUP_HTML, /id="quit-modal"/);
  assert.match(SETUP_HTML, /\/api\/quit/);
  assert.match(SETUP_HTML, /\/api\/health/);
  assert.match(SETUP_HTML, /App em execu/);
  assert.doesNotMatch(SETUP_HTML, /Tudo pronto/);
  assert.doesNotMatch(SETUP_HTML, /Pode fechar esta aba/);
});

test('Ajustes destacam token local e a fonte do navegador', () => {
  assert.match(SETUP_HTML, /id="token-privacy"/);
  assert.match(SETUP_HTML, /Seu token nunca sai da sua máquina/);
  assert.match(SETUP_HTML, /não tem servidor, conta nem telemetria/);
  assert.match(SETUP_HTML, /id="browser-source-tip"/);
  assert.match(SETUP_HTML, /A fonte do navegador precisa estar ligada/);
  assert.match(SETUP_HTML, /id="default-browser-name"/);
  assert.match(SETUP_HTML, /id="players-source-tip"/);
  assert.match(SETUP_HTML, /Habilitar fonte/);
  assert.match(SETUP_HTML, /enableDetected/);
  assert.match(SETUP_HTML, /<symbol id="i-shield"/);
  assert.match(SETUP_HTML, /<symbol id="i-globe"/);
  assert.match(SETUP_HTML, /Só música/);
  assert.match(SETUP_HTML, /toggleMusicOnly/);
  assert.match(SETUP_HTML, /action:\s*'musiconly'/);
  assert.match(SETUP_HTML, /ignorado pelo filtro/);
  assert.match(SETUP_HTML, /musicOnly/);
  assert.doesNotMatch(SETUP_HTML, /\p{Extended_Pictographic}/u, 'não deve haver emoji nos callouts');
});
