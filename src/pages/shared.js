// Shared building blocks for the standalone theme pages (store + details).
// These are full HTML documents served by the local app, so they keep working
// offline inside the packaged exe and inherit the selected theme + prefs.

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export const PAGE_ICONS = `
  <svg xmlns="http://www.w3.org/2000/svg" class="svg-sprite" aria-hidden="true" focusable="false">
    <symbol id="i-note" viewBox="0 0 24 24"><path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></symbol>
    <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>
    <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></symbol>
    <symbol id="i-arrow-left" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
    <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
    <symbol id="i-store" viewBox="0 0 24 24"><path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-5 1 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-1Z"/><path d="M9 20v-6h6v6"/></symbol>
    <symbol id="i-palette" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18h1.4a2.1 2.1 0 0 0 0-4.2H12a2 2 0 0 1 0-4h3.5A5.5 5.5 0 0 0 21 7.3C21 4.9 17 3 12 3Z"/><circle cx="7.5" cy="10.2" r="1" fill="currentColor" stroke="none"/><circle cx="10.4" cy="6.9" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.4" r="1" fill="currentColor" stroke="none"/></symbol>
    <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></symbol>
    <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></symbol>
    <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></symbol>
    <symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 7a4 4 0 0 1 7 3.5C19 15.6 12 20 12 20Z"/></symbol>
    <symbol id="i-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></symbol>
    <symbol id="i-tag" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.4"/></symbol>
    <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></symbol>
    <symbol id="i-external" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5"/></symbol>
    <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.4 7.8 8 9 4.6-1.2 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></symbol>
    <symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/></symbol>
  </svg>`;

