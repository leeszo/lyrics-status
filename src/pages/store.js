import { THEMES, THEME_CATEGORIES, getCategoryLabel, sanitizeTheme, DEFAULT_THEME } from '../themes.js';
import { THEME_INFO } from '../theme-info.js';
import { THEME_CSS } from '../themes.js';
import {
  BASE_PAGE_CSS,
  PAGE_CLIENT,
  PAGE_ICONS,
  escapeHtml,
  jsonForScript,
} from './shared.js';

const STORE_CSS = `
    .store-head { padding: 4px 4px 20px; }
    .head-stats { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 16px; }
    .stat-pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 8px 12px; border-radius: 12px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 28%, var(--line));
      background: rgba(10, 12, 18, .58);
      font-size: 11.5px; color: #c7d0de;
    }
    .stat-pill b { color: #fff; font-weight: 750; }
    .stat-pill .ico-svg { width: 14px; height: 14px; color: var(--neon); }
    .store-toolbar { display: flex; flex-direction: column; gap: 13px; }
    .toolbar-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    .search-wrap { position: relative; flex: 1 1 280px; min-width: 220px; }
    .search-wrap .ico-svg {
      position: absolute; left: 13px; top: 50%; transform: translateY(-50%);
      width: 16px; height: 16px; color: #8d97a8; pointer-events: none;
    }
    .search-wrap input {
      width: 100%; padding: 11px 14px 11px 38px;
      background: rgba(7, 9, 14, .82);
      border: 1.5px solid var(--line-2);
      border-radius: 12px;
      color: var(--text);
      font-size: 13px;
      outline: none;
      transition: border-color .16s, box-shadow .16s, background .16s;
    }
    .search-wrap input::placeholder { color: #6c7688; }
    .search-wrap input:focus {
      border-color: var(--neon);
      background: rgba(7, 9, 14, .96);
      box-shadow: 0 0 0 4px var(--accent-soft), 0 0 24px -8px var(--neon);
    }
    .sort-wrap { display: inline-flex; align-items: center; gap: 8px; }
    .sort-wrap label { font-size: 10.5px; font-weight: 750; letter-spacing: .8px; text-transform: uppercase; color: #9aa5b7; }
    .sort-wrap select {
      padding: 10px 12px;
      background: rgba(7, 9, 14, .82);
      border: 1.5px solid var(--line-2);
      border-radius: 11px;
      color: var(--text);
      font-size: 12px;
      outline: none;
      cursor: pointer;
    }
    .sort-wrap select:focus { border-color: var(--neon); box-shadow: 0 0 0 4px var(--accent-soft); }
    .filter-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    button.filter-chip {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 7px 11px; border-radius: 999px;
      border: 1px solid var(--line-2);
      background: rgba(255, 255, 255, .045);
      color: #b9c3d3;
      font-size: 11.5px; font-weight: 700;
      transition: background .16s, border-color .16s, color .16s, box-shadow .16s;
    }
    button.filter-chip:hover {
      color: #fff;
      border-color: color-mix(in srgb, var(--neon) 42%, var(--line-2));
      background: color-mix(in srgb, var(--neon) 10%, rgba(255, 255, 255, .05));
    }
    button.filter-chip.active {
      color: #fff;
      border-color: color-mix(in srgb, var(--neon) 58%, transparent);
      background: linear-gradient(90deg, var(--accent-soft), var(--accent-2-soft));
      box-shadow: 0 0 18px -10px var(--neon), inset 0 0 16px -12px var(--neon);
    }
    button.filter-chip .count {
      padding: 1px 6px; border-radius: 999px;
      background: rgba(0, 0, 0, .34);
      font-size: 10px; color: #dbe2ee;
    }
    .toolbar-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .store-count { font-size: 11.5px; color: #aab4c4; }
    .store-count b { color: #fff; }
    .store-grid {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
      margin-top: 16px;
    }
    .store-card {
      position: relative;
      display: flex; flex-direction: column;
      overflow: hidden;
      border-radius: 18px;
      border: 1px solid color-mix(in srgb, var(--line) 82%, var(--neon-2));
      background: linear-gradient(165deg, rgba(18, 22, 31, .86), rgba(8, 10, 15, .78));
      box-shadow: 0 16px 32px -26px rgba(0, 0, 0, .95), inset 0 1px 0 rgba(255, 255, 255, .05);
      transition: transform .2s cubic-bezier(.2, .7, .2, 1), border-color .2s ease, box-shadow .2s ease;
    }
    .store-card:hover {
      transform: translateY(-3px);
      border-color: color-mix(in srgb, var(--neon) 58%, var(--line));
      box-shadow:
        0 0 24px -10px var(--neon),
        0 0 42px -22px var(--neon-2),
        0 22px 36px -24px rgba(0, 0, 0, .95);
    }
    .store-card.is-active {
      border-color: var(--neon);
      box-shadow:
        0 0 0 2px var(--accent-soft),
        0 0 26px -4px var(--neon),
        0 0 48px -16px var(--neon-2),
        0 20px 36px -22px rgba(0, 0, 0, .95);
    }
    .store-card.is-active .theme-check { opacity: 1; transform: none; }
    .store-card[hidden] { display: none; }
    .store-thumb {
      overflow: hidden;
      text-decoration: none;
      border-bottom: 1px solid rgba(255, 255, 255, .05);
    }
    .store-thumb .theme-thumb { transition: transform .38s cubic-bezier(.2, .7, .2, 1); }
    .store-card:hover .store-thumb .theme-thumb { transform: scale(1.045); }
    .store-thumb .theme-thumb::after {
      content: '';
      position: absolute; inset: 0;
      background: linear-gradient(180deg, transparent 42%, rgba(4, 6, 9, .7) 100%);
    }
    .store-badge {
      position: absolute; left: 10px; top: 10px; z-index: 2;
      padding: 4px 9px; border-radius: 999px;
      background: rgba(5, 7, 11, .72);
      border: 1px solid color-mix(in srgb, var(--neon) 46%, transparent);
      color: var(--accent-text);
      font-size: 9.5px; font-weight: 800; letter-spacing: .7px; text-transform: uppercase;
      backdrop-filter: blur(8px);
    }
    .store-body { display: flex; flex-direction: column; gap: 7px; padding: 13px 14px 14px; flex: 1; }
    .store-title-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .store-title-row h3 { font-size: 13.5px; font-weight: 800; letter-spacing: -.15px; color: #f6f8fc; }
    .store-author { font-size: 11px; color: #a7b1c1; }
    .store-author b { color: #eef2f8; font-weight: 650; }
    .store-tags { font-size: 10.5px; color: #7f8a9c; line-height: 1.45; }
    .store-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto; padding-top: 7px; }
    .store-actions .btn { flex: 1 1 auto; }
    .store-actions .more-btn { flex: 0 1 auto; }
    .store-empty {
      margin-top: 16px; padding: 28px 20px; text-align: center;
      border: 1px dashed color-mix(in srgb, var(--neon-2) 34%, var(--line));
      border-radius: 18px;
      color: #aab4c4; font-size: 12.5px; line-height: 1.7;
      background: rgba(8, 10, 15, .5);
    }
    .store-empty[hidden] { display: none; }
    .store-footer { margin-top: 22px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: center; }
    .store-note { font-size: 11px; color: #8893a5; line-height: 1.6; max-width: 62ch; }
    @media (max-width: 620px) {
      .shell { padding: 18px 14px 40px; }
      h1 { font-size: 27px; }
      .store-grid { grid-template-columns: 1fr; }
    }
`;

