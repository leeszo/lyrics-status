import { THEMES, THEME_CSS, getCategoryLabel, getTheme } from '../themes.js';
import { THEME_INFO } from '../theme-info.js';
import {
  BASE_PAGE_CSS,
  PAGE_CLIENT,
  PAGE_ICONS,
  escapeHtml,
  jsonForScript,
} from './shared.js';

const DETAIL_CSS = `
    .detail-hero {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr);
      gap: 22px;
      align-items: stretch;
      padding: 20px;
    }
    .hero-art { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .hero-frame {
      position: relative;
      overflow: hidden;
      border-radius: 16px;
      border: 1px solid color-mix(in srgb, var(--neon) 48%, var(--line));
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--neon-2) 20%, transparent),
        0 0 30px -10px var(--neon),
        0 24px 46px -26px rgba(0, 0, 0, .95);
      background: #0a0d13;
    }
    .hero-frame .theme-thumb { aspect-ratio: 16 / 9; }
    .hero-frame .theme-thumb::after {
      content: '';
      position: absolute; inset: 0;
      background: linear-gradient(180deg, transparent 52%, rgba(4, 6, 9, .68) 100%);
    }
    .hero-tag {
      position: absolute; left: 12px; top: 12px; z-index: 2;
      padding: 5px 10px; border-radius: 999px;
      background: rgba(5, 7, 11, .74);
      border: 1px solid color-mix(in srgb, var(--neon) 46%, transparent);
      color: var(--accent-text);
      font-size: 9.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase;
      backdrop-filter: blur(8px);
    }
    .hero-caption {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 0 4px;
      font-size: 11px; color: #9aa5b7;
    }
    .hero-caption .swatches { gap: 5px; }
    .hero-caption .swatches i { width: 14px; height: 14px; }
    .hero-copy { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 4px 2px; }
    .hero-copy h1 { font-size: 33px; overflow-wrap: anywhere; }
    .hero-byline { font-size: 12.5px; color: #b7c1d1; line-height: 1.6; }
    .hero-byline b { color: #fff; font-weight: 700; }
    .hero-summary { font-size: 12.5px; line-height: 1.72; color: #ccd4e0; }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 9px; margin-top: auto; padding-top: 8px; }
    .detail-flash { min-height: 18px; margin-top: 2px; font-size: 11.5px; line-height: 1.55; }
    .stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 10px;
    }
    .stat {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 12px 13px;
      border-radius: 13px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 22%, var(--line));
      background: rgba(7, 9, 14, .52);
      min-width: 0;
    }
    .stat-ico {
      flex: 0 0 auto;
      width: 30px; height: 30px;
      display: grid; place-items: center;
      border-radius: 9px;
      color: var(--accent-text);
      background: var(--accent-soft);
      border: 1px solid var(--accent-line);
      box-shadow: 0 0 16px -8px var(--neon);
    }
    .stat-ico .ico-svg { width: 15px; height: 15px; }
    .stat-text { min-width: 0; }
    .stat-label { display: block; font-size: 9.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; color: #8e99ab; }
    .stat-value { display: block; margin-top: 4px; font-size: 12.5px; font-weight: 700; color: #f2f5fa; line-height: 1.4; overflow-wrap: anywhere; }
    .stat-value a { color: var(--accent-text); text-decoration: none; }
    .stat-value a:hover { text-decoration: underline; }
    .prose { margin-top: 4px; }
    .prose p { margin-top: 12px; font-size: 13.5px; line-height: 1.82; color: #d6dce7; text-shadow: 0 1px 6px rgba(0, 0, 0, .7); }
    .prose p:first-child { margin-top: 0; }
    .prose p strong { color: #fff; }
    .subhead {
      margin: 22px 0 8px;
      font-size: 10.5px; font-weight: 800; letter-spacing: .9px; text-transform: uppercase;
      color: #9aa5b7;
      display: flex; align-items: center; gap: 10px;
    }
    .subhead::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--accent-line), var(--line-soft), transparent); }
    .tag-list { margin-top: 13px; }
    .adapt-note, .credit-box {
      padding: 14px 16px;
      border-radius: 13px;
      border: 1px solid var(--line-2);
      border-left: 3px solid var(--neon);
      background: rgba(7, 9, 14, .5);
      box-shadow: 0 0 22px -16px var(--neon);
    }
    .adapt-note p, .credit-box p { font-size: 12.5px; line-height: 1.78; color: #c5cedc; }
    .credit-box p + p { margin-top: 10px; }
    .credit-box .credit-head {
      display: flex; align-items: center; gap: 8px;
      margin-bottom: 9px;
      font-size: 11px; font-weight: 800; letter-spacing: .7px; text-transform: uppercase;
      color: var(--accent-text);
    }
    .credit-box .credit-head .ico-svg { width: 15px; height: 15px; color: var(--neon); }
    .definition-list { display: grid; gap: 8px; margin-top: 11px; }
    .def-row {
      display: grid;
      grid-template-columns: 158px minmax(0, 1fr);
      gap: 10px;
      padding: 9px 12px;
      border-radius: 10px;
      background: rgba(7, 9, 14, .45);
      border: 1px solid rgba(255, 255, 255, .045);
      font-size: 12px; line-height: 1.55;
    }
    .def-row dt { color: #929db0; }
    .def-row dd { color: #e8edf5; overflow-wrap: anywhere; }
    .def-row dd a { color: var(--accent-text); text-decoration: none; }
    .def-row dd a:hover { text-decoration: underline; }
    .def-row code {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 11px;
      padding: 2px 6px; border-radius: 6px;
      background: rgba(255, 255, 255, .07);
      border: 1px solid var(--line-2);
      color: var(--accent-text);
    }
    .pager { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px; }
    .pager-link {
      display: flex; align-items: center; gap: 11px;
      padding: 13px 15px;
      border-radius: 15px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 26%, var(--line));
      background: rgba(10, 12, 18, .58);
      text-decoration: none;
      transition: border-color .16s, box-shadow .16s, background .16s, transform .16s;
    }
    .pager-link:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--neon) 50%, var(--line));
      background: color-mix(in srgb, var(--neon) 8%, rgba(10, 12, 18, .62));
      box-shadow: 0 0 24px -12px var(--neon);
    }
    .pager-link.next { justify-content: flex-end; text-align: right; }
    .pager-link .ico-svg { width: 17px; height: 17px; color: var(--neon); }
    .pager-link small { display: block; font-size: 9.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; color: #8e99ab; }
    .pager-link b { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 750; color: #f2f5fa; }
    .detail-footer { margin-top: 20px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: center; }
    .detail-note { font-size: 11px; color: #8893a5; line-height: 1.6; max-width: 68ch; }
    @media (max-width: 820px) {
      .detail-hero { grid-template-columns: 1fr; }
      .pager { grid-template-columns: 1fr; }
    }
    @media (max-width: 620px) {
      .shell { padding: 18px 14px 40px; }
      .hero-copy h1 { font-size: 27px; }
      h1 { font-size: 27px; }
      .def-row { grid-template-columns: 1fr; gap: 3px; }
    }
`;