export const BASE_PAGE_CSS = `
    :root {
      --bg: #080b11;
      --glow-a: rgba(30, 215, 96, .18);
      --glow-b: rgba(88, 101, 242, .22);
      --accent: #1ed760;
      --accent-ink: #04150a;
      --accent-text: #9cf0bc;
      --accent-soft: rgba(30, 215, 96, .16);
      --accent-line: rgba(30, 215, 96, .36);
      --accent-2: #5865f2;
      --accent-2-deep: #4b57e8;
      --accent-2-text: #b7bdff;
      --accent-2-soft: rgba(88, 101, 242, .18);
      --accent-2-line: rgba(88, 101, 242, .38);
      --neon: var(--accent);
      --neon-2: var(--accent-2);
      --hero-a: #171c25;
      --hero-b: #10131a;
      --hero-c: #131a20;
      --line: #262c36;
      --line-2: #2a313c;
      --line-soft: #1e242d;
      --text: #e9edf4;
      --muted: #8d97a8;
      --dim: #6a7383;
      --bg-image: none;
      --bg-blur: 4px;
      --bg-dim: .55;
      --panel-opacity: .78;
    }

    html[data-custom-accent="1"] {
      --accent: var(--custom-accent);
      --accent-ink: #07110d;
      --accent-text: color-mix(in srgb, var(--custom-accent) 70%, white);
      --accent-soft: color-mix(in srgb, var(--custom-accent) 15%, transparent);
      --accent-line: color-mix(in srgb, var(--custom-accent) 34%, transparent);
      --accent-2: color-mix(in srgb, var(--custom-accent) 72%, #7c5cff);
      --accent-2-deep: color-mix(in srgb, var(--custom-accent) 52%, #2a1a7a);
      --accent-2-text: color-mix(in srgb, var(--custom-accent) 55%, white);
      --accent-2-soft: color-mix(in srgb, var(--custom-accent) 15%, transparent);
      --accent-2-line: color-mix(in srgb, var(--custom-accent) 34%, transparent);
      --glow-a: color-mix(in srgb, var(--custom-accent) 16%, transparent);
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { color-scheme: dark; }
    .svg-sprite { position: absolute; width: 0; height: 0; overflow: hidden; }
    .ico-svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: 0 0 auto; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
    }
    body::before {
      content: '';
      position: fixed;
      inset: -60px;
      z-index: 0;
      pointer-events: none;
      background-image: var(--custom-bg, var(--bg-image));
      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;
      filter: blur(var(--bg-blur, 4px)) saturate(1.18) contrast(1.04);
      transform: scale(1.04);
      transition: opacity .35s ease, filter .25s ease;
    }
    html[data-bg="off"] body::before { opacity: 0; }
    body::after {
      content: '';
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      background:
        linear-gradient(180deg, rgba(0, 0, 0, calc(var(--bg-dim) * .55)) 0%, rgba(0, 0, 0, calc(var(--bg-dim) * .86)) 100%),
        radial-gradient(1000px 560px at 5% -12%, color-mix(in srgb, var(--neon) 30%, transparent), transparent 62%),
        radial-gradient(920px 560px at 98% 2%, color-mix(in srgb, var(--neon-2) 34%, transparent), transparent 60%),
        radial-gradient(900px 540px at 52% 118%, color-mix(in srgb, var(--neon) 18%, transparent), transparent 64%);
      transition: background .3s ease;
    }
    html[data-bg="off"] body::after,
    html[data-theme="midnight"]:not([data-custom-bg="1"]) body::after {
      background:
        radial-gradient(1040px 580px at 8% -12%, color-mix(in srgb, var(--neon) 26%, transparent), transparent 64%),
        radial-gradient(960px 560px at 94% 4%, color-mix(in srgb, var(--neon-2) 32%, transparent), transparent 62%),
        radial-gradient(1000px 620px at 50% 114%, color-mix(in srgb, var(--neon) 16%, transparent), transparent 66%),
        linear-gradient(135deg, rgba(255, 255, 255, .025), transparent 42%);
    }
    ::selection { background: var(--accent-soft); }
    ::-webkit-scrollbar { width: 10px; height: 10px; }
    ::-webkit-scrollbar-thumb { background: var(--line-2); border-radius: 99px; border: 2px solid transparent; background-clip: content-box; }
    ::-webkit-scrollbar-track { background: transparent; }
    a { color: inherit; }
    button, input, select { font: inherit; }
    button { cursor: pointer; }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .shell { position: relative; z-index: 1; width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 20px 50px; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 22px; }
    .brand { display: inline-flex; align-items: center; gap: 11px; text-decoration: none; }
    .brand-art {
      width: 40px; height: 40px; display: grid; place-items: center; border-radius: 13px;
      color: var(--accent-ink);
      background: linear-gradient(140deg, var(--accent), var(--accent-2) 130%);
      box-shadow: 0 0 20px -4px var(--neon), 0 0 34px -10px var(--neon-2), inset 0 1px 0 rgba(255, 255, 255, .45);
    }
    .brand-art .ico-svg { width: 20px; height: 20px; stroke-width: 2; }
    .brand-text b { display: block; font-size: 13.5px; font-weight: 800; letter-spacing: -.2px; line-height: 1.2; }
    .brand-text span { display: block; margin-top: 3px; font-size: 10.5px; color: color-mix(in srgb, var(--accent-text) 62%, var(--muted)); }
    .topnav { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .toplink {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 9px 13px; border-radius: 11px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 24%, var(--line));
      background: rgba(10, 12, 18, .55);
      color: #cfd6e2; text-decoration: none;
      font-size: 12px; font-weight: 700;
      transition: border-color .16s, box-shadow .16s, background .16s, color .16s;
    }
    .toplink:hover, .toplink.active {
      color: #fff;
      border-color: color-mix(in srgb, var(--neon) 52%, var(--line));
      background: linear-gradient(90deg, var(--accent-soft), var(--accent-2-soft));
      box-shadow: 0 0 20px -10px var(--neon);
    }
    .toplink .ico-svg { width: 15px; height: 15px; }
    .panel {
      position: relative;
      padding: 21px 22px;
      border-radius: 22px;
      border: 1px solid color-mix(in srgb, var(--neon) 38%, var(--line));
      background:
        radial-gradient(480px 200px at 0% 0%, color-mix(in srgb, var(--neon) 12%, transparent), transparent 72%),
        radial-gradient(500px 230px at 100% 100%, color-mix(in srgb, var(--neon-2) 11%, transparent), transparent 72%),
        linear-gradient(150deg, rgba(255, 255, 255, .035), transparent 38%),
        rgba(13, 16, 23, var(--panel-opacity, .78));
      backdrop-filter: blur(24px) saturate(150%);
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--neon-2) 16%, transparent),
        0 0 28px -10px color-mix(in srgb, var(--neon) 68%, transparent),
        0 0 56px -24px color-mix(in srgb, var(--neon-2) 78%, transparent),
        0 26px 64px -36px rgba(0, 0, 0, .95),
        inset 0 1px 0 rgba(255, 255, 255, .08);
    }
    .panel::before {
      content: '';
      position: absolute; top: 0; left: 24px; width: min(48%, 300px); height: 2px;
      border-radius: 0 0 999px 999px;
      background: linear-gradient(90deg, var(--neon), var(--neon-2), transparent);
      box-shadow: 0 0 14px var(--neon), 0 0 26px color-mix(in srgb, var(--neon-2) 72%, transparent);
      pointer-events: none;
    }
    .panel + .panel { margin-top: 16px; }
    .panel-title {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
      margin-bottom: 15px;
      font-size: 13px; font-weight: 750; letter-spacing: .05px; color: #f4f6fb;
    }
    .panel-title::before {
      content: '';
      width: 4px; height: 15px; flex: 0 0 auto;
      border-radius: 99px;
      background: linear-gradient(180deg, var(--neon), var(--neon-2));
      box-shadow: 0 0 10px var(--neon);
    }
    .eyebrow {
      display: inline-flex; align-items: center; gap: 6px;
      margin-bottom: 10px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--neon) 40%, transparent);
      background: color-mix(in srgb, var(--neon) 12%, rgba(8, 10, 15, .6));
      font-size: 10px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase;
      color: var(--accent-text);
      box-shadow: 0 0 18px -8px var(--neon), inset 0 0 14px -10px var(--neon);
    }
    .grad {
      background: linear-gradient(92deg, var(--accent), var(--accent-2) 78%, #fff 140%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      filter: drop-shadow(0 0 14px color-mix(in srgb, var(--neon) 48%, transparent));
    }
    h1 { font-size: 34px; font-weight: 800; letter-spacing: -1.1px; line-height: 1.08; text-shadow: 0 2px 14px rgba(0, 0, 0, .85); }
    .lead { margin-top: 10px; font-size: 13px; line-height: 1.68; color: #d2d8e3; max-width: 70ch; text-shadow: 0 1px 8px rgba(0, 0, 0, .95); }
    .lead strong { color: #fff; font-weight: 650; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      padding: 10px 15px;
      border-radius: 11px;
      border: 1px solid color-mix(in srgb, var(--neon) 55%, rgba(255, 255, 255, .35));
      background: linear-gradient(135deg, var(--accent), var(--accent-2) 95%);
      color: var(--accent-ink);
      font-size: 12.5px; font-weight: 800; letter-spacing: .1px;
      text-decoration: none;
      cursor: pointer;
      box-shadow:
        0 0 24px -6px var(--neon),
        0 0 42px -18px var(--neon-2),
        0 14px 30px -18px var(--neon),
        inset 0 1px 0 rgba(255, 255, 255, .35);
      transition: transform .14s, box-shadow .18s, filter .18s, border-color .18s, background .18s;
    }
    .btn:hover {
      filter: brightness(1.07);
      transform: translateY(-1px);
      box-shadow:
        0 0 30px -6px var(--neon),
        0 0 50px -20px var(--neon-2),
        0 18px 34px -18px var(--neon);
    }
    .btn:active { transform: translateY(0); }
    .btn.ghost {
      background: rgba(10, 12, 18, .58);
      border-color: color-mix(in srgb, var(--neon-2) 30%, var(--line-2));
      color: #dbe1ea;
      box-shadow: none;
    }
    .btn.ghost:hover {
      background: color-mix(in srgb, var(--neon) 11%, rgba(255, 255, 255, .07));
      border-color: color-mix(in srgb, var(--neon) 42%, var(--line-2));
      box-shadow: 0 0 20px -12px var(--neon);
      filter: none;
    }
    .btn.small { padding: 8px 12px; font-size: 11.5px; border-radius: 9px; }
    .btn[disabled] { filter: none; transform: none; box-shadow: none; }
    .btn .ico-svg { width: 14px; height: 14px; stroke-width: 2; }
    .flash { min-height: 18px; margin-top: 10px; font-size: 11.5px; line-height: 1.5; }
    .flash.ok { color: var(--accent-text); }
    .flash.err { color: #ff9aa0; }
    .theme-thumb {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;
      background-color: #0c1017;
    }
    .theme-check {
      position: absolute; top: 9px; right: 9px; z-index: 2;
      width: 24px; height: 24px;
      display: grid; place-items: center;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      color: var(--accent-ink);
      opacity: 0; transform: scale(.65);
      transition: opacity .18s, transform .18s;
      box-shadow: 0 0 14px var(--neon), 0 6px 14px -4px rgba(0, 0, 0, .75);
    }
    .theme-check svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .chip {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 4px 9px; border-radius: 999px;
      font-size: 10.5px; font-weight: 650; color: #c3ccdb;
      background: rgba(255, 255, 255, .055);
      border: 1px solid var(--line-2);
    }
    .swatches { display: inline-flex; gap: 4px; }
    .swatches i {
      width: 12px; height: 12px; border-radius: 50%;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, .25), 0 0 10px -2px currentColor;
    }
    .sr-only {
      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
    }
`;