function themeCard(theme, index, currentTheme) {
  const info = THEME_INFO[theme.id] || {};
  const active = theme.id === currentTheme;
  const categoryLabel = getCategoryLabel(theme.category);
  const tags = Array.isArray(info.tags) ? info.tags.slice(0, 3) : [];
  const search = [
    theme.label,
    info.author || '',
    categoryLabel,
    info.originalName || '',
    ...(info.tags || []),
  ]
    .join(' ')
    .toLowerCase();
  const downloads = parseInt(String(info.downloads || '').replace(/\D/g, ''), 10) || 0;
  const swatches = (theme.swatch || [])
    .map((color) => `<i style="background:${escapeHtml(color)};color:${escapeHtml(color)}"></i>`)
    .join('');

  return `<article class="store-card${active ? ' is-active' : ''}" data-id="${escapeHtml(theme.id)}" data-category="${escapeHtml(theme.category)}" data-name="${escapeHtml(theme.label.toLowerCase())}" data-search="${escapeHtml(search)}" data-order="${index}" data-downloads="${downloads}">
        <a class="store-thumb" href="/themes/${escapeHtml(theme.id)}" aria-label="Saiba mais sobre o tema ${escapeHtml(theme.label)}">
          <span class="theme-thumb" data-preview="${escapeHtml(theme.id)}">
            <span class="store-badge">${escapeHtml(categoryLabel)}</span>
            <span class="theme-check"><svg aria-hidden="true"><use href="#i-check"></use></svg></span>
          </span>
        </a>
        <div class="store-body">
          <div class="store-title-row">
            <h3>${escapeHtml(theme.label)}</h3>
            <span class="swatches" aria-hidden="true">${swatches}</span>
          </div>
          <p class="store-author">por <b>${escapeHtml(info.author || 'Autor não informado')}</b></p>
          ${tags.length ? `<p class="store-tags">${escapeHtml(tags.join(' · '))}</p>` : ''}
          <div class="store-actions">
            <button type="button" class="btn small use-btn" data-use="${escapeHtml(theme.id)}" data-label="${escapeHtml(theme.label)}"${active ? ' disabled' : ''}>${active ? 'Em uso' : 'Usar tema'}</button>
            <a class="btn ghost small more-btn" href="/themes/${escapeHtml(theme.id)}">Saiba mais <svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-right"></use></svg></a>
          </div>
        </div>
      </article>`;
}