const CREDIT_PARAGRAPHS = [
  'Os temas de terceiros exibidos na loja foram publicados originalmente no VSThemes.org e pertencem aos seus respectivos autores. O Lyrics Status não reivindica autoria sobre os nomes, os arquivos CSS originais ou as artes de base; cada trabalho é creditado na ficha do tema e nos links para a página original e para o perfil do autor.',
  'Para funcionar dentro deste app, a paleta de cores foi recriada com variáveis CSS e a arte de fundo foi obtida de uma fonte pública, convertida para WebP e embutida no executável. As imagens ficam apenas no seu computador e em nenhum momento são enviadas para servidores externos.',
  'Se você é autor de um tema e deseja corrigir créditos, atualizar um link ou solicitar a remoção de uma arte, entre em contato pelo repositório do projeto. O tema original do app (Midnight) foi criado junto com a interface de Ajustes e não depende de material de terceiros.',
];

function externalLink(url, label, icon = 'i-external') {
  if (!url) return '';
  return `<a class="btn ghost small" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"><svg class="ico-svg" aria-hidden="true"><use href="#${icon}"></use></svg> ${escapeHtml(label)}</a>`;
}

function statCard(icon, label, value) {
  return `<div class="stat">
          <span class="stat-ico"><svg class="ico-svg" aria-hidden="true"><use href="#${icon}"></use></svg></span>
          <span class="stat-text">
            <span class="stat-label">${escapeHtml(label)}</span>
            <span class="stat-value">${value}</span>
          </span>
        </div>`;
}