// Small client runtime shared by the store and detail pages. It reads the
// saved preferences so the page follows the same background, blur, dim,
// panel opacity and accent as the Settings screen.
export const PAGE_CLIENT = `
    const PREF_DEFAULTS = {
      theme: 'midnight',
      background: true,
      bgBlur: 4,
      bgDim: 55,
      panelOpacity: 78,
      accent: '',
      customBg: '',
    };
    const appearance = { prefs: Object.assign({}, PREF_DEFAULTS), forcedTheme: null };

    function esc(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function api(path, body) {
      return fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }).then(function (res) {
        return res.json().catch(function () {
          return { ok: false, error: 'Resposta inválida do app.' };
        });
      }).catch(function () {
        return { ok: false, error: 'Não foi possível falar com o app local.' };
      });
    }

    function applyAppearance(patch) {
      const next = Object.assign({}, appearance.prefs, patch || {});
      appearance.prefs = next;
      const root = document.documentElement;
      const theme = appearance.forcedTheme || next.theme;
      root.setAttribute('data-theme', theme);
      root.setAttribute('data-bg', next.background ? 'on' : 'off');
      const sameTheme = theme === next.theme;
      const hasAccent = sameTheme && !!next.accent;
      const hasBg = sameTheme && !!next.customBg;
      root.setAttribute('data-custom-accent', hasAccent ? '1' : '0');
      root.setAttribute('data-custom-bg', hasBg ? '1' : '0');
      root.style.setProperty('--bg-blur', next.bgBlur + 'px');
      root.style.setProperty('--bg-dim', String(next.bgDim / 100));
      root.style.setProperty('--panel-opacity', String(next.panelOpacity / 100));
      if (hasAccent) root.style.setProperty('--custom-accent', next.accent);
      else root.style.removeProperty('--custom-accent');
      if (hasBg) root.style.setProperty('--custom-bg', 'url("' + next.customBg + '")');
      else root.style.removeProperty('--custom-bg');
      return next;
    }

    async function loadSavedAppearance() {
      const data = await api('/api/theme');
      if (data && data.ok && data.preferences) {
        applyAppearance(data.preferences);
        return data.preferences;
      }
      return appearance.prefs;
    }

    async function saveThemePreference(id) {
      applyAppearance({ theme: id });
      const data = await api('/api/prefs', { theme: id });
      if (data && data.ok && data.preferences) {
        applyAppearance(data.preferences);
        return { ok: true, preferences: data.preferences };
      }
      return { ok: false, error: (data && data.error) || 'Não foi possível salvar o tema.' };
    }

    function setFlash(el, message, isError) {
      if (!el) return;
      el.textContent = message || '';
      el.className = 'flash' + (message ? (isError ? ' err' : ' ok') : '');
    }
`;