const STORE_CLIENT = `
    const grid = document.getElementById('store-grid');
    const searchInput = document.getElementById('store-search');
    const sortSelect = document.getElementById('store-sort');
    const countBox = document.getElementById('store-count');
    const emptyBox = document.getElementById('store-empty');
    const flashBox = document.getElementById('store-flash');
    const currentLabel = document.getElementById('current-theme-label');
    let activeCategory = 'all';
    let currentTheme = 'midnight';

    function normalize(value) {
      return String(value || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
    }

    function cards() {
      return Array.prototype.slice.call(grid.querySelectorAll('.store-card'));
    }

    function compareCards(mode) {
      if (mode === 'name') {
        return function (a, b) {
          return a.getAttribute('data-name').localeCompare(b.getAttribute('data-name'), 'pt-BR');
        };
      }
      if (mode === 'category') {
        return function (a, b) {
          const cat = a.getAttribute('data-category').localeCompare(b.getAttribute('data-category'));
          if (cat !== 0) return cat;
          return a.getAttribute('data-name').localeCompare(b.getAttribute('data-name'), 'pt-BR');
        };
      }
      if (mode === 'downloads') {
        return function (a, b) {
          return Number(b.getAttribute('data-downloads')) - Number(a.getAttribute('data-downloads'));
        };
      }
      return function (a, b) {
        return Number(a.getAttribute('data-order')) - Number(b.getAttribute('data-order'));
      };
    }

    function applyFilters() {
      if (!grid) return;
      const query = normalize(searchInput ? searchInput.value.trim() : '');
      const mode = sortSelect ? sortSelect.value : 'shop';
      const list = cards();
      list.sort(compareCards(mode));
      let visible = 0;
      list.forEach(function (card) {
        const matchesCategory = activeCategory === 'all' || card.getAttribute('data-category') === activeCategory;
        const matchesQuery = !query || normalize(card.getAttribute('data-search')).indexOf(query) !== -1;
        const show = matchesCategory && matchesQuery;
        card.hidden = !show;
        if (show) visible += 1;
        grid.appendChild(card);
      });
      if (countBox) {
        const total = list.length;
        if (visible === total) countBox.innerHTML = 'Mostrando <b>' + total + '</b> temas';
        else countBox.innerHTML = 'Mostrando <b>' + visible + '</b> de <b>' + total + '</b> temas';
      }
      if (emptyBox) emptyBox.hidden = visible !== 0;
    }

    function updateActiveCards() {
      if (!grid) return;
      cards().forEach(function (card) {
        const isActive = card.getAttribute('data-id') === currentTheme;
        card.classList.toggle('is-active', isActive);
        const btn = card.querySelector('button[data-use]');
        if (btn) {
          btn.disabled = isActive;
          btn.textContent = isActive ? 'Em uso' : 'Usar tema';
        }
      });
      if (currentLabel) {
        const activeCard = grid.querySelector('.store-card.is-active .store-title-row h3');
        currentLabel.textContent = activeCard ? activeCard.textContent : currentTheme;
      }
    }

    document.querySelectorAll('button.filter-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        activeCategory = chip.getAttribute('data-cat') || 'all';
        document.querySelectorAll('button.filter-chip').forEach(function (other) {
          const on = other === chip;
          other.classList.toggle('active', on);
          other.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        applyFilters();
      });
    });

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (sortSelect) sortSelect.addEventListener('change', applyFilters);

    const clearBtn = document.getElementById('clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (searchInput) searchInput.value = '';
        if (sortSelect) sortSelect.value = 'shop';
        activeCategory = 'all';
        document.querySelectorAll('button.filter-chip').forEach(function (chip) {
          const on = chip.getAttribute('data-cat') === 'all';
          chip.classList.toggle('active', on);
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        applyFilters();
      });
    }

    if (grid) {
      grid.addEventListener('click', async function (ev) {
        const btn = ev.target.closest('button[data-use]');
        if (!btn || btn.disabled) return;
        const id = btn.getAttribute('data-use');
        const label = btn.getAttribute('data-label') || id;
        setFlash(flashBox, 'Aplicando tema...');
        const res = await saveThemePreference(id);
        if (!res.ok) {
          setFlash(flashBox, res.error, true);
          return;
        }
        currentTheme = res.preferences.theme;
        updateActiveCards();
        setFlash(flashBox, 'Tema ' + label + ' aplicado e salvo nos Ajustes.');
      });
    }

    loadSavedAppearance().then(function (prefs) {
      currentTheme = prefs.theme || currentTheme;
      updateActiveCards();
    });
    applyFilters();
`;