function buildDetailClient(themeId) {
  return `
    appearance.forcedTheme = ${jsonForScript(themeId)};
    const DETAIL_THEME_ID = ${jsonForScript(themeId)};
    const useBtn = document.getElementById('use-theme-btn');
    const detailFlash = document.getElementById('detail-flash');
    const useIdle = '<svg class="ico-svg" aria-hidden="true"><use href="#i-palette"></use></svg> Usar este tema';
    const useActive = '<svg class="ico-svg" aria-hidden="true"><use href="#i-check"></use></svg> Em uso';

    function updateUseButton() {
      if (!useBtn) return;
      const active = appearance.prefs.theme === DETAIL_THEME_ID;
      useBtn.disabled = active;
      useBtn.innerHTML = active ? useActive : useIdle;
    }

    if (useBtn) {
      useBtn.addEventListener('click', async function () {
        setFlash(detailFlash, 'Aplicando tema...');
        const res = await saveThemePreference(DETAIL_THEME_ID);
        if (!res.ok) {
          setFlash(detailFlash, res.error, true);
          return;
        }
        updateUseButton();
        setFlash(detailFlash, 'Tema aplicado e salvo. Abra os Ajustes para ajustar fundo, vidro ou cor de destaque.');
      });
    }

    applyAppearance({});
    loadSavedAppearance().then(updateUseButton);
`;
}

export function buildThemeDetailHtml(id) {
  const theme = getTheme(id);
  if (!theme) return null;
  const info = THEME_INFO[theme.id] || {};
  const index = THEMES.findIndex((t) => t.id === theme.id);
  const prev = THEMES[(index - 1 + THEMES.length) % THEMES.length];
  const next = THEMES[(index + 1) % THEMES.length];
  const categoryLabel = getCategoryLabel(theme.category);
  const author = info.author || 'Autor não informado';
  const authorHtml = info.authorUrl
    ? `<a href="${escapeHtml(info.authorUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(author)}</a>`
    : escapeHtml(author);
  const sourceHtml = info.sourceUrl
    ? `<a href="${escapeHtml(info.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(info.sourceName || 'VSThemes.org')}</a>`
    : escapeHtml(info.sourceName || 'Tema original do app');
  const about = Array.isArray(info.about) && info.about.length
    ? info.about
    : ['Este tema faz parte da loja do Lyrics Status e ainda não tem uma ficha detalhada.'];
  const swatches = (theme.swatch || [])
    .map((color) => `<i style="background:${escapeHtml(color)};color:${escapeHtml(color)}"></i>`)
    .join('');
  const tags = Array.isArray(info.tags) && info.tags.length
    ? `<div class="chips tag-list">${info.tags.map((tag) => `<span class="chip"><svg class="ico-svg" style="width:11px;height:11px" aria-hidden="true"><use href="#i-tag"></use></svg>${escapeHtml(tag)}</span>`).join('')}</div>`
    : '';

  const stats = [
    statCard('i-user', 'Autor', info.authorUrl ? authorHtml : escapeHtml(author)),
    statCard('i-store', 'Categoria', escapeHtml(categoryLabel)),
    statCard('i-calendar', 'Publicado em', escapeHtml(info.uploaded || '—')),
    statCard('i-download', 'Downloads', escapeHtml(info.downloads || '—')),
    statCard('i-eye', 'Visualizações', escapeHtml(info.views || '—')),
    statCard('i-heart', 'Curtidas', escapeHtml(info.likes || '—')),
  ].join('\n        ');

  const aboutHtml = about.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n        ');

  return `<!DOCTYPE html>
<html lang="pt-BR" data-theme="${escapeHtml(theme.id)}" data-bg="on" data-custom-accent="0" data-custom-bg="0">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(theme.label)} — Loja de temas — Lyrics Status</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="256x256" href="/icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="description" content="${escapeHtml(`Saiba mais sobre o tema ${theme.label} (${categoryLabel}), de ${author}: origem, créditos e link para o VSThemes.`)}">
  <style>
${BASE_PAGE_CSS}
    ${THEME_CSS}
${DETAIL_CSS}
  </style>
</head>
<body>
  ${PAGE_ICONS}
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="/" title="Voltar aos Ajustes">
        <span class="brand-art"><svg class="ico-svg" aria-hidden="true"><use href="#i-note"></use></svg></span>
        <span class="brand-text">
          <b>Lyrics Status</b>
          <span>Saiba mais · Loja de temas</span>
        </span>
      </a>
      <nav class="topnav" aria-label="Navegação do tema">
        <a class="toplink" href="/"><svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg> Ajustes</a>
        <a class="toplink" href="/themes"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> Loja de temas</a>
        <span class="toplink" title="Posição do tema na loja">Tema ${index + 1} de ${THEMES.length}</span>
      </nav>
    </header>

    <section class="panel detail-hero" aria-label="Prévia do tema ${escapeHtml(theme.label)}">
      <div class="hero-art">
        <div class="hero-frame">
          <span class="hero-tag">Prévia do tema</span>
          <span class="theme-thumb" data-preview="${escapeHtml(theme.id)}" role="img" aria-label="Arte de fundo do tema ${escapeHtml(theme.label)}"></span>
        </div>
        <div class="hero-caption">
          <span>Paleta e arte aplicadas nos Ajustes do app</span>
          <span class="swatches" aria-hidden="true">${swatches}</span>
        </div>
      </div>
      <div class="hero-copy">
        <div class="eyebrow">${escapeHtml(categoryLabel)}</div>
        <h1><span class="grad">${escapeHtml(theme.label)}</span></h1>
        <p class="hero-byline">por <b>${escapeHtml(author)}</b>${info.sourceName ? ` · ${escapeHtml(info.sourceName)}` : ''}</p>
        <p class="hero-summary">${escapeHtml(about[0])}</p>
        <div class="hero-actions">
          <button type="button" class="btn" id="use-theme-btn" data-theme-id="${escapeHtml(theme.id)}"><svg class="ico-svg" aria-hidden="true"><use href="#i-palette"></use></svg> Usar este tema</button>
          <a class="btn ghost small" href="/"><svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg> Voltar aos Ajustes</a>
          ${externalLink(info.sourceUrl, 'Ver no VSThemes')}
          ${externalLink(info.authorUrl, 'Perfil do autor', 'i-user')}
        </div>
        <div class="detail-flash" id="detail-flash" role="status" aria-live="polite"></div>
      </div>
    </section>

    <section class="panel" aria-label="Ficha do tema">
      <div class="panel-title">Ficha do tema <span class="chip">${escapeHtml(theme.id)}</span></div>
      <div class="stat-grid">
        ${stats}
      </div>
    </section>

    <section class="panel" aria-label="Sobre o tema">
      <div class="panel-title">Sobre este tema</div>
      <div class="prose">
        ${aboutHtml}
      </div>
      ${tags}
      <div class="subhead">Adaptação para o Lyrics Status</div>
      <div class="adapt-note"><p>${escapeHtml(info.adaptation || 'A paleta foi adaptada para os painéis de vidro dos Ajustes, mantendo o clima visual do tema original.')}</p></div>
      <div class="subhead">Ficha original</div>
      <dl class="definition-list">
        <div class="def-row"><dt>Nome original</dt><dd>${escapeHtml(info.originalName || theme.label)}</dd></div>
        <div class="def-row"><dt>Origem</dt><dd>${sourceHtml}</dd></div>
        <div class="def-row"><dt>Autor creditado</dt><dd>${info.authorUrl ? `<a href="${escapeHtml(info.authorUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(author)}</a>` : escapeHtml(author)}</dd></div>
        <div class="def-row"><dt>Categoria na loja</dt><dd>${escapeHtml(categoryLabel)}</dd></div>
        <div class="def-row"><dt>Identificador no app</dt><dd><code>${escapeHtml(theme.id)}</code></dd></div>
      </dl>
    </section>

    <section class="panel" aria-label="Créditos e direitos">
      <div class="panel-title">Créditos e direitos</div>
      <div class="credit-box">
        <div class="credit-head"><svg class="ico-svg" aria-hidden="true"><use href="#i-shield"></use></svg> Aviso de crédito</div>
        ${CREDIT_PARAGRAPHS.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n        ')}
      </div>
    </section>

    <nav class="pager" aria-label="Outros temas da loja">
      <a class="pager-link" href="/themes/${escapeHtml(prev.id)}">
        <svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg>
        <span><small>Tema anterior</small><b>${escapeHtml(prev.label)}</b></span>
      </a>
      <a class="pager-link next" href="/themes/${escapeHtml(next.id)}">
        <span><small>Próximo tema</small><b>${escapeHtml(next.label)}</b></span>
        <svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-right"></use></svg>
      </a>
    </nav>

    <footer class="detail-footer">
      <p class="detail-note">Página local servida pelo próprio app. Os links para o VSThemes e para o perfil do autor abrem o site original em uma nova aba; a navegação entre a loja, este tema e os Ajustes acontece nesta mesma janela.</p>
      <a class="btn ghost small" href="/themes"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> Ver todos os temas</a>
    </footer>
  </div>

  <script>
${PAGE_CLIENT}
${buildDetailClient(theme.id)}
  </script>
</body>
</html>`;
}

export function buildThemeNotFoundHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR" data-theme="midnight" data-bg="on">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tema não encontrado — Lyrics Status</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="256x256" href="/icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <style>
${BASE_PAGE_CSS}
${DETAIL_CSS}
  </style>
</head>
<body>
  ${PAGE_ICONS}
  <div class="shell" style="max-width:720px">
    <header class="topbar">
      <a class="brand" href="/">
        <span class="brand-art"><svg class="ico-svg" aria-hidden="true"><use href="#i-note"></use></svg></span>
        <span class="brand-text"><b>Lyrics Status</b><span>Loja de temas</span></span>
      </a>
      <nav class="topnav"><a class="toplink" href="/">Ajustes</a><a class="toplink" href="/themes">Loja de temas</a></nav>
    </header>
    <section class="panel">
      <div class="panel-title">Tema não encontrado</div>
      <p class="lead" style="margin-top:0">Esse identificador não existe na loja de temas do app. Ele pode ter sido digitado errado ou removido do catálogo.</p>
      <div class="hero-actions" style="margin-top:18px">
        <a class="btn" href="/themes"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> Abrir a loja de temas</a>
        <a class="btn ghost" href="/"><svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg> Voltar aos Ajustes</a>
      </div>
    </section>
  </div>
</body>
</html>`;
}