export function buildStoreHtml(currentTheme = DEFAULT_THEME) {
  const safeCurrent = sanitizeTheme(currentTheme);
  const categoryCounts = {};
  for (const theme of THEMES) {
    categoryCounts[theme.category] = (categoryCounts[theme.category] || 0) + 1;
  }
  const chips = [
    `<button type="button" class="filter-chip active" data-cat="all" aria-pressed="true">Todos os temas <span class="count">${THEMES.length}</span></button>`,
    ...THEME_CATEGORIES.map((cat) => {
      const count = categoryCounts[cat.id] || 0;
      return `<button type="button" class="filter-chip" data-cat="${escapeHtml(cat.id)}" aria-pressed="false" title="${escapeHtml(cat.blurb)}">${escapeHtml(cat.label)} <span class="count">${count}</span></button>`;
    }),
  ].join('\n          ');

  const cards = THEMES.map((theme, index) => themeCard(theme, index, safeCurrent)).join('\n      ');
  const current = THEMES.find((t) => t.id === safeCurrent) || THEMES[0];

  return `<!DOCTYPE html>
<html lang="pt-BR" data-theme="${escapeHtml(safeCurrent)}" data-bg="on" data-custom-accent="0" data-custom-bg="0">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Loja de temas — Lyrics Status</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="256x256" href="/icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <style>
${BASE_PAGE_CSS}
    ${THEME_CSS}
${STORE_CSS}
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
          <span>Loja de temas · Ajustes</span>
        </span>
      </a>
      <nav class="topnav" aria-label="Navegação da loja">
        <a class="toplink" href="/"><svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg> Ajustes</a>
        <a class="toplink active" href="/themes" aria-current="page"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> Loja de temas</a>
        <span class="toplink" title="Tema atualmente salvo no app"><svg class="ico-svg" aria-hidden="true"><use href="#i-palette"></use></svg> <span id="current-theme-label">${escapeHtml(current.label)}</span></span>
      </nav>
    </header>

    <header class="store-head">
      <div class="eyebrow">Loja de temas</div>
      <h1>Escolha o <span class="grad">visual do seu app</span></h1>
      <p class="lead">Todos os temas em um só lugar: <strong>animes, jogos, visuais escuros e o tema original</strong>. Use a busca e as categorias para filtrar, aplique o tema com um clique e abra <strong>Saiba mais</strong> para ler a história e os créditos de cada arte.</p>
      <div class="head-stats">
        <span class="stat-pill"><svg class="ico-svg" aria-hidden="true"><use href="#i-palette"></use></svg> <b>${THEMES.length}</b> temas disponíveis</span>
        <span class="stat-pill"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> <b>${THEME_CATEGORIES.length}</b> categorias</span>
        <span class="stat-pill"><svg class="ico-svg" aria-hidden="true"><use href="#i-info"></use></svg> Fundos reais salvos <b>offline</b></span>
      </div>
    </header>

    <section class="panel" aria-label="Busca e filtros">
      <div class="store-toolbar">
        <div class="toolbar-row">
          <div class="search-wrap">
            <svg class="ico-svg" aria-hidden="true"><use href="#i-search"></use></svg>
            <label class="sr-only" for="store-search">Buscar tema, autor ou tag</label>
            <input type="search" id="store-search" placeholder="Buscar por tema, personagem, jogo ou autor..." autocomplete="off">
          </div>
          <div class="sort-wrap">
            <label for="store-sort">Ordenar</label>
            <select id="store-sort">
              <option value="shop">Ordem da loja</option>
              <option value="name">Nome (A-Z)</option>
              <option value="category">Categoria</option>
              <option value="downloads">Mais baixados</option>
            </select>
          </div>
        </div>
        <div class="filter-row" aria-label="Filtrar por categoria">
          ${chips}
        </div>
        <div class="toolbar-foot">
          <div class="store-count" id="store-count">Mostrando <b>${THEMES.length}</b> temas</div>
          <button type="button" class="btn ghost small" id="clear-filters"><svg class="ico-svg" aria-hidden="true"><use href="#i-sliders"></use></svg> Limpar filtros</button>
        </div>
        <div class="flash" id="store-flash" role="status" aria-live="polite"></div>
      </div>
    </section>

    <section aria-label="Temas">
      <div class="store-grid" id="store-grid">
      ${cards}
      </div>
      <div class="store-empty" id="store-empty" hidden>
        Nenhum tema encontrado com esses filtros. Tente outro nome, personagem ou categoria — ou limpe os filtros para ver a loja inteira.
      </div>
    </section>

    <footer class="store-footer">
      <p class="store-note">Os temas de terceiros foram publicados originalmente no VSThemes.org e pertencem aos seus respectivos autores. As páginas de cada tema trazem a ficha original, os links de crédito e o aviso de direitos.</p>
      <a class="btn ghost small" href="/"><svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-left"></use></svg> Voltar aos Ajustes</a>
    </footer>
  </div>

  <script>
${PAGE_CLIENT}
    appearance.forcedTheme = null;
    applyAppearance({});
${STORE_CLIENT}
    currentTheme = ${jsonForScript(safeCurrent)};
    updateActiveCards();
  </script>
</body>
</html>`;
}
