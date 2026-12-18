import express from 'express';
import { spawn } from 'child_process';
import { join } from 'node:path';
import { getToken, hasToken, saveToken, getConfig, updateConfig, getConfigDir } from './config.js';
import {
  getSources,
  getEnabledSources,
  availablePresets,
  addSource,
  removeSource,
  setSourceEnabled,
  setSourceMusicOnly,
  isSourceEnabled,
  isBrowserApp,
  looksLikeNonMusicSession,
  detectDefaultBrowserSource,
} from './sources.js';
import { openSettingsAppWindow } from './browser-app.js';
import { getDetectedSessions } from './media.js';
import { THEME_BACKGROUNDS } from './theme-assets.js';
import {
  THEMES,
  DEFAULT_THEME,
  sanitizeTheme,
  THEME_CSS,
  getCategoryLabel,
} from './themes.js';
import { buildStoreHtml } from './pages/store.js';
import { buildThemeDetailHtml, buildThemeNotFoundHtml } from './pages/theme.js';
import { getLogs, clearLogs, subscribeLogs } from './logs.js';
import { ICON_ICO_BASE64, ICON_PNG_BASE64 } from './icon-assets.js';

const ICON_ICO_BUFFER = Buffer.from(ICON_ICO_BASE64, 'base64');
const ICON_PNG_BUFFER = Buffer.from(ICON_PNG_BASE64, 'base64');

export { THEMES, DEFAULT_THEME, sanitizeTheme };

// ── Themes & appearance preferences ───────────────────────────────────────────
// Theme catalog + palettes live in themes.js; background images are embedded in
// theme-assets.js and served at /theme-bg/<id>.webp so the HTML stays light.
// Advanced options (blur, dim, glass opacity, accent, custom image) are stored
// locally in config.json under `preferences`.

const DEFAULT_PREFERENCES = {
  theme: DEFAULT_THEME,
  background: true,
  bgBlur: 4,
  bgDim: 55,
  panelOpacity: 78,
  accent: '',
  customBg: '',
  startInBackground: false,
};

const HEX_RE = /^#[0-9a-f]{6}$/i;
const DATA_IMG_RE = /^data:image\/(?:webp|png|jpeg|jpg|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_CUSTOM_BG = 1_800_000;

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)));
}

export function sanitizePreferences(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    theme: sanitizeTheme(src.theme),
    background: typeof src.background === 'boolean' ? src.background : DEFAULT_PREFERENCES.background,
    bgBlur: clampInt(src.bgBlur, 0, 24, DEFAULT_PREFERENCES.bgBlur),
    bgDim: clampInt(src.bgDim, 0, 80, DEFAULT_PREFERENCES.bgDim),
    panelOpacity: clampInt(src.panelOpacity, 35, 96, DEFAULT_PREFERENCES.panelOpacity),
    accent: typeof src.accent === 'string' && HEX_RE.test(src.accent) ? src.accent.toLowerCase() : '',
    customBg:
      typeof src.customBg === 'string' &&
      src.customBg.length <= MAX_CUSTOM_BG &&
      DATA_IMG_RE.test(src.customBg)
        ? src.customBg
        : '',
    startInBackground:
      typeof src.startInBackground === 'boolean'
        ? src.startInBackground
        : DEFAULT_PREFERENCES.startInBackground,
  };
}

export function getPreferences() {
  return sanitizePreferences(getConfig().preferences);
}

function savePreferences(patch) {
  const current = getPreferences();
  const allowed = {};
  for (const key of Object.keys(DEFAULT_PREFERENCES)) {
    if (patch && Object.prototype.hasOwnProperty.call(patch, key)) allowed[key] = patch[key];
  }
  const next = sanitizePreferences({ ...current, ...allowed });
  updateConfig({ preferences: next });
  return next;
}

const THEME_CLIENT_META = JSON.stringify(
  THEMES.map((t) => ({
    id: t.id,
    label: t.label,
    category: t.category,
    categoryLabel: getCategoryLabel(t.category),
    swatch: t.swatch,
  }))
).replace(/</g, '\\u003c');

// Apenas os temas principais aparecem na galeria dos Ajustes; o catálogo
// completo (38) fica na loja de temas (/themes).
const FEATURED_THEME_IDS = [
  'midnight',
  'aurora',
  'gojo',
  'akame',
  'toji-fushiguro',
  'nerv',
  'sword-art',
  'miku',
];

// ── Suggestions store ─────────────────────────────────────────────────────────
// Local only. Nothing is uploaded anywhere: the box exists so the user can park
// "I want lyrics from <site> too" and promote it to a real source later.

const MAX_SUGGESTIONS = 50;

function getSuggestions() {
  const raw = getConfig().suggestions;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim())
    .slice(0, MAX_SUGGESTIONS)
    .map((s, i) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `s${i + 1}`,
      name: s.name.trim().slice(0, 80),
      note: typeof s.note === 'string' ? s.note.trim().slice(0, 280) : '',
      match: typeof s.match === 'string' ? s.match.trim().slice(0, 80) : '',
      createdAt: typeof s.createdAt === 'string' ? s.createdAt : '',
    }));
}

function saveSuggestions(list) {
  const clean = list.slice(0, MAX_SUGGESTIONS);
  updateConfig({ suggestions: clean });
  return clean;
}

function makeSuggestionId(taken) {
  let n = 1;
  while (taken.has(`s${n}`)) n++;
  return `s${n}`;
}

// ── Setup UI HTML ─────────────────────────────────────────────────────────────
// Rendering is index-based on purpose: no user-provided string is ever spliced
// into an inline event handler, so quotes/app ids can never break the markup.

const SETUP_HTML = /* html */ `<!DOCTYPE html>
<html lang="pt-BR" data-theme="midnight" data-bg="on" data-custom-accent="0" data-custom-bg="0">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Lyrics Status — Ajustes</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="256x256" href="/icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <style>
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
      --amber: #e5a13b;
      --red: #f2555a;
      --bg-image: none;
      --bg-blur: 4px;
      --bg-dim: .55;
      --panel-opacity: .78;
      --radius: 14px;
    }

    ${THEME_CSS}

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

    /* ── Base ─────────────────────────────────────────────────────── */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    .svg-sprite { position: absolute; width: 0; height: 0; overflow: hidden; }
    .ico-svg, .brand-svg, .summary-ico, .btn-svg, .eye svg, .theme-check svg, .done-check {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .done-art { margin: 0 auto 18px; width: 58px; height: 58px; border-radius: 18px; }
    .done-check { width: 27px; height: 27px; stroke-width: 2.4; }
    html { color-scheme: dark; }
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

    .app {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 1240px;
      margin: 0 auto;
      padding: 26px 22px 44px;
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      gap: 22px;
      align-items: start;
    }

    /* ── Sidebar ──────────────────────────────────────────────────── */
    .sidebar {
      position: sticky;
      top: 26px;
      display: flex;
      flex-direction: column;
      min-height: calc(100vh - 52px);
      padding: 22px 14px 16px;
      border-radius: 24px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 44%, var(--line));
      background:
        linear-gradient(155deg, color-mix(in srgb, var(--neon) 12%, rgba(13, 16, 23, var(--panel-opacity))), rgba(9, 11, 17, var(--panel-opacity)) 44%, color-mix(in srgb, var(--neon-2) 14%, rgba(11, 13, 21, var(--panel-opacity))));
      backdrop-filter: blur(24px) saturate(150%);
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--neon) 14%, transparent),
        0 0 34px -10px color-mix(in srgb, var(--neon) 60%, transparent),
        0 0 60px -26px color-mix(in srgb, var(--neon-2) 75%, transparent),
        0 30px 70px -38px rgba(0, 0, 0, .95),
        inset 0 1px 0 rgba(255, 255, 255, .08);
      overflow: hidden;
    }
    .sidebar::before {
      content: '';
      position: absolute; top: 0; left: 24px; right: 24px; height: 2px;
      border-radius: 0 0 999px 999px;
      background: linear-gradient(90deg, transparent, var(--neon), var(--neon-2), transparent);
      box-shadow: 0 0 16px var(--neon), 0 0 28px color-mix(in srgb, var(--neon-2) 70%, transparent);
      pointer-events: none;
    }
    .brand { display: flex; align-items: center; gap: 12px; padding: 2px 6px 20px; }
    .brand-art {
      flex: 0 0 auto;
      width: 44px; height: 44px;
      display: grid; place-items: center;
      border-radius: 14px;
      color: var(--accent-ink);
      background: linear-gradient(140deg, var(--accent), var(--accent-2) 130%);
      box-shadow:
        0 0 22px -4px var(--neon),
        0 0 38px -10px var(--neon-2),
        inset 0 1px 0 rgba(255, 255, 255, .45);
    }
    .brand-svg { width: 22px; height: 22px; }
    .brand-text b { display: block; font-size: 14px; font-weight: 800; letter-spacing: -.25px; line-height: 1.2; }
    .brand-text span { display: block; margin-top: 3px; font-size: 10.5px; color: color-mix(in srgb, var(--accent-text) 62%, var(--muted)); }
    .nav { display: flex; flex-direction: column; gap: 5px; margin-top: 2px; }
    .nav-item {
      position: relative;
      display: flex; align-items: center; gap: 11px;
      width: 100%;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid transparent;
      background: transparent;
      color: #a7b0c0;
      font: inherit;
      font-size: 12.5px; font-weight: 650;
      text-align: left;
      cursor: pointer;
      box-shadow: none;
      transition: background .16s, color .16s, border-color .16s, box-shadow .16s;
    }
    .nav-item:hover {
      background: color-mix(in srgb, var(--neon) 8%, rgba(255, 255, 255, .035));
      border-color: color-mix(in srgb, var(--neon) 24%, transparent);
      color: #f1f4fa;
      filter: none;
    }
    .nav-item.active {
      background: linear-gradient(90deg, var(--accent-soft), var(--accent-2-soft));
      border-color: color-mix(in srgb, var(--neon) 50%, transparent);
      color: #fff;
      box-shadow:
        0 0 22px -10px var(--neon-2),
        inset 3px 0 0 var(--neon),
        inset 0 0 22px -16px var(--neon);
    }
    .nav-item .ico-svg { width: 17px; height: 17px; flex: 0 0 auto; opacity: .9; }
    .nav-item.active .ico-svg { color: var(--neon); opacity: 1; filter: drop-shadow(0 0 6px var(--neon)); }
    .nav-badge {
      margin-left: auto;
      font-size: 10px; font-weight: 800;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, .08);
      border: 1px solid transparent;
      color: #cbd2de;
    }
    .nav-item.active .nav-badge {
      background: color-mix(in srgb, var(--neon) 18%, transparent);
      border-color: color-mix(in srgb, var(--neon) 38%, transparent);
      color: var(--accent-text);
      box-shadow: 0 0 12px -4px var(--neon);
    }
    .side-foot { margin-top: auto; padding-top: 18px; display: flex; flex-direction: column; gap: 10px; }
    .side-status {
      display: flex; align-items: center; gap: 9px;
      padding: 10px 11px;
      border-radius: 12px;
      background: linear-gradient(90deg, color-mix(in srgb, var(--neon) 10%, transparent), transparent);
      border: 1px solid color-mix(in srgb, var(--neon) 26%, var(--line));
      font-size: 11px; color: #bfc8d7;
      box-shadow: inset 0 0 18px -14px var(--neon);
    }
    .side-hint { font-size: 10.5px; line-height: 1.55; color: #7f8a9c; text-align: center; }
    .dot-live {
      flex: 0 0 auto;
      width: 6px; height: 6px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft), 0 0 10px var(--accent);
      animation: pulse 2.4s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% { box-shadow: 0 0 0 3px var(--accent-soft), 0 0 10px var(--accent); }
      50% { box-shadow: 0 0 0 6px var(--accent-soft), 0 0 16px var(--accent); opacity: .78; }
    }

    /* ── Content & panes ──────────────────────────────────────────── */
    .content { min-width: 0; }
    .pane { display: none; }
    .pane.active { display: block; animation: fade .24s ease; }
    @keyframes fade { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: none; } }
    .pane-head { padding: 6px 6px 22px; }
    .eyebrow {
      display: inline-flex; align-items: center;
      margin-bottom: 11px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--neon) 40%, transparent);
      background: color-mix(in srgb, var(--neon) 12%, rgba(8, 10, 15, .6));
      font-size: 10px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase;
      color: var(--accent-text);
      box-shadow: 0 0 18px -8px var(--neon), inset 0 0 14px -10px var(--neon);
      text-shadow: 0 0 12px color-mix(in srgb, var(--neon) 55%, transparent);
    }
    .pane-head h1 {
      font-size: 32px; font-weight: 800; letter-spacing: -1px; line-height: 1.08;
      text-shadow: 0 2px 14px rgba(0, 0, 0, .85);
    }
    .pane-head h1 .grad {
      background: linear-gradient(92deg, var(--accent), var(--accent-2) 78%, #fff 140%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      filter: drop-shadow(0 0 14px color-mix(in srgb, var(--neon) 48%, transparent));
    }
    .pane-head p {
      margin-top: 10px; font-size: 13px; line-height: 1.68; color: #d2d8e3; max-width: 70ch;
      text-shadow: 0 1px 8px rgba(0, 0, 0, .95);
    }
    .pane-head p strong { color: #fff; font-weight: 650; }
    .panel {
      position: relative;
      margin-top: 16px;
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
    .panel:first-of-type { margin-top: 0; }
    .panel-title {
      display: flex; align-items: center; gap: 10px;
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
    .panel-title .mini {
      font-size: 10px; font-weight: 750; letter-spacing: .35px;
      padding: 4px 9px;
      border-radius: 999px;
      color: var(--accent-text);
      background: var(--accent-soft);
      border: 1px solid var(--accent-line);
      box-shadow: 0 0 14px -6px var(--neon);
    }
    .panel-title a.title-link {
      margin-left: auto;
      display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 10px;
      border-radius: 9px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 30%, var(--line));
      background: rgba(10, 12, 18, .55);
      color: var(--accent-text);
      font-size: 11px; font-weight: 750; text-decoration: none; letter-spacing: 0;
      transition: background .16s, border-color .16s, color .16s, box-shadow .16s;
    }
    .panel-title a.title-link:hover {
      color: #fff;
      border-color: color-mix(in srgb, var(--neon) 52%, var(--line));
      background: linear-gradient(90deg, var(--accent-soft), var(--accent-2-soft));
      box-shadow: 0 0 18px -10px var(--neon);
    }
    .panel-title a.title-link .ico-svg { width: 13px; height: 13px; }
    .panel-sub { margin: 8px 0 14px; font-size: 12.5px; line-height: 1.65; color: #aab4c4; }
    .panel-sub strong { color: #eef1f6; font-weight: 600; }
    .label {
      display: block; margin-bottom: 8px;
      font-size: 10.5px; font-weight: 750; letter-spacing: .9px; text-transform: uppercase;
      color: #9aa5b7;
    }
    .subhead {
      margin: 20px 0 10px;
      font-size: 10.5px; font-weight: 750; letter-spacing: .9px; text-transform: uppercase;
      color: #9aa5b7;
      display: flex; align-items: center; gap: 10px;
    }
    .subhead::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--accent-line), var(--line-soft), transparent); }

    /* ── Forms ────────────────────────────────────────────────────── */
    input[type=password], input[type=text], textarea {
      width: 100%;
      padding: 12px 14px;
      background: rgba(7, 9, 14, .8);
      border: 1.5px solid var(--line-2);
      border-radius: 12px;
      color: var(--text);
      font: inherit;
      font-size: 13px;
      outline: none;
      transition: border-color .16s, box-shadow .16s, background .16s;
    }
    input[type=password]:hover, input[type=text]:hover, textarea:hover {
      border-color: color-mix(in srgb, var(--neon) 40%, var(--line-2));
    }
    input::placeholder, textarea::placeholder { color: #6c7688; }
    input:focus, textarea:focus {
      border-color: var(--neon);
      background: rgba(7, 9, 14, .95);
      box-shadow: 0 0 0 4px var(--accent-soft), 0 0 24px -8px var(--neon);
    }
    textarea { resize: vertical; min-height: 78px; line-height: 1.55; }
    .input-wrap { position: relative; }
    .input-wrap input { padding-right: 46px; }
    .eye {
      position: absolute; right: 9px; top: 50%; transform: translateY(-50%);
      width: 32px; height: 32px;
      display: grid; place-items: center;
      background: transparent; border: none; border-radius: 9px;
      color: #95a0b2; cursor: pointer;
      transition: background .15s, color .15s, filter .15s;
      padding: 0;
      box-shadow: none;
    }
    .eye svg { width: 16px; height: 16px; }
    .eye:hover { background: var(--accent-soft); color: var(--accent-text); filter: none; }
    .row { display: flex; gap: 9px; flex-wrap: wrap; align-items: center; }
    .stack { display: flex; flex-direction: column; gap: 10px; }
    .mt { margin-top: 11px; }

    /* ── Buttons ──────────────────────────────────────────────────── */
    button {
      font: inherit;
      background: linear-gradient(135deg, var(--accent-2), var(--accent-2-deep) 72%, color-mix(in srgb, var(--accent-2-deep) 72%, #000));
      border: 1px solid color-mix(in srgb, var(--accent-2) 55%, rgba(255, 255, 255, .22));
      border-radius: 11px;
      color: #fff;
      font-size: 12.5px;
      font-weight: 750;
      letter-spacing: .1px;
      padding: 10px 15px;
      cursor: pointer;
      transition: transform .14s, box-shadow .18s, filter .18s, border-color .18s;
      box-shadow:
        0 0 20px -10px var(--neon-2),
        0 10px 24px -16px var(--neon-2),
        inset 0 1px 0 rgba(255, 255, 255, .16);
    }
    button:hover {
      filter: brightness(1.1);
      transform: translateY(-1px);
      box-shadow:
        0 0 26px -8px var(--neon-2),
        0 14px 28px -16px var(--neon-2),
        inset 0 1px 0 rgba(255, 255, 255, .2);
    }
    button:active { transform: translateY(0); }
    button:disabled { opacity: .45; cursor: not-allowed; filter: none; transform: none; box-shadow: none; }
    button.ghost {
      background: rgba(255, 255, 255, .055);
      border-color: color-mix(in srgb, var(--neon-2) 22%, var(--line-2));
      color: #dbe1ea;
      box-shadow: none;
    }
    button.ghost:hover {
      background: color-mix(in srgb, var(--neon) 11%, rgba(255, 255, 255, .07));
      border-color: color-mix(in srgb, var(--neon) 42%, var(--line-2));
      box-shadow: 0 0 20px -12px var(--neon);
      filter: none;
    }
    button.ghost.on {
      background: var(--accent-soft);
      border-color: var(--accent-line);
      color: var(--accent-text);
      box-shadow: 0 0 18px -10px var(--neon);
    }
    button.danger { background: transparent; border-color: #463640; color: #f0a0a4; box-shadow: none; }
    button.danger:hover { background: rgba(242, 85, 90, .14); border-color: rgba(242, 85, 90, .45); filter: none; box-shadow: 0 0 18px -10px rgba(242, 85, 90, .7); }
    button.small { padding: 7px 12px; font-size: 11.5px; border-radius: 9px; }
    .btn-svg { width: 14px; height: 14px; vertical-align: -2px; margin-right: 5px; }
    button.link-btn {
      padding: 0; border: none; background: transparent; box-shadow: none;
      font-size: 11px; font-weight: 700; color: var(--accent-text);
      cursor: pointer;
    }
    button.link-btn:hover { text-decoration: underline; filter: none; transform: none; box-shadow: none; text-shadow: 0 0 10px var(--neon); }
    button.link-btn:disabled { text-decoration: none; }
    button.cta {
      width: 100%; padding: 13px 14px;
      font-size: 13px;
      border-radius: 13px;
      background: linear-gradient(135deg, var(--accent), var(--accent-2) 95%);
      border-color: color-mix(in srgb, var(--accent) 55%, rgba(255, 255, 255, .35));
      color: var(--accent-ink);
      box-shadow:
        0 0 24px -6px var(--neon),
        0 0 42px -18px var(--neon-2),
        0 16px 34px -18px var(--neon),
        inset 0 1px 0 rgba(255, 255, 255, .35);
      text-shadow: 0 1px 0 rgba(255, 255, 255, .2);
    }
    button.cta:hover {
      filter: brightness(1.07);
      transform: translateY(-1px);
      box-shadow:
        0 0 32px -6px var(--neon),
        0 0 52px -20px var(--neon-2),
        0 18px 36px -18px var(--neon);
    }

    /* ── Theme gallery ────────────────────────────────────────────── */
    .theme-grid {
      display: grid;
      gap: 13px;
      grid-template-columns: repeat(auto-fill, minmax(198px, 1fr));
    }
    .theme-card {
      position: relative;
      display: flex; flex-direction: column;
      overflow: hidden;
      border-radius: 16px;
      border: 1px solid color-mix(in srgb, var(--line) 82%, var(--neon-2));
      background: linear-gradient(165deg, rgba(18, 22, 31, .82), rgba(8, 10, 15, .72));
      color: var(--text);
      text-align: left;
      box-shadow: 0 16px 32px -26px rgba(0, 0, 0, .95), inset 0 1px 0 rgba(255, 255, 255, .05);
      transition: transform .2s cubic-bezier(.2, .7, .2, 1), border-color .2s ease, box-shadow .2s ease;
    }
    .theme-card:hover {
      transform: translateY(-3px);
      border-color: color-mix(in srgb, var(--neon) 58%, var(--line));
      box-shadow:
        0 0 24px -10px var(--neon),
        0 0 42px -22px var(--neon-2),
        0 22px 36px -24px rgba(0, 0, 0, .95);
    }
    .theme-card.is-active {
      border-color: var(--neon);
      box-shadow:
        0 0 0 2px var(--accent-soft),
        0 0 26px -4px var(--neon),
        0 0 48px -16px var(--neon-2),
        0 20px 36px -22px rgba(0, 0, 0, .95);
    }
    button.theme-pick {
      position: relative;
      display: flex; flex-direction: column;
      width: 100%;
      padding: 0;
      border: none;
      border-radius: 0;
      background: transparent;
      color: inherit;
      text-align: left;
      box-shadow: none;
      cursor: pointer;
    }
    button.theme-pick:hover,
    button.theme-pick:active,
    button.theme-pick:focus-visible { filter: none; transform: none; box-shadow: none; }
    button.theme-pick:focus-visible { outline: 2px solid var(--neon); outline-offset: -2px; }
    .theme-thumb {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;
      transition: transform .38s cubic-bezier(.2, .7, .2, 1);
    }
    .theme-card:hover .theme-thumb { transform: scale(1.045); }
    .theme-thumb::after {
      content: '';
      position: absolute; inset: 0;
      background: linear-gradient(180deg, transparent 38%, rgba(4, 6, 9, .72) 100%);
    }
    .theme-check {
      position: absolute; top: 9px; right: 9px; z-index: 1;
      width: 24px; height: 24px;
      display: grid; place-items: center;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      color: var(--accent-ink);
      opacity: 0; transform: scale(.65);
      transition: opacity .18s, transform .18s;
      box-shadow: 0 0 14px var(--neon), 0 6px 14px -4px rgba(0, 0, 0, .75);
    }
    .theme-check svg { width: 13px; height: 13px; stroke-width: 2.4; }
    .theme-card.is-active .theme-check { opacity: 1; transform: none; }
    .theme-info {
      display: flex; flex-direction: column; gap: 2px;
      padding: 11px 13px 12px;
      border-top: 1px solid rgba(255, 255, 255, .04);
    }
    .theme-card.is-active .theme-info {
      background: linear-gradient(90deg, var(--accent-soft), transparent 85%);
    }
    .theme-info .tname { font-size: 12.5px; font-weight: 750; color: #f5f7fb; }
    .theme-info .tcat {
      font-size: 10.5px; color: #939eb0;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    a.theme-more {
      display: flex; align-items: center; justify-content: center; gap: 6px;
      padding: 8px 12px 9px;
      border-top: 1px solid rgba(255, 255, 255, .055);
      background: rgba(255, 255, 255, .025);
      color: var(--accent-text);
      font-size: 11.5px; font-weight: 750; text-decoration: none;
      transition: background .16s, color .16s, box-shadow .16s;
    }
    a.theme-more:hover {
      color: #fff;
      background: linear-gradient(90deg, var(--accent-soft), var(--accent-2-soft));
      box-shadow: inset 0 0 18px -12px var(--neon);
    }
    a.theme-more .ico-svg { width: 13px; height: 13px; stroke-width: 2; }

    /* ── Folds & advanced options ─────────────────────────────────── */
    details.fold {
      border: 1px solid var(--line);
      border-radius: 16px;
      background: rgba(7, 9, 14, .5);
      overflow: hidden;
      transition: border-color .18s ease, box-shadow .18s ease;
    }
    details.fold[open] {
      border-color: color-mix(in srgb, var(--neon) 36%, var(--line));
      box-shadow: 0 0 26px -16px var(--neon);
    }
    details.fold + details.fold { margin-top: 10px; }
    details.fold > summary {
      display: flex; align-items: center; gap: 11px;
      padding: 14px 16px;
      font-size: 12.5px; font-weight: 700; color: #eef1f6;
      cursor: pointer;
      list-style: none;
      user-select: none;
      transition: background .16s ease;
    }
    details.fold > summary:hover { background: color-mix(in srgb, var(--neon) 7%, transparent); }
    details.fold > summary::-webkit-details-marker { display: none; }
    .summary-ico { width: 16px; height: 16px; flex: 0 0 auto; color: var(--neon); filter: drop-shadow(0 0 6px var(--accent-soft)); }
    summary .summary-hint {
      margin-left: auto;
      font-size: 10.5px; font-weight: 650; color: #8c97a9;
    }
    details.fold > summary::after {
      content: '';
      flex: 0 0 auto;
      width: 7px; height: 7px;
      border-right: 1.8px solid var(--accent-text);
      border-bottom: 1.8px solid var(--accent-text);
      transform: rotate(-45deg);
      transition: transform .2s ease;
      opacity: .8;
    }
    details[open] > summary::after { transform: rotate(45deg); }
    .fold-body { padding: 14px 16px 16px; border-top: 1px solid var(--line-soft); }
    .opt-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; }
    .opt {
      display: flex; flex-direction: column; gap: 9px;
      padding: 13px 14px;
      border-radius: 14px;
      background:
        linear-gradient(145deg, color-mix(in srgb, var(--neon) 6%, transparent), transparent 46%),
        rgba(8, 10, 15, .62);
      border: 1px solid color-mix(in srgb, var(--line) 88%, var(--neon-2));
      transition: border-color .16s ease, box-shadow .16s ease;
    }
    .opt:hover {
      border-color: color-mix(in srgb, var(--neon) 38%, var(--line));
      box-shadow: 0 0 22px -14px var(--neon-2);
    }
    .opt-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 20px; }
    .opt-label { font-size: 12px; font-weight: 650; color: #edf0f5; }
    .opt-val {
      font: 700 11px ui-monospace, Consolas, monospace;
      color: var(--accent-text);
      background: var(--accent-soft);
      border: 1px solid var(--accent-line);
      border-radius: 7px;
      padding: 2px 7px;
      white-space: nowrap;
      box-shadow: 0 0 12px -6px var(--neon);
    }
    .opt-hint { font-size: 10.5px; line-height: 1.5; color: #8c97a9; }
    input[type=range] {
      width: 100%;
      height: 4px;
      accent-color: var(--accent);
      cursor: pointer;
      background: transparent;
      filter: drop-shadow(0 0 5px var(--accent-soft));
    }
    .switch { position: relative; display: inline-flex; align-items: center; cursor: pointer; }
    .switch input { position: absolute; opacity: 0; pointer-events: none; }
    .switch .track {
      width: 38px; height: 21px;
      border-radius: 999px;
      background: #242a36;
      border: 1px solid var(--line-2);
      position: relative;
      transition: background .18s, border-color .18s, box-shadow .18s;
    }
    .switch .track::after {
      content: '';
      position: absolute; top: 2px; left: 2px;
      width: 15px; height: 15px;
      border-radius: 50%;
      background: #c9d0dc;
      transition: transform .18s, background .18s;
    }
    .switch input:checked + .track {
      background: linear-gradient(90deg, var(--accent), var(--accent-2));
      border-color: var(--accent);
      box-shadow: 0 0 14px -2px var(--neon);
    }
    .switch input:checked + .track::after { transform: translateX(17px); background: #fff; }
    .color-input {
      width: 44px; height: 32px;
      padding: 0;
      border: 1px solid var(--accent-line);
      border-radius: 9px;
      background: transparent;
      cursor: pointer;
      box-shadow: 0 0 14px -6px var(--neon);
    }
    .file-btn {
      position: relative;
      display: inline-flex; align-items: center;
      padding: 7px 12px;
      border-radius: 9px;
      border: 1px solid color-mix(in srgb, var(--neon-2) 30%, var(--line-2));
      background: rgba(255, 255, 255, .06);
      color: #e1e6ee;
      font-size: 11.5px; font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: background .16s, border-color .16s, box-shadow .16s;
    }
    .file-btn:hover {
      background: color-mix(in srgb, var(--neon) 11%, rgba(255, 255, 255, .08));
      border-color: color-mix(in srgb, var(--neon) 42%, var(--line-2));
      box-shadow: 0 0 18px -12px var(--neon);
    }
    .file-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }

    /* ── Sources / presets / suggestions rows ─────────────────────── */
    .list { display: flex; flex-direction: column; gap: 9px; }
    .card-row {
      display: flex; align-items: center; gap: 12px;
      padding: 13px 14px;
      background:
        linear-gradient(120deg, color-mix(in srgb, var(--neon) 4%, transparent), transparent 42%),
        rgba(8, 10, 15, .62);
      border: 1px solid color-mix(in srgb, var(--line) 88%, var(--neon-2));
      border-radius: 14px;
      transition: border-color .16s, background .16s, box-shadow .16s, transform .16s;
    }
    .card-row:hover {
      border-color: color-mix(in srgb, var(--neon) 42%, var(--line-2));
      background: rgba(12, 16, 24, .78);
      box-shadow: 0 0 24px -16px var(--neon);
      transform: translateY(-1px);
    }
    .card-row .body { flex: 1 1 200px; min-width: 0; }
    .card-row .name {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      font-size: 13px; font-weight: 650; color: #f4f6fb;
      line-height: 1.35;
    }
    .card-row .sub { margin-top: 5px; font-size: 11.5px; color: #929daf; line-height: 1.5; word-break: break-word; }
    .card-row .track { margin-top: 4px; font-size: 12px; color: #c0c9d7; }
    .filter-row {
      display: flex; align-items: center; gap: 10px;
      margin-top: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(8, 10, 15, .55);
      border: 1px solid color-mix(in srgb, var(--line) 86%, var(--neon-2));
    }
    .filter-copy { font-size: 11px; line-height: 1.5; color: #9ca7b8; }
    .filter-copy strong { color: #eef1f6; font-weight: 700; }
    .filter-row .switch { flex: 0 0 auto; }
    .dot {
      flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft), 0 0 10px var(--accent);
    }
    .dot.off { background: #4a5260; box-shadow: none; }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
    .chip {
      font: 600 10.5px/1.5 ui-monospace, 'Cascadia Code', Consolas, monospace;
      color: #b3bfd2;
      background: rgba(13, 17, 24, .86);
      border: 1px solid var(--line);
      border-radius: 7px;
      padding: 2px 7px;
      word-break: break-all;
    }
    .tag {
      font-size: 9.5px; font-weight: 800; letter-spacing: .7px; text-transform: uppercase;
      padding: 3px 8px; border-radius: 999px;
      background: var(--accent-soft); color: var(--accent-text);
      border: 1px solid var(--accent-line);
      white-space: nowrap;
      box-shadow: 0 0 12px -7px var(--neon);
    }
    .tag.off { background: rgba(255, 255, 255, .07); color: #9ba6b6; border-color: var(--line-2); box-shadow: none; }
    .tag.rec { background: var(--accent-2-soft); color: var(--accent-2-text); border-color: var(--accent-2-line); }
    .tag.live { background: rgba(242, 85, 90, .14); color: #ffb8ba; border-color: rgba(242, 85, 90, .36); }
    .tag.live::before {
      content: '';
      display: inline-block;
      width: 6px; height: 6px; margin-right: 5px;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 8px var(--red);
      vertical-align: 1px;
    }
    .warn {
      margin-top: 7px;
      font-size: 11px; line-height: 1.55;
      color: #dcb05c;
      padding-left: 9px;
      border-left: 2px solid rgba(229, 161, 59, .45);
    }
    .grid { display: grid; gap: 9px; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
    .grid .card-row { align-items: flex-start; flex-direction: column; gap: 9px; }
    .grid .card-row .body { flex: none; width: 100%; }
    .grid .card-row button { width: 100%; }
    .empty {
      display: flex; align-items: center; gap: 10px;
      padding: 15px 14px;
      border: 1px dashed color-mix(in srgb, var(--neon-2) 32%, var(--line-2));
      border-radius: 14px;
      background: rgba(8, 10, 15, .52);
      font-size: 12px; color: #8e99ab; line-height: 1.6;
    }
    .empty b { color: #c5cdda; font-weight: 600; }

    .flash { min-height: 17px; margin-top: 9px; font-size: 12px; line-height: 1.5; }
    .flash.err { color: #ff9da0; text-shadow: 0 0 12px rgba(242, 85, 90, .35); }
    .flash.ok { color: var(--accent-text); text-shadow: 0 0 12px color-mix(in srgb, var(--neon) 35%, transparent); }
    .note { margin-top: 13px; font-size: 11.5px; line-height: 1.7; color: #8e99ab; }
    .note code, .panel-sub code {
      font: 600 11px ui-monospace, Consolas, monospace;
      color: var(--accent-2-text);
      background: rgba(8, 10, 15, .78);
      border: 1px solid color-mix(in srgb, var(--neon-2) 26%, var(--line));
      border-radius: 6px;
      padding: 1px 6px;
    }
    .note code { white-space: nowrap; }
    .panel-sub code { word-break: break-all; }
    @media (max-width: 760px) {
      .note code { white-space: normal; word-break: break-all; }
    }
    .token-state {
      display: flex; align-items: center; gap: 10px;
      padding: 12px 14px;
      margin-bottom: 16px;
      border: 1px solid color-mix(in srgb, var(--neon) 30%, var(--line));
      border-radius: 13px;
      background: linear-gradient(90deg, color-mix(in srgb, var(--neon) 9%, transparent), rgba(8, 10, 15, .6));
      font-size: 12.5px;
      color: #b5bfce;
      box-shadow: inset 0 0 22px -16px var(--neon);
    }
    .token-state b.ok { color: var(--accent-text); }

    /* ── Callouts (token local / fonte do navegador) ─────────────── */
    .callout {
      position: relative;
      display: flex; align-items: flex-start; gap: 13px;
      margin-top: 16px;
      padding: 15px 17px 15px 15px;
      border-radius: 16px;
      border: 1px solid color-mix(in srgb, var(--neon) 34%, var(--line));
      background:
        radial-gradient(360px 130px at 0% 0%, color-mix(in srgb, var(--neon) 13%, transparent), transparent 74%),
        radial-gradient(340px 140px at 100% 100%, color-mix(in srgb, var(--neon-2) 12%, transparent), transparent 74%),
        linear-gradient(150deg, rgba(255, 255, 255, .04), transparent 42%),
        rgba(10, 13, 20, .72);
      backdrop-filter: blur(18px) saturate(140%);
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--neon-2) 14%, transparent),
        0 0 28px -16px color-mix(in srgb, var(--neon) 72%, transparent),
        inset 0 1px 0 rgba(255, 255, 255, .08);
    }
    .callout + .panel { margin-top: 14px; }
    .callout-ico {
      flex: 0 0 36px; width: 36px; height: 36px;
      display: grid; place-items: center;
      border-radius: 12px;
      color: var(--accent-ink);
      background: linear-gradient(140deg, var(--neon), var(--neon-2));
      box-shadow: 0 0 20px -8px var(--neon), inset 0 1px 0 rgba(255, 255, 255, .35);
    }
    .callout-ico .ico-svg { width: 19px; height: 19px; stroke-width: 1.9; }
    .callout-body { min-width: 0; }
    .callout-title { font-size: 12.5px; font-weight: 750; line-height: 1.4; color: #f2f6fc; letter-spacing: .1px; }
    .callout-text { margin-top: 5px; max-width: 96ch; font-size: 11.5px; line-height: 1.66; color: #a9b4c5; }
    .callout-text + .callout-text { margin-top: 7px; }
    .callout-text strong { color: #fff; font-weight: 650; }
    .callout-text code {
      font: 600 11px ui-monospace, Consolas, monospace;
      color: var(--accent-text);
      background: rgba(8, 10, 15, .78);
      border: 1px solid color-mix(in srgb, var(--neon) 26%, var(--line));
      border-radius: 6px;
      padding: 1px 6px;
      white-space: nowrap;
    }
    @media (max-width: 760px) {
      .callout { flex-direction: column; gap: 10px; }
      .callout-text { max-width: none; }
      .callout-text code { white-space: normal; word-break: break-all; }
    }
    .callout.warn {
      border-color: color-mix(in srgb, #e5a13b 40%, var(--line));
      background:
        radial-gradient(360px 130px at 0% 0%, rgba(229, 161, 59, .12), transparent 74%),
        linear-gradient(150deg, rgba(255, 255, 255, .035), transparent 42%),
        rgba(10, 13, 20, .72);
      box-shadow: 0 0 26px -18px rgba(229, 161, 59, .8), inset 0 1px 0 rgba(255, 255, 255, .07);
    }
    .callout.warn .callout-ico {
      color: #1c1305;
      background: linear-gradient(140deg, #f0b95e, #c9872b);
      box-shadow: 0 0 20px -8px rgba(229, 161, 59, .9), inset 0 1px 0 rgba(255, 255, 255, .3);
    }

    /* ── Help / steps ─────────────────────────────────────────────── */
    .steps-list { list-style: none; display: flex; flex-direction: column; gap: 10px; counter-reset: step; }
    .steps-list li {
      position: relative;
      padding: 11px 13px 11px 44px;
      border-radius: 13px;
      background:
        linear-gradient(90deg, color-mix(in srgb, var(--neon) 8%, transparent), transparent 38%),
        rgba(8, 10, 15, .6);
      border: 1px solid var(--line);
      font-size: 12.5px;
      line-height: 1.6;
      color: #cdd5e1;
      counter-increment: step;
      transition: border-color .16s ease, box-shadow .16s ease;
    }
    .steps-list li:hover {
      border-color: color-mix(in srgb, var(--neon) 38%, var(--line));
      box-shadow: 0 0 22px -16px var(--neon);
    }
    .steps-list li::before {
      content: counter(step);
      position: absolute; left: 13px; top: 50%; transform: translateY(-50%);
      width: 22px; height: 22px;
      display: grid; place-items: center;
      border-radius: 8px;
      font-size: 11px; font-weight: 800;
      color: var(--accent-ink);
      background: linear-gradient(140deg, var(--accent), var(--accent-2));
      box-shadow: 0 0 12px -3px var(--neon);
    }
    .caveat {
      margin-top: 13px;
      padding: 12px 14px;
      border-radius: 13px;
      border: 1px solid rgba(229, 161, 59, .3);
      background: linear-gradient(90deg, rgba(229, 161, 59, .1), rgba(229, 161, 59, .045));
      font-size: 12px;
      line-height: 1.65;
      color: #e2ceaa;
      box-shadow: inset 0 0 22px -18px rgba(229, 161, 59, .8);
    }
    .caveat strong { color: #f7e3bf; }

    /* ── Responsive ───────────────────────────────────────────────── */
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; transition: none !important; }
    }
    @media (max-width: 860px) {
      .app { grid-template-columns: 1fr; padding: 16px 12px 30px; gap: 14px; }
      .sidebar { position: static; min-height: 0; padding: 18px 12px 14px; border-radius: 20px; }
      .sidebar::before { left: 18px; right: 18px; }
      .brand { padding-bottom: 12px; }
      .nav { flex-direction: row; overflow-x: auto; gap: 6px; padding-bottom: 3px; }
      .nav-item { width: auto; white-space: nowrap; padding: 9px 12px; }
      .nav-item.active { box-shadow: 0 0 18px -10px var(--neon-2), inset 0 -3px 0 var(--neon); }
      .side-foot { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line-soft); }
      .side-status { display: none; }
      .pane-head { padding: 4px 4px 18px; }
      .pane-head h1 { font-size: 26px; }
      .panel { padding: 17px 15px; border-radius: 18px; }
      .opt-grid { grid-template-columns: 1fr; }
      .card-row { flex-wrap: wrap; }
      .card-row .row { width: 100%; }
      .card-row .row button { flex: 1; }
    }

    /* ── Console de logs (aba Logs) ─────────────────────────────────────── */
    .logs-actions { margin-left: auto; display: inline-flex; gap: 6px; }
    .log-toolbar {
      display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
      margin-bottom: 10px; font-size: 11.5px; color: var(--muted);
    }
    .log-live { display: inline-flex; align-items: center; gap: 6px; color: var(--accent-text); font-weight: 700; }
    .log-follow, .log-only { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .log-view {
      height: 430px; overflow: auto;
      border-radius: 14px;
      border: 1px solid var(--line-2);
      background: rgba(4, 6, 10, .86);
      padding: 12px 14px;
      font-family: ui-monospace, 'Cascadia Code', Consolas, 'Courier New', monospace;
      font-size: 12px; line-height: 1.62;
      box-shadow: inset 0 0 26px -14px var(--neon);
    }
    .log-line { display: flex; gap: 10px; white-space: pre-wrap; word-break: break-word; }
    .log-time { color: var(--dim); flex: 0 0 auto; }
    .log-text { color: #cfd6e2; }
    .log-line.lyric .log-text { color: var(--accent-text); font-weight: 650; }
    .log-line.setup .log-text { color: #9fb7ff; }
    .log-line.status .log-text { color: #c4b5fd; }
    .log-line.warn .log-text { color: #f5c76b; }
    .log-line.error .log-text { color: #ff9aa0; }
    .log-empty { color: var(--dim); font-style: italic; }

    /* ── Segundo plano, sair e tela de encerramento ─────────────────────── */
    .side-foot > button { width: 100%; }
    .side-foot button.danger { margin-top: -2px; }
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 60;
      display: grid; place-items: center;
      padding: 20px;
      background: rgba(3, 5, 9, .74);
      backdrop-filter: blur(10px) saturate(130%);
    }
    .modal-backdrop[hidden] { display: none; }
    .modal.panel {
      width: min(450px, 100%);
      margin: 0;
      padding: 22px 22px 20px;
      border-radius: 20px;
      animation: fade .18s ease;
    }
    .modal.panel .panel-title { margin-bottom: 12px; }
    .modal p { margin: 0; font-size: 13px; line-height: 1.68; color: #c6cedb; }
    .modal-actions { justify-content: flex-end; margin-top: 18px; }
    .ended-screen { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    .ended-card { width: min(470px, 100%); margin: 0; padding: 38px 30px; text-align: center; }
    .ended-card .brand-art { margin: 0 auto 16px; }
    .ended-card h1 { font-size: 23px; font-weight: 800; letter-spacing: -.5px; }
    .ended-card p { margin-top: 10px; font-size: 13px; line-height: 1.68; color: #c6cedb; }
  </style>
</head>
<body>
  <svg xmlns="http://www.w3.org/2000/svg" class="svg-sprite" aria-hidden="true" focusable="false">
    <symbol id="i-note" viewBox="0 0 24 24"><path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></symbol>
    <symbol id="i-palette" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18h1.4a2.1 2.1 0 0 0 0-4.2H12a2 2 0 0 1 0-4h3.5A5.5 5.5 0 0 0 21 7.3C21 4.9 17 3 12 3Z"/><circle cx="7.5" cy="10.2" r="1" fill="currentColor" stroke="none"/><circle cx="10.4" cy="6.9" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.4" r="1" fill="currentColor" stroke="none"/></symbol>
    <symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m10.9 12.1 8.3-8.3 2 2-2 2 2 2-3 3-2-2-2.3 2.3"/></symbol>
    <symbol id="i-headphones" viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/></symbol>
    <symbol id="i-broadcast" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></symbol>
    <symbol id="i-bulb" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M8.2 14.8A6 6 0 1 1 15.8 14.8c-.8.7-1.3 1.5-1.3 2.7h-5c0-1.2-.5-2-1.3-2.7Z"/></symbol>
    <symbol id="i-book" viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"/><path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20"/></symbol>
    <symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/></symbol>
    <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
    <symbol id="i-tool" viewBox="0 0 24 24"><path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2l-2.5 2.5-2.8-2.8 2.3-2.7Z"/></symbol>
    <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></symbol>
    <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.7-3M4 4v4h4M4 13a8 8 0 0 0 14.7 3M20 20v-4h-4"/></symbol>
    <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>
    <symbol id="i-store" viewBox="0 0 24 24"><path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-5 1 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-1Z"/><path d="M9 20v-6h6v6"/></symbol>
    <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
    <symbol id="i-terminal" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3M13 15h4"/></symbol>
    <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 5 6v6c0 4.4 3 7.4 7 9 4-1.6 7-4.6 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></symbol>
    <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.4 4 5.6 4 9s-1.5 6.6-4 9c-2.5-2.4-4-5.6-4-9s1.5-6.6 4-9Z"/></symbol>
  </svg>
  <div class="app">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-art"><svg class="brand-svg" aria-hidden="true"><use href="#i-note"></use></svg></div>
        <div class="brand-text">
          <b>Lyrics Status</b>
          <span>Letras no status · Ajustes</span>
        </div>
      </div>

      <nav class="nav" aria-label="Seções dos Ajustes">
        <button class="nav-item" type="button" data-pane="appearance"><svg class="ico-svg" aria-hidden="true"><use href="#i-palette"></use></svg> Aparência</button>
        <button class="nav-item" type="button" data-pane="token"><svg class="ico-svg" aria-hidden="true"><use href="#i-key"></use></svg> Token</button>
        <button class="nav-item" type="button" data-pane="sources"><svg class="ico-svg" aria-hidden="true"><use href="#i-headphones"></use></svg> Fontes <span class="nav-badge" id="nav-sources">—</span></button>
        <button class="nav-item" type="button" data-pane="players"><svg class="ico-svg" aria-hidden="true"><use href="#i-broadcast"></use></svg> Players</button>
        <button class="nav-item" type="button" data-pane="logs"><svg class="ico-svg" aria-hidden="true"><use href="#i-terminal"></use></svg> Logs <span class="nav-badge" id="nav-logs">0</span></button>
        <button class="nav-item" type="button" data-pane="suggestions"><svg class="ico-svg" aria-hidden="true"><use href="#i-bulb"></use></svg> Sugestões <span class="nav-badge" id="nav-suggestions">0</span></button>
        <button class="nav-item" type="button" data-pane="help"><svg class="ico-svg" aria-hidden="true"><use href="#i-book"></use></svg> Tutorial</button>
      </nav>

      <div class="side-foot">
        <div class="side-status"><span class="dot-live"></span> <span id="side-status-text">Letras em tempo real no status</span></div>
        <button class="cta" id="finish-btn" type="button" onclick="finish()">Concluir e iniciar o app</button>
        <div class="flash" id="finish-error"></div>
        <div class="side-hint">Fechar esta janela deixa o app em segundo plano no ícone da bandeja. Para encerrar de verdade, use “Sair do app”.</div>
        <button class="danger small" id="quit-btn" type="button" onclick="openQuitModal()">Sair do app</button>
      </div>
    </aside>

    <main class="content">
      <section class="pane" data-pane="appearance">
        <header class="pane-head">
          <div class="eyebrow">Aparência</div>
          <h1>Temas <span class="grad">e fundo</span></h1>
          <p>Escolha um tema para repaginar os Ajustes. O fundo de cada um aparece de verdade atrás dos painéis — e você pode afinar tudo em <strong>Opções avançadas</strong>. Para buscar por categoria, autor ou história de cada arte, abra a <strong>loja de temas</strong>.</p>
        </header>

        <div class="panel">
          <div class="panel-title">Galeria de temas <span class="mini" id="theme-current">Midnight</span><a class="title-link" href="/themes"><svg class="ico-svg" aria-hidden="true"><use href="#i-store"></use></svg> Abrir loja de temas</a></div>
          <div class="theme-grid" id="themes"></div>
          <p class="note" id="themes-note" style="margin-top:12px"></p>
        </div>

        <div class="panel">
          <details class="fold" id="advanced">
            <summary><svg class="summary-ico" aria-hidden="true"><use href="#i-sliders"></use></svg> Opções avançadas do tema <span class="summary-hint">fundo, vidro, cor</span></summary>
            <div class="fold-body">
              <div class="opt-grid">
                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Imagem de fundo</span>
                    <label class="switch" title="Mostrar/ocultar imagem"><input type="checkbox" id="opt-bg"><span class="track"></span></label>
                  </div>
                  <div class="opt-hint">Usa a arte do tema selecionado atrás dos painéis.</div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Desfoque do fundo</span>
                    <span class="opt-val" id="val-blur">4 px</span>
                  </div>
                  <input type="range" id="opt-blur" min="0" max="24" step="1">
                  <div class="opt-hint">Suaviza a arte sem esconder o tema.</div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Escurecer fundo</span>
                    <span class="opt-val" id="val-dim">55%</span>
                  </div>
                  <input type="range" id="opt-dim" min="0" max="80" step="1">
                  <div class="opt-hint">Mais escuro = mais contraste para ler os textos.</div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Opacidade dos painéis</span>
                    <span class="opt-val" id="val-panel">78%</span>
                  </div>
                  <input type="range" id="opt-panel" min="35" max="96" step="1">
                  <div class="opt-hint">Quanto o fundo aparece através do vidro.</div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Cor de destaque</span>
                    <button class="link-btn" type="button" onclick="clearAccent()">Usar cor do tema</button>
                  </div>
                  <div class="row">
                    <input type="color" id="opt-accent" class="color-input" value="#1ed760" aria-label="Cor de destaque">
                    <span class="opt-hint">Sobrescreve a cor principal só nesta tela.</span>
                  </div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Fundo personalizado</span>
                    <button class="link-btn" type="button" id="btn-clear-bg" onclick="clearCustomBg()">Remover</button>
                  </div>
                  <div class="row">
                    <label class="file-btn">Escolher imagem…<input type="file" id="opt-file" accept="image/*"></label>
                    <span class="opt-hint" id="custom-bg-name">Nenhum fundo personalizado</span>
                  </div>
                  <div class="opt-hint">Reduzimos para até 1600px e salvamos só no seu computador.</div>
                </div>

                <div class="opt">
                  <div class="opt-head">
                    <span class="opt-label">Iniciar em segundo plano</span>
                    <label class="switch" title="Abrir só o console ao iniciar"><input type="checkbox" id="opt-background"><span class="track"></span></label>
                  </div>
                  <div class="opt-hint">Sem abrir esta janela ao iniciar; o ícone da bandeja e o .exe abrem de novo quando quiser.</div>
                </div>
              </div>

              <div class="row" style="margin-top:13px">
                <button class="ghost small" type="button" onclick="resetAppearance()">Restaurar padrões da aparência</button>
              </div>
              <div class="flash" id="appearance-msg"></div>
            </div>
          </details>
        </div>
      </section>

      <section class="pane" data-pane="token">
        <header class="pane-head">
          <div class="eyebrow">Conexão</div>
          <h1>Token do <span class="grad">Discord</span></h1>
          <p>O login por token é o que autoriza o app a escrever no seu status. Ele fica salvo <strong>somente neste computador</strong>.</p>
        </header>

        <div class="callout" id="token-privacy">
          <span class="callout-ico"><svg class="ico-svg" aria-hidden="true"><use href="#i-shield"></use></svg></span>
          <div class="callout-body">
            <div class="callout-title">Seu token nunca sai da sua máquina</div>
            <div class="callout-text">O Lyrics Status não tem servidor, conta nem telemetria. O token é gravado apenas em <code>%APPDATA%\\lyrics-status\\config.json</code> e a única coisa que o usa é a conexão direta com <strong>discord.com</strong>, por HTTPS, para publicar suas letras. Nada é enviado, copiado ou registrado em outro lugar — nem pelo projeto.</div>
            <div class="callout-text"><strong>Trate o token como uma senha:</strong> nunca cole em sites, bots ou mensagens. Quem tem o token pode controlar a sua conta.</div>
          </div>
        </div>

        <div class="panel">
          <div class="token-state" id="token-state">Verificando configuração…</div>

          <label class="label" for="token">Token de usuário</label>
          <div class="input-wrap">
            <input id="token" type="password" placeholder="Cole seu token do Discord" autocomplete="off" spellcheck="false">
            <button class="eye" type="button" title="Mostrar/ocultar token" aria-label="Mostrar ou ocultar token" onclick="toggleVis()"><svg aria-hidden="true"><use href="#i-eye"></use></svg></button>
          </div>
          <div class="row mt">
            <button id="token-btn" type="button" onclick="saveTokenValue()">Salvar token</button>
          </div>
          <div class="flash" id="token-error"></div>
          <p class="note">
            Como obter: Discord no navegador → <code>F12</code> → aba <strong>Network</strong> → qualquer request →
            <strong>Request Headers</strong> → <code>Authorization</code>.
            O token fica só em <code>%APPDATA%\\lyrics-status\\config.json</code> e vai apenas para a API do Discord.
          </p>
        </div>
      </section>

      <section class="pane" data-pane="sources">
        <header class="pane-head">
          <div class="eyebrow">Fontes</div>
          <h1>Fontes de <span class="grad">mídia</span></h1>
          <p>Só o player cujo ID de app estiver na lista pode virar status. <strong>O Spotify e o seu navegador padrão já vêm habilitados</strong>; os demais só entram se você ligar — sem fallback para “qualquer player aberto”.</p>
        </header>

        <div class="callout" id="browser-source-tip">
          <span class="callout-ico"><svg class="ico-svg" aria-hidden="true"><use href="#i-globe"></use></svg></span>
          <div class="callout-body">
            <div class="callout-title">Ouvindo Spotify no navegador? A fonte do navegador precisa estar ligada</div>
            <div class="callout-text">O Windows trata o navegador como um player separado do app do Spotify. Se você escuta <strong>Spotify Web</strong> no <strong id="default-browser-name">navegador</strong>, a fonte <strong>desse navegador</strong> precisa estar ativa — senão o Lyrics Status vê o áudio, mas não publica a letra. O seu navegador padrão já vem habilitado na primeira execução; se você o removeu, adicione de novo em <strong>Adicionar fonte pronta</strong>.</div>
            <div class="callout-text"><strong>Só música:</strong> a fonte do navegador vem com um filtro ligado que aceita apenas sessões com título, artista e álbum — TikTok, Shorts e vídeos comuns do YouTube ficam de fora. O Windows não informa o site; se você usa outro player de música no navegador e ele não aparecer, desligue <strong>Só música</strong> na própria fonte.</div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">Fontes cadastradas <span class="mini" id="sources-mini">—</span></div>
          <div class="list" id="sources"></div>
        </div>

        <div class="panel">
          <details class="fold">
            <summary><svg class="summary-ico" aria-hidden="true"><use href="#i-plus"></use></svg> Adicionar fonte pronta <span class="summary-hint" id="presets-count"></span></summary>
            <div class="fold-body">
              <div class="grid" id="presets"></div>
            </div>
          </details>

          <details class="fold" id="custom-source-fold">
            <summary><svg class="summary-ico" aria-hidden="true"><use href="#i-tool"></use></svg> Fonte personalizada <span class="summary-hint">ID do app</span></summary>
            <div class="fold-body">
              <p class="panel-sub" style="margin-top:0">Use o ID exato que aparece em <strong>Players</strong> — ou um trecho único dele.</p>
              <div class="stack">
                <input id="custom-label" type="text" placeholder="Nome (ex.: SoundCloud, Groove, VLC)">
                <input id="custom-match" type="text" placeholder="ID do app (ex.: chrome.exe)">
                <div class="row">
                  <button type="button" onclick="addCustom()">Adicionar fonte</button>
                </div>
              </div>
            </div>
          </details>

          <div class="flash" id="sources-error"></div>
          <div class="flash" id="sources-ok"></div>
        </div>
      </section>

      <section class="pane" data-pane="players">
        <header class="pane-head">
          <div class="eyebrow">Ao vivo</div>
          <h1>Players <span class="grad">detectados</span></h1>
          <p>O Windows lista aqui todo app com sessão de mídia aberta. Se a linha que está tocando for um navegador, clique em <strong>Habilitar fonte</strong> — é o passo que muita gente esquece.</p>
        </header>

        <div class="callout" id="players-source-tip">
          <span class="callout-ico"><svg class="ico-svg" aria-hidden="true"><use href="#i-headphones"></use></svg></span>
          <div class="callout-body">
            <div class="callout-title">Fonte do navegador: o passo que muita gente esquece</div>
            <div class="callout-text">Se você ouve Spotify pelo navegador (Brave, Chrome, Edge…), o player que aparece aqui é o <strong>navegador</strong>, não o Spotify. Ele precisa estar nas fontes ativas para as letras serem publicadas. O botão <strong>Habilitar fonte</strong> resolve em um clique.</div>
          </div>
        </div>

        <div class="panel">
          <div class="row" style="justify-content:space-between;margin-bottom:12px">
            <div class="panel-title" style="margin:0">Sessões abertas agora</div>
            <button class="ghost small" type="button" onclick="loadDetected(true)"><svg class="btn-svg" aria-hidden="true"><use href="#i-refresh"></use></svg>Atualizar</button>
          </div>
          <div class="list" id="detected"><div class="empty">Carregando players…</div></div>
        </div>
      </section>

      <section class="pane" data-pane="suggestions">
        <header class="pane-head">
          <div class="eyebrow">Sugestões</div>
          <h1>Caixa de <span class="grad">sugestões de sites</span></h1>
          <p>Caixa aberta: anote qualquer site ou player de onde gostaria de ver as letras (YouTube Music, Deezer, rádio, app nacional…). Fica salvo localmente e pode virar fonte depois.</p>
        </header>

        <div class="panel">
          <div class="stack">
            <input id="sug-name" type="text" placeholder="Site ou player (ex.: YouTube Music no Chrome)">
            <textarea id="sug-note" placeholder="Opcional: link, observação, o que você quer que aconteça"></textarea>
            <div class="row">
              <button type="button" onclick="addSuggestion()">Salvar sugestão</button>
            </div>
          </div>
          <div class="flash" id="sug-error"></div>
        </div>

        <div class="panel">
          <div class="panel-title">Sugestões salvas</div>
          <div class="list" id="suggestions"></div>
        </div>
      </section>

      <section class="pane" data-pane="logs">
        <header class="pane-head">
          <div class="eyebrow">Ao vivo · teste</div>
          <h1>Console <span class="grad">de letras</span></h1>
          <p>Os mesmos logs do terminal, dentro do app: linhas de letra enviadas ao status, troca de faixa, buscas no LRCLIB e erros. Serve para acompanhar tudo sem ficar alternando para o console.</p>
        </header>

        <div class="panel">
          <div class="panel-title">Logs do monitor <span class="mini" id="logs-count">0 linhas</span>
            <span class="logs-actions">
              <button class="ghost small" id="logs-pause" type="button" onclick="toggleLogPause()">Pausar</button>
              <button class="ghost small" type="button" onclick="clearLogView()">Limpar</button>
            </span>
          </div>
          <div class="log-toolbar">
            <span class="log-live"><span class="dot-live"></span> ao vivo</span>
            <label class="log-follow"><input type="checkbox" id="logs-follow" checked> Seguir automaticamente</label>
            <label class="log-only"><input type="checkbox" id="logs-lyrics-only"> Só linhas de letra</label>
          </div>
          <div class="log-view" id="log-view" role="log" aria-live="polite"></div>
          <div class="flash" id="logs-error"></div>
        </div>
      </section>

      <section class="pane" data-pane="help">
        <header class="pane-head">
          <div class="eyebrow">Ajuda</div>
          <h1>Tutorial <span class="grad">rápido</span></h1>
          <p>Como liberar letras de outro site. São três passos, uma vez só — o app não adivinha sites: ele lê o que o Windows informa.</p>
        </header>

        <div class="panel">
          <div class="panel-title">Como adicionar outro site além do Spotify</div>
          <ol class="steps-list">
            <li>Abra o site/player e dê play em alguma música.</li>
            <li>Abra <strong>Players</strong> e clique em <strong>Atualizar</strong>.</li>
            <li>Ache a linha do player, clique em <strong>Usar como fonte</strong> e depois em <strong>Adicionar fonte</strong> (em <strong>Fontes</strong>).</li>
            <li>Quer só aquele site? Desligue as outras fontes na lista de <strong>Fontes</strong>.</li>
          </ol>
          <div class="caveat">
            <strong>Atenção honesta:</strong> navegadores (Chrome, Edge, Firefox) reportam
            <em>uma única</em> sessão para todas as abas. Liberar o navegador significa aceitar letras de
            qualquer aba com áudio, não de um site específico. Apps de desktop (Spotify, Deezer, TIDAL,
            Apple Music) reportam ID próprio e ficam separados.
          </div>
          <p class="note">
            Sem letras no LRCLIB o status mostra “Música — Artista”. Fonte não habilitada nunca aparece no status.
            O tema escolhido vale só para esta tela de Ajustes.
          </p>
        </div>
      </section>
    </main>
  </div>

  <div class="modal-backdrop" id="quit-modal" role="dialog" aria-modal="true" aria-labelledby="quit-title" hidden>
    <div class="modal panel">
      <div class="panel-title" id="quit-title">Sair do Lyrics Status</div>
      <p>O monitoramento, a janela e o status no Discord vão parar. Se quiser só esconder o app, feche esta janela — ele continua em segundo plano.</p>
      <div class="row modal-actions">
        <button class="ghost small" type="button" onclick="closeQuitModal()">Cancelar</button>
        <button class="danger small" type="button" id="quit-confirm" onclick="quitApp()">Sair do app</button>
      </div>
      <div class="flash" id="quit-error"></div>
    </div>
  </div>

  <script>
    const THEME_META = ${THEME_CLIENT_META};
    const FEATURED_THEME_IDS = ${JSON.stringify(FEATURED_THEME_IDS)};
    const PREF_DEFAULTS = {
      theme: 'midnight',
      background: true,
      bgBlur: 4,
      bgDim: 55,
      panelOpacity: 78,
      accent: '',
      customBg: '',
      startInBackground: false,
    };
    const PANES = ['appearance', 'token', 'sources', 'players', 'logs', 'suggestions', 'help'];

    const state = {
      sources: [],
      presets: [],
      suggestions: [],
      detected: [],
      defaultBrowser: null,
      tokenConfigured: false,
      prefs: Object.assign({}, PREF_DEFAULTS),
    };

    function esc(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    async function api(path, body) {
      const res = await fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      try {
        return await res.json();
      } catch (e) {
        return { ok: false, error: 'Resposta inválida do app.' };
      }
    }

    function flash(id, message, isError) {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = message || '';
      el.className = 'flash' + (message ? (isError ? ' err' : ' ok') : '');
    }

    // ── Navigation ────────────────────────────────────────────────────────────

    function showPane(id) {
      if (PANES.indexOf(id) === -1) id = 'appearance';
      document.querySelectorAll('.pane').forEach(function (pane) {
        pane.classList.toggle('active', pane.getAttribute('data-pane') === id);
      });
      document.querySelectorAll('.nav-item').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-pane') === id);
      });
      if (location.hash.slice(1) !== id) {
        try { history.replaceState(null, '', '#' + id); } catch (e) {}
      }
      if (id === 'players') loadDetected(false);
      if (id === 'logs') {
        connectLogs();
        loadLogs();
      }
    }

    function activePane() {
      const el = document.querySelector('.pane.active');
      return el ? el.getAttribute('data-pane') : 'appearance';
    }

    // ── Logs / console ────────────────────────────────────────────────────────

    const LOG_MAX_CLIENT = 400;
    let logsSource = null;
    let logsPaused = false;

    function formatLogTime(ts) {
      try {
        return new Date(ts).toLocaleTimeString('pt-BR', { hour12: false });
      } catch (e) {
        return '--:--:--';
      }
    }

    function updateLogCount() {
      const view = document.getElementById('log-view');
      const count = view ? view.querySelectorAll('.log-line').length : 0;
      const badge = document.getElementById('nav-logs');
      if (badge) badge.textContent = String(count);
      const label = document.getElementById('logs-count');
      if (label) label.textContent = count + (count === 1 ? ' linha' : ' linhas');
    }

    function appendLogEntry(entry, scroll) {
      const view = document.getElementById('log-view');
      if (!view) return;
      const only = document.getElementById('logs-lyrics-only');
      if (only && only.checked && entry.level !== 'lyric') return;

      const empty = view.querySelector('.log-empty');
      if (empty) empty.remove();

      const line = document.createElement('div');
      line.className = 'log-line ' + (entry.level || 'info');

      const time = document.createElement('span');
      time.className = 'log-time';
      time.textContent = formatLogTime(entry.time);

      const text = document.createElement('span');
      text.className = 'log-text';
      text.textContent = entry.text;

      line.appendChild(time);
      line.appendChild(text);
      view.appendChild(line);

      let lines = view.querySelectorAll('.log-line');
      while (lines.length > LOG_MAX_CLIENT) {
        lines[0].remove();
        lines = view.querySelectorAll('.log-line');
      }

      const follow = document.getElementById('logs-follow');
      if (scroll !== false && follow && follow.checked) view.scrollTop = view.scrollHeight;
      updateLogCount();
    }

    function renderLogs(list) {
      const view = document.getElementById('log-view');
      if (!view) return;
      view.innerHTML = '';
      (list || []).forEach(function (entry) {
        appendLogEntry(entry, false);
      });
      if (!view.querySelector('.log-line')) {
        view.innerHTML =
          '<div class="log-empty">Nenhum log ainda. Dê play no Spotify para ver as linhas de letra aparecerem aqui.</div>';
      }
      const follow = document.getElementById('logs-follow');
      if (follow && follow.checked) view.scrollTop = view.scrollHeight;
      updateLogCount();
    }

    async function loadLogs() {
      const data = await api('/api/logs');
      if (!data.ok || !Array.isArray(data.logs)) {
        flash('logs-error', 'Não foi possível carregar os logs agora.', true);
        return;
      }
      flash('logs-error', '');
      renderLogs(data.logs);
    }

    function connectLogs() {
      if (logsSource || typeof EventSource === 'undefined') return;
      logsSource = new EventSource('/api/logs/stream');
      logsSource.addEventListener('init', function (e) {
        try {
          renderLogs(JSON.parse(e.data));
        } catch (err) {}
      });
      logsSource.addEventListener('line', function (e) {
        if (logsPaused) return;
        try {
          appendLogEntry(JSON.parse(e.data), true);
        } catch (err) {}
      });
    }

    function toggleLogPause() {
      logsPaused = !logsPaused;
      const btn = document.getElementById('logs-pause');
      if (btn) btn.textContent = logsPaused ? 'Retomar' : 'Pausar';
      if (!logsPaused) loadLogs();
    }

    async function clearLogView() {
      renderLogs([]);
      const data = await api('/api/logs/clear', {});
      if (!data.ok) flash('logs-error', 'Não foi possível limpar os logs.', true);
    }

    // ── Appearance ────────────────────────────────────────────────────────────

    function themeMeta(id) {
      for (let i = 0; i < THEME_META.length; i++) {
        if (THEME_META[i].id === id) return THEME_META[i];
      }
      return THEME_META[0];
    }

    function applyPrefs(patch) {
      const next = Object.assign({}, state.prefs, patch || {});
      state.prefs = next;
      const root = document.documentElement;
      root.setAttribute('data-theme', next.theme);
      root.setAttribute('data-bg', next.background ? 'on' : 'off');
      root.setAttribute('data-custom-accent', next.accent ? '1' : '0');
      root.setAttribute('data-custom-bg', next.customBg ? '1' : '0');
      root.style.setProperty('--bg-blur', next.bgBlur + 'px');
      root.style.setProperty('--bg-dim', String(next.bgDim / 100));
      root.style.setProperty('--panel-opacity', String(next.panelOpacity / 100));
      if (next.accent) root.style.setProperty('--custom-accent', next.accent);
      else root.style.removeProperty('--custom-accent');
      if (next.customBg) root.style.setProperty('--custom-bg', 'url("' + next.customBg + '")');
      else root.style.removeProperty('--custom-bg');
      syncAppearanceControls();
      renderThemes();
    }

    function syncAppearanceControls() {
      const p = state.prefs;
      const bg = document.getElementById('opt-bg');
      const blur = document.getElementById('opt-blur');
      const dim = document.getElementById('opt-dim');
      const panel = document.getElementById('opt-panel');
      const accent = document.getElementById('opt-accent');
      const background = document.getElementById('opt-background');
      if (bg) bg.checked = !!p.background;
      if (blur) blur.value = p.bgBlur;
      if (dim) dim.value = p.bgDim;
      if (panel) panel.value = p.panelOpacity;
      if (background) background.checked = !!p.startInBackground;
      if (document.getElementById('val-blur')) document.getElementById('val-blur').textContent = p.bgBlur + ' px';
      if (document.getElementById('val-dim')) document.getElementById('val-dim').textContent = p.bgDim + '%';
      if (document.getElementById('val-panel')) document.getElementById('val-panel').textContent = p.panelOpacity + '%';
      if (accent) accent.value = p.accent || themeMeta(p.theme).swatch[0] || '#1ed760';
      const name = document.getElementById('custom-bg-name');
      if (name) name.textContent = p.customBg ? 'Fundo personalizado ativo' : 'Nenhum fundo personalizado';
      const clearBg = document.getElementById('btn-clear-bg');
      if (clearBg) clearBg.disabled = !p.customBg;
      const current = document.getElementById('theme-current');
      if (current) current.textContent = themeMeta(p.theme).label;
    }

    function renderThemes() {
      const box = document.getElementById('themes');
      if (!box) return;
      const currentId = state.prefs.theme;
      let list = THEME_META.filter(function (t) {
        return FEATURED_THEME_IDS.indexOf(t.id) !== -1;
      });
      const currentInList = list.some(function (t) { return t.id === currentId; });
      if (!currentInList && currentId) {
        const current = themeMeta(currentId);
        if (current) list = [current].concat(list);
      }
      const note = document.getElementById('themes-note');
      if (note) {
        note.textContent =
          'Mostrando ' + list.length + ' tema' + (list.length === 1 ? '' : 's') +
          ' principal' + (list.length > 1 ? 'is' : '') +
          ' — os outros ' + Math.max(0, THEME_META.length - list.length) +
          ' ficam na loja de temas.';
      }
      box.innerHTML = list.map(function (t) {
        const selected = t.id === state.prefs.theme;
        return (
          '<div class="theme-card' + (selected ? ' is-active' : '') + '">' +
            '<button type="button" class="theme-pick" aria-pressed="' + (selected ? 'true' : 'false') + '" onclick="pickTheme(\\'' + t.id + '\\')">' +
              '<span class="theme-thumb" data-preview="' + t.id + '"><span class="theme-check"><svg aria-hidden="true"><use href="#i-check"></use></svg></span></span>' +
              '<span class="theme-info">' +
                '<span class="tname">' + esc(t.label) + '</span>' +
                '<span class="tcat">' + esc(t.categoryLabel) + '</span>' +
              '</span>' +
            '</button>' +
            '<a class="theme-more" href="/themes/' + t.id + '">Saiba mais <svg class="ico-svg" aria-hidden="true"><use href="#i-arrow-right"></use></svg></a>' +
          '</div>'
        );
      }).join('');
    }

    let prefTimer = null;
    async function persistPrefs(patch, immediate) {
      const run = async function () {
        const data = await api('/api/prefs', patch);
        if (data.ok && data.preferences) applyPrefs(data.preferences);
        else flash('appearance-msg', data.error || 'Não foi possível salvar a aparência.', true);
        return data;
      };
      if (immediate) {
        clearTimeout(prefTimer);
        return run();
      }
      clearTimeout(prefTimer);
      prefTimer = setTimeout(run, 260);
      return null;
    }

    function pickTheme(id) {
      applyPrefs({ theme: id });
      persistPrefs({ theme: id }, true);
      flash('appearance-msg', '');
    }

    function clearAccent() {
      applyPrefs({ accent: '' });
      persistPrefs({ accent: '' }, true);
      flash('appearance-msg', 'Cor do tema restaurada.');
    }

    function clearCustomBg() {
      applyPrefs({ customBg: '' });
      persistPrefs({ customBg: '' }, true);
      flash('appearance-msg', 'Fundo personalizado removido.');
    }

    function resetAppearance() {
      const patch = {
        background: PREF_DEFAULTS.background,
        bgBlur: PREF_DEFAULTS.bgBlur,
        bgDim: PREF_DEFAULTS.bgDim,
        panelOpacity: PREF_DEFAULTS.panelOpacity,
        accent: '',
        customBg: '',
      };
      applyPrefs(patch);
      persistPrefs(patch, true);
      flash('appearance-msg', 'Aparência restaurada para o padrão do tema.');
    }

    function shrinkImage(file, maxWidth, quality) {
      return new Promise(function (resolve, reject) {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = function () {
          try {
            URL.revokeObjectURL(url);
            const scale = Math.min(1, maxWidth / img.width);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            let out = canvas.toDataURL('image/webp', quality);
            if (out.indexOf('data:image/webp') !== 0) out = canvas.toDataURL('image/jpeg', quality);
            resolve(out);
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          reject(new Error('Formato de imagem não suportado.'));
        };
        img.src = url;
      });
    }

    async function onBgFile(ev) {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      if (!file.type || file.type.indexOf('image/') !== 0) {
        flash('appearance-msg', 'Escolha um arquivo de imagem.', true);
        return;
      }
      try {
        const dataUrl = await shrinkImage(file, 1600, 0.8);
        if (dataUrl.length > 1700000) throw new Error('Imagem grande demais mesmo depois de reduzida.');
        applyPrefs({ customBg: dataUrl });
        const res = await persistPrefs({ customBg: dataUrl }, true);
        if (res && res.ok) flash('appearance-msg', 'Fundo personalizado aplicado.');
      } catch (err) {
        flash('appearance-msg', err.message || 'Não foi possível usar essa imagem.', true);
      }
    }

    // ── Sources / presets / suggestions ───────────────────────────────────────

    function chips(list) {
      return (list || [])
        .map(function (token) { return '<span class="chip">' + esc(token) + '</span>'; })
        .join('');
    }

    function emptyBox(text) {
      return '<div class="empty">' + text + '</div>';
    }

    function updateCounts() {
      const enabled = state.sources.filter(function (s) { return s.enabled; }).length;
      const total = state.sources.length;
      const label = enabled + ' de ' + total;
      if (document.getElementById('nav-sources')) document.getElementById('nav-sources').textContent = label;
      if (document.getElementById('sources-mini')) document.getElementById('sources-mini').textContent = label;
      if (document.getElementById('nav-suggestions')) document.getElementById('nav-suggestions').textContent = String(state.suggestions.length);
    }

    function applyState(data) {
      if (Array.isArray(data.sources)) state.sources = data.sources;
      if (Array.isArray(data.presets)) state.presets = data.presets;
      if (Array.isArray(data.suggestions)) state.suggestions = data.suggestions;
      if (typeof data.tokenConfigured === 'boolean') state.tokenConfigured = data.tokenConfigured;
      if (data.preferences) applyPrefs(data.preferences);
      if (data.defaultBrowser && data.defaultBrowser.label) {
        state.defaultBrowser = data.defaultBrowser;
        const nameEl = document.getElementById('default-browser-name');
        if (nameEl) {
          nameEl.textContent = String(data.defaultBrowser.label).replace(/\\s*\\(todas as abas\\)\\s*$/i, '');
        }
      }

      const tokenBox = document.getElementById('token-state');
      if (tokenBox) {
        tokenBox.innerHTML = state.tokenConfigured
          ? '<span class="dot"></span><span><b class="ok">Token configurado</b> — cole um novo abaixo apenas se quiser trocar.</span>'
          : '<span class="dot off"></span><span>Nenhum token salvo ainda — cole o seu abaixo.</span>';
      }

      updateCounts();
      renderSources();
      renderPresets();
      renderSuggestions();
    }

    function renderSources() {
      const box = document.getElementById('sources');
      if (!box) return;
      if (!state.sources.length) {
        box.innerHTML = emptyBox('<span><b>Nenhuma fonte cadastrada.</b><br>Nenhum status será enviado até você adicionar e ligar uma fonte.</span>');
        return;
      }
      box.innerHTML = state.sources.map(function (s, i) {
        const active = s.enabled
          ? '<span class="tag">ativo</span>'
          : '<span class="tag off">desligado</span>';
        const browserTag = s.browser ? ' <span class="tag">navegador</span>' : '';
        const filterOn = s.musicOnly !== false;
        const browserFilter = s.browser
          ? '<div class="filter-row">' +
              '<label class="switch" title="Aceitar apenas sessões com metadados de música">' +
                '<input type="checkbox"' + (filterOn ? ' checked' : '') + ' onchange="toggleMusicOnly(' + i + ', this.checked)" aria-label="Só música em ' + esc(s.label) + '">' +
                '<span class="track"></span>' +
              '</label>' +
              '<div class="filter-copy"><strong>Só música</strong> — ' +
                (filterOn
                  ? 'aceita faixas com título, artista e álbum; ignora TikTok, Shorts, YouTube e outras abas de vídeo.'
                  : 'desligado: qualquer aba com áudio no navegador pode virar status.') +
              '</div>' +
            '</div>' +
            (filterOn ? '' : '<div class="warn">Sem o filtro, o TikTok ou qualquer outra aba com áudio pode virar status.</div>')
          : '';
        const toggleLabel = s.enabled ? 'Desligar' : 'Ligar';
        const toggleClass = s.enabled ? 'ghost small on' : 'ghost small';
        return (
          '<div class="card-row">' +
            '<span class="dot' + (s.enabled ? '' : ' off') + '"></span>' +
            '<div class="body">' +
              '<div class="name">' + esc(s.label) + ' ' + active + browserTag + '</div>' +
              '<div class="chips">' + chips(s.match) + '</div>' +
              browserFilter +
            '</div>' +
            '<div class="row">' +
              '<button class="' + toggleClass + '" type="button" onclick="toggleSource(' + i + ')">' + toggleLabel + '</button>' +
              '<button class="danger small" type="button" onclick="removeSourceAt(' + i + ')">Remover</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    function renderPresets() {
      const box = document.getElementById('presets');
      if (!box) return;
      const count = document.getElementById('presets-count');
      if (count) count.textContent = state.presets.length ? state.presets.length + ' disponíveis' : 'nenhuma';
      if (!state.presets.length) {
        box.innerHTML = emptyBox('Todas as fontes prontas já estão na lista.');
        return;
      }
      box.innerHTML = state.presets.map(function (p, i) {
        const rec = p.recommended ? ' <span class="tag rec">recomendado</span>' : '';
        const warning = p.warning ? '<div class="warn">' + esc(p.warning) + '</div>' : '';
        return (
          '<div class="card-row">' +
            '<div class="body">' +
              '<div class="name">' + esc(p.label) + rec + '</div>' +
              '<div class="chips">' + chips(p.match) + '</div>' +
              warning +
            '</div>' +
            '<button class="ghost small" type="button" onclick="addPreset(' + i + ')">+ Adicionar</button>' +
          '</div>'
        );
      }).join('');
    }

    function renderSuggestions() {
      const box = document.getElementById('suggestions');
      if (!box) return;
      if (!state.suggestions.length) {
        box.innerHTML = emptyBox('<span><b>Nenhuma sugestão ainda.</b><br>Anote um site acima quando quiser.</span>');
        return;
      }
      box.innerHTML = state.suggestions.map(function (s, i) {
        const note = s.note ? '<div class="sub">' + esc(s.note) + '</div>' : '';
        const match = s.match ? '<div class="chips"><span class="chip">' + esc(s.match) + '</span></div>' : '';
        return (
          '<div class="card-row">' +
            '<div class="body">' +
              '<div class="name">' + esc(s.name) + '</div>' +
              note + match +
            '</div>' +
            '<div class="row">' +
              '<button class="ghost small" type="button" onclick="promoteSuggestion(' + i + ')">Usar como fonte</button>' +
              '<button class="danger small" type="button" onclick="removeSuggestion(' + i + ')">Apagar</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    function renderDetected() {
      const box = document.getElementById('detected');
      if (!box) return;
      if (!state.detected.length) {
        box.innerHTML = emptyBox('<span><b>Nada tocando agora.</b><br>Dê play em algum player e atualize a lista.</span>');
        return;
      }
      box.innerHTML = state.detected.map(function (s, i) {
        const playing = s.isPlaying
          ? '<span class="tag live">tocando</span>'
          : '<span class="tag off">parado</span>';
        const browser = s.browser ? ' <span class="tag">navegador</span>' : '';
        const inSources = s.enabled
          ? ' <span class="tag">nas fontes</span>'
          : ' <span class="tag off">fora das fontes</span>';
        const filteredTag = s.filtered ? ' <span class="tag off">ignorado pelo filtro</span>' : '';
        const track = [s.title, s.artist].filter(Boolean).join(' — ');
        const hint = s.isPlaying && !s.enabled
          ? '<div class="warn">' +
              (s.browser
                ? 'Se este navegador está tocando Spotify para você, habilite a fonte para as letras aparecerem.'
                : 'Este player está tocando, mas a fonte não está ativa.') +
            '</div>'
          : (s.filtered
              ? '<div class="warn">O filtro “Só música” está ignorando esta sessão: o Windows não informa o site, então só entram faixas com título, artista e álbum. Desligue o filtro na aba Fontes se quiser liberar.</div>'
              : '');
        const actions = s.enabled
          ? (s.filtered
              ? '<button class="ghost small" type="button" onclick="showPane(\\'sources\\')">Abrir Fontes</button>'
              : '<button class="ghost small" type="button" onclick="useDetected(' + i + ')">Usar ID</button>')
          : '<button class="small" type="button" onclick="enableDetected(' + i + ')">Habilitar fonte</button>' +
            '<button class="ghost small" type="button" onclick="useDetected(' + i + ')">Usar ID</button>';
        return (
          '<div class="card-row">' +
            '<span class="dot' + (s.isPlaying ? '' : ' off') + '"></span>' +
            '<div class="body">' +
              '<div class="name">' + esc(s.sourceApp) + ' ' + playing + browser + inSources + filteredTag + '</div>' +
              '<div class="track">' + esc(track || 'Sem metadados') + '</div>' +
              hint +
            '</div>' +
            '<div class="row">' + actions + '</div>' +
          '</div>'
        );
      }).join('');
    }

    async function loadState() {
      const data = await api('/api/state');
      if (data.ok) applyState(data);
    }

    async function loadDetected(manual) {
      if (manual) {
        document.getElementById('detected').innerHTML = emptyBox('Procurando players…');
      }
      const data = await api('/api/detected');
      if (!data.ok || !Array.isArray(data.sessions)) {
        document.getElementById('detected').innerHTML =
          emptyBox('Não foi possível ler as sessões de mídia agora.');
        return;
      }
      state.detected = data.sessions;
      renderDetected();
    }

    async function enableDetected(i) {
      const session = state.detected[i];
      if (!session) return;
      const rawName = String(session.sourceApp || '')
        .split('!')[0]
        .split('_')[0]
        .replace(/\\.exe$/i, '');
      const base = rawName || session.sourceApp;
      const label = (session.browser ? base + ' (navegador)' : base).slice(0, 40);
      const data = await api('/api/sources', {
        action: 'add',
        label: label,
        match: [session.sourceApp],
      });
      if (await refreshSources(data)) {
        flash('sources-ok', 'Fonte habilitada. Se o player está tocando, as letras já podem ser publicadas.');
        loadDetected(false);
      }
    }

    function useDetected(i) {
      const session = state.detected[i];
      if (!session) return;
      const labelInput = document.getElementById('custom-label');
      if (!labelInput.value) {
        labelInput.value = session.sourceApp.split('!')[0].split('_')[0].replace(/\\.exe$/i, '');
      }
      const matchInput = document.getElementById('custom-match');
      matchInput.value = session.sourceApp;
      const fold = document.getElementById('custom-source-fold');
      if (fold) fold.open = true;
      showPane('sources');
      setTimeout(function () {
        matchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        matchInput.focus();
      }, 70);
      flash('sources-ok', 'ID copiado. Ajuste o nome e clique em Adicionar fonte.');
    }

    async function saveTokenValue() {
      const value = document.getElementById('token').value.trim();
      if (!value) {
        flash('token-error', 'Cole o token antes de salvar.', true);
        return;
      }
      const btn = document.getElementById('token-btn');
      btn.disabled = true;
      btn.textContent = 'Verificando…';
      const data = await api('/api/token', { token: value });
      btn.disabled = false;
      btn.textContent = 'Salvar token';
      if (data.ok) {
        document.getElementById('token').value = '';
        state.tokenConfigured = true;
        applyState({ tokenConfigured: true });
        flash('token-error', 'Token válido e salvo.');
      } else {
        flash('token-error', data.error || 'Não foi possível salvar o token.', true);
      }
    }

    async function refreshSources(data) {
      if (!data.ok) {
        flash('sources-error', data.error || 'Falha ao atualizar as fontes.', true);
        return false;
      }
      state.sources = data.sources || state.sources;
      state.presets = data.presets || state.presets;
      updateCounts();
      renderSources();
      renderPresets();
      flash('sources-error', '');
      return true;
    }

    async function addPreset(i) {
      const preset = state.presets[i];
      if (!preset) return;
      const data = await api('/api/sources', { action: 'add', id: preset.id });
      if (await refreshSources(data)) flash('sources-ok', 'Fonte adicionada e habilitada.');
    }

    async function addCustom() {
      const label = document.getElementById('custom-label').value.trim();
      const match = document.getElementById('custom-match').value.trim();
      if (!match) {
        flash('sources-error', 'Informe o ID do app para essa fonte.', true);
        return;
      }
      const data = await api('/api/sources', { action: 'add', label: label || match, match: match });
      if (await refreshSources(data)) {
        document.getElementById('custom-label').value = '';
        document.getElementById('custom-match').value = '';
        flash('sources-ok', 'Fonte adicionada e habilitada.');
      }
    }

    async function toggleSource(i) {
      const source = state.sources[i];
      if (!source) return;
      const data = await api('/api/sources', { action: 'toggle', id: source.id, enabled: !source.enabled });
      await refreshSources(data);
    }

    async function toggleMusicOnly(i, enabled) {
      const source = state.sources[i];
      if (!source) return;
      const data = await api('/api/sources', { action: 'musiconly', id: source.id, enabled: !!enabled });
      if (await refreshSources(data)) {
        flash(
          'sources-ok',
          enabled
            ? 'Filtro “Só música” ligado: TikTok, Shorts e vídeos comuns do YouTube ficam de fora.'
            : 'Filtro desligado: qualquer aba com áudio no navegador pode virar status.'
        );
        loadDetected(false);
      }
    }

    async function removeSourceAt(i) {
      const source = state.sources[i];
      if (!source) return;
      const data = await api('/api/sources', { action: 'remove', id: source.id });
      await refreshSources(data);
    }

    async function addSuggestion() {
      const name = document.getElementById('sug-name').value.trim();
      const note = document.getElementById('sug-note').value.trim();
      if (!name) {
        flash('sug-error', 'Dê um nome ao site ou player.', true);
        return;
      }
      const data = await api('/api/suggestions', { action: 'add', name: name, note: note });
      if (data.ok) {
        state.suggestions = data.suggestions;
        updateCounts();
        renderSuggestions();
        document.getElementById('sug-name').value = '';
        document.getElementById('sug-note').value = '';
        flash('sug-error', 'Sugestão salva neste computador.');
      } else {
        flash('sug-error', data.error || 'Não foi possível salvar.', true);
      }
    }

    async function promoteSuggestion(i) {
      const suggestion = state.suggestions[i];
      if (!suggestion) return;
      // Sem um ID de app a sugestão não vira fonte sozinha. Em vez de só dar
      // erro, leva o nome para o formulário de fonte personalizada.
      if (!suggestion.match) {
        const labelInput = document.getElementById('custom-label');
        const matchInput = document.getElementById('custom-match');
        labelInput.value = suggestion.name;
        matchInput.value = '';
        const fold = document.getElementById('custom-source-fold');
        if (fold) fold.open = true;
        showPane('sources');
        flash('sources-ok', 'Nome copiado. Copie o ID do app em Players e cole no campo de ID.');
        setTimeout(function () {
          matchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          matchInput.focus();
        }, 70);
        return;
      }
      const data = await api('/api/suggestions', { action: 'promote', id: suggestion.id });
      if (data.ok) {
        applyState(data);
        flash('sources-ok', data.message || 'Fonte criada a partir da sugestão.');
      } else {
        flash('sug-error', data.error || 'Não foi possível promover a sugestão.', true);
      }
    }

    async function removeSuggestion(i) {
      const suggestion = state.suggestions[i];
      if (!suggestion) return;
      const data = await api('/api/suggestions', { action: 'remove', id: suggestion.id });
      if (data.ok) {
        state.suggestions = data.suggestions;
        updateCounts();
        renderSuggestions();
      }
    }

    async function finish() {
      const btn = document.getElementById('finish-btn');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      btn.textContent = 'Iniciando…';
      let data;
      try {
        data = await api('/api/finish', {});
      } catch (e) {
        data = { ok: false, error: 'Não foi possível falar com o app agora.' };
      }
      btn.disabled = false;
      if (data.ok) {
        btn.textContent = 'App em execução';
        flash(
          'finish-error',
          'Tudo certo: o app está monitorando e continua aberto. Pode usar as abas ou fechar a janela para deixar em segundo plano.',
          false
        );
        const status = document.getElementById('side-status-text');
        if (status) status.textContent = 'Em execução · letras no status';
      } else {
        btn.textContent = 'Concluir e iniciar o app';
        flash('finish-error', data.error || 'Falha ao concluir.', true);
      }
    }

    // ── Sair do app / segundo plano ───────────────────────────────────────────

    let appEnded = false;

    function openQuitModal() {
      const modal = document.getElementById('quit-modal');
      if (!modal) return;
      flash('quit-error', '');
      modal.hidden = false;
      const cancel = modal.querySelector('.ghost');
      if (cancel) cancel.focus();
    }

    function closeQuitModal() {
      const modal = document.getElementById('quit-modal');
      if (modal) modal.hidden = true;
    }

    function showEndedScreen(title, message) {
      if (appEnded) return;
      appEnded = true;
      document.body.innerHTML =
        '<div class="ended-screen"><div class="panel ended-card">' +
          '<div class="brand-art"><svg class="brand-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg></div>' +
          '<h1>' + esc(title) + '</h1>' +
          '<p>' + esc(message) + '</p>' +
        '</div></div>';
    }

    async function quitApp() {
      const btn = document.getElementById('quit-confirm');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Encerrando…';
      }
      let data;
      try {
        data = await api('/api/quit', {});
      } catch (e) {
        data = { ok: false, error: 'Não foi possível encerrar o app agora.' };
      }
      if (data && data.ok) {
        showEndedScreen('Lyrics Status encerrado', 'O status no Discord foi limpo e o monitoramento parou. Pode fechar esta janela.');
        return;
      }
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Sair do app';
      }
      flash('quit-error', (data && data.error) || 'Não foi possível encerrar o app agora.', true);
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeQuitModal();
    });
    const quitModal = document.getElementById('quit-modal');
    if (quitModal) {
      quitModal.addEventListener('click', function (e) {
        if (e.target === quitModal) closeQuitModal();
      });
    }

    // If the app is closed from the tray or console, the window notices and
    // shows a friendly goodbye instead of a browser error page.
    setInterval(function () {
      if (appEnded) return;
      fetch('/api/health', { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('down');
        })
        .catch(function () {
          showEndedScreen('App encerrado', 'O Lyrics Status foi fechado. Pode fechar esta janela.');
        });
    }, 2500);

    function bindRange(id, key, labelId, format) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', function () {
        const value = Number(el.value);
        if (document.getElementById(labelId)) document.getElementById(labelId).textContent = format(value);
        applyPrefs({ [key]: value });
      });
      el.addEventListener('change', function () {
        persistPrefs({ [key]: Number(el.value) }, true);
      });
    }

    function wireAppearance() {
      const bg = document.getElementById('opt-bg');
      if (bg) {
        bg.addEventListener('change', function () {
          applyPrefs({ background: bg.checked });
          persistPrefs({ background: bg.checked }, true);
        });
      }
      const startBg = document.getElementById('opt-background');
      if (startBg) {
        startBg.addEventListener('change', function () {
          applyPrefs({ startInBackground: startBg.checked });
          persistPrefs({ startInBackground: startBg.checked }, true);
          flash(
            'appearance-msg',
            startBg.checked
              ? 'O app vai iniciar em segundo plano da próxima vez.'
              : 'O app vai abrir a janela junto com o console da próxima vez.'
          );
        });
      }
      bindRange('opt-blur', 'bgBlur', 'val-blur', function (v) { return v + ' px'; });
      bindRange('opt-dim', 'bgDim', 'val-dim', function (v) { return v + '%'; });
      bindRange('opt-panel', 'panelOpacity', 'val-panel', function (v) { return v + '%'; });

      const accent = document.getElementById('opt-accent');
      if (accent) {
        accent.addEventListener('input', function () {
          applyPrefs({ accent: accent.value });
        });
        accent.addEventListener('change', function () {
          persistPrefs({ accent: accent.value }, true);
        });
      }

      const file = document.getElementById('opt-file');
      if (file) file.addEventListener('change', onBgFile);
    }

    function toggleVis() {
      const input = document.getElementById('token');
      input.type = input.type === 'password' ? 'text' : 'password';
    }

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showPane(btn.getAttribute('data-pane'));
      });
    });
    window.addEventListener('hashchange', function () {
      showPane(location.hash.slice(1) || 'appearance');
    });

    const tokenInput = document.getElementById('token');
    if (tokenInput) {
      tokenInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') saveTokenValue();
      });
    }

    const logsOnly = document.getElementById('logs-lyrics-only');
    if (logsOnly) {
      logsOnly.addEventListener('change', loadLogs);
    }

    wireAppearance();
    renderThemes();
    applyPrefs({});
    showPane(location.hash.slice(1) || 'appearance');
    loadState();
    setInterval(function () {
      if (activePane() === 'players') loadDetected(false);
    }, 5000);
  </script>
</body>
</html>`;

// Exported so the inline script can be syntax-checked in tests without
// starting an HTTP server.
export { SETUP_HTML };

// ── Setup server ──────────────────────────────────────────────────────────────

const DEFAULT_PORT = 6768;

// Decode the embedded WebP backgrounds once so /theme-bg/<id>.webp is fast and
// works fully offline inside the packaged exe.
const THEME_BG_BUFFERS = Object.fromEntries(
  Object.entries(THEME_BACKGROUNDS).map(([id, dataUrl]) => [
    id,
    Buffer.from(String(dataUrl).slice(String(dataUrl).indexOf(',') + 1), 'base64'),
  ])
);

function buildStatePayload(defaultBrowser = null) {
  return {
    ok: true,
    tokenConfigured: hasToken(),
    sources: getSources(),
    presets: availablePresets(),
    suggestions: getSuggestions(),
    defaultBrowser: defaultBrowser || null,
    preferences: getPreferences(),
    themes: THEMES.map((t) => ({ id: t.id, label: t.label, category: t.category })),
  };
}

/**
 * Preferred ports, in order. Port 80 is tried first so the address is simply
 * http://localhost (no random number); if it is busy we fall back to a fixed,
 * memorable port and only then to an ephemeral one. --port / LYRICS_STATUS_PORT wins.
 */
function candidatePorts() {
  const equal = process.argv.find((a) => a.startsWith('--port='));
  const index = process.argv.indexOf('--port');
  const fromArg = equal ? equal.split('=')[1] : index !== -1 ? process.argv[index + 1] : undefined;
  const raw = fromArg ?? process.env.LYRICS_STATUS_PORT;
  if (raw !== undefined && raw !== '') {
    const port = Number(raw);
    if (Number.isInteger(port) && port > 0 && port <= 65535) return [port];
  }
  return [80, DEFAULT_PORT];
}

function formatUrl(port) {
  return port === 80 ? 'http://localhost' : `http://localhost:${port}`;
}

function startServer(app) {
  return new Promise((resolve, reject) => {
    const ports = candidatePorts();

    const tryPort = (index) => {
      const wanted = ports[index];
      if (wanted === undefined) {
        // Every preferred port is busy: accept a random one rather than failing.
        const fallback = app.listen(0, '127.0.0.1');
        fallback.once('listening', () => resolve(fallback));
        fallback.once('error', reject);
        return;
      }
      const server = app.listen(wanted, '127.0.0.1');
      server.once('listening', () => resolve(server));
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
          const next = ports[index + 1];
          console.warn(
            next === undefined
              ? `[Setup] Porta ${wanted} ocupada — usando uma porta livre.`
              : `[Setup] Porta ${wanted} ocupada — tentando ${next}.`
          );
          tryPort(index + 1);
          return;
        }
        reject(err);
      });
    };

    tryPort(0);
  });
}

function openBrowser(url) {
  if (process.env.LYRICS_STATUS_NO_BROWSER === '1' || process.argv.includes('--no-browser')) {
    console.log('[Setup] Navegador suprimido (--no-browser):', url);
    return;
  }
  if (process.platform === 'win32') {
    // Prefer a chromeless app window when the default browser is Chromium-based
    // (Chrome, Edge, Brave, Vivaldi, Opera...). Firefox and others fall back to
    // a normal tab. Set LYRICS_STATUS_APP_WINDOW=0 to always use a normal tab.
    const appWindow =
      process.env.LYRICS_STATUS_APP_WINDOW !== '0' && !process.argv.includes('--browser-tab');
    if (appWindow) {
      try {
        const profileDir = join(getConfigDir(), 'app-window');
        if (openSettingsAppWindow(url, { profileDir })) return;
      } catch {}
    }
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
    spawn(cmd, [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

let activeSettingsServer = null;
let settingsServerPromise = null;

export function getSettingsServer() {
  return activeSettingsServer;
}

/** Stop the Settings/API server (used when the user quits the app). */
export function closeSettingsServer() {
  const active = activeSettingsServer;
  activeSettingsServer = null;
  settingsServerPromise = null;
  if (!active) return;
  try {
    active.resolveWaiters();
  } catch {}
  stopHttpServer(active.server);
}

/** Close the listener now, including keep-alive browser/test connections. */
function stopHttpServer(server) {
  if (!server) return;
  try {
    server.closeAllConnections?.();
  } catch {}
  try {
    server.close();
  } catch {}
}

/**
 * Starts the persistent Settings/API server once per process. The server stays
 * alive while the app runs — clicking "Concluir e iniciar o app" never shuts it
 * down, so the window remains usable and can be reopened from the tray or by
 * launching the exe again.
 *
 * Options:
 *   open     – open the app window as soon as the server is listening.
 *   onFinish – called after a valid /api/finish.
 *   onQuit   – called after /api/quit (used by the UI/tray to shut down).
 */
export function startSettingsServer(options = {}) {
  if (activeSettingsServer) {
    if (options.open) activeSettingsServer.openWindow();
    return Promise.resolve(activeSettingsServer);
  }
  if (settingsServerPromise) {
    return settingsServerPromise.then((controller) => {
      if (options.open) controller.openWindow();
      return controller;
    });
  }

  settingsServerPromise = new Promise((resolve, reject) => {
    const app = express();
    // Custom background images are sent as data URLs from the settings page.
    app.use(express.json({ limit: '3mb' }));

    let httpServer = null;
    const finishWaiters = new Set();
    let defaultBrowser = null;
    try {
      defaultBrowser = detectDefaultBrowserSource();
    } catch {}

    const controller = {
      url: '',
      port: 0,
      server: null,
      isRunning() {
        return activeSettingsServer === controller && !!httpServer;
      },
      openWindow() {
        if (controller.url) openBrowser(controller.url);
      },
      waitForFinish() {
        return new Promise((res) => finishWaiters.add(res));
      },
      resolveWaiters() {
        const token = getToken();
        for (const waiter of finishWaiters) waiter(token);
        finishWaiters.clear();
      },
      close() {
        if (activeSettingsServer === controller) {
          activeSettingsServer = null;
          settingsServerPromise = null;
        }
        stopHttpServer(httpServer);
        controller.resolveWaiters();
      },
    };

    app.get('/', (_req, res) => res.send(SETUP_HTML));

    // App icon for the window/tab/favicon (the exe icon is separate, embedded
    // in the PE at build time).
    app.get('/favicon.ico', (_req, res) => {
      res.set('Content-Type', 'image/x-icon');
      res.set('Cache-Control', 'public, max-age=86400');
      res.send(ICON_ICO_BUFFER);
    });

    app.get('/icon.png', (_req, res) => {
      res.set('Content-Type', 'image/png');
      res.set('Cache-Control', 'public, max-age=86400');
      res.send(ICON_PNG_BUFFER);
    });

    app.get('/manifest.webmanifest', (_req, res) => {
      res.type('application/manifest+json');
      res.set('Cache-Control', 'public, max-age=86400');
      res.send(
        JSON.stringify({
          name: 'Lyrics Status',
          short_name: 'Lyrics Status',
          display: 'standalone',
          background_color: '#080b11',
          theme_color: '#080b11',
          icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }],
        })
      );
    });

    app.get('/theme-bg/:file', (req, res) => {
      const match = /^([a-z0-9-]+)\.webp$/.exec(req.params.file || '');
      const buffer = match ? THEME_BG_BUFFERS[match[1]] : null;
      if (!buffer) return res.status(404).end();
      res.set('Content-Type', 'image/webp');
      res.set('Cache-Control', 'public, max-age=86400');
      return res.send(buffer);
    });

    app.get('/themes', (_req, res) => {
      res.type('html').send(buildStoreHtml(getPreferences().theme));
    });

    app.get('/themes/:id', (req, res) => {
      const html = buildThemeDetailHtml(req.params.id);
      if (!html) return res.status(404).type('html').send(buildThemeNotFoundHtml());
      return res.type('html').send(html);
    });

    app.get('/api/state', (_req, res) => res.json(buildStatePayload(defaultBrowser)));

    // ── Lifecycle: health, reopen window, quit ───────────────────────────────
    app.get('/api/health', (_req, res) =>
      res.json({ ok: true, app: 'lyrics-status', pid: process.pid })
    );

    app.post('/api/open-window', (_req, res) => {
      res.json({ ok: true });
      setTimeout(() => controller.openWindow(), 30);
    });

    app.post('/api/quit', (_req, res) => {
      res.json({ ok: true });
      setTimeout(() => {
        try {
          if (typeof options.onQuit === 'function') options.onQuit();
        } catch {}
      }, 120);
    });

    // ── In-app console (Settings → Logs) ─────────────────────────────────────
    app.get('/api/logs', (_req, res) => res.json({ ok: true, logs: getLogs() }));

    app.post('/api/logs/clear', (_req, res) => {
      clearLogs();
      res.json({ ok: true });
    });

    app.get('/api/logs/stream', (req, res) => {
      res.set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      res.write(`retry: 2000\nevent: init\ndata: ${JSON.stringify(getLogs())}\n\n`);

      const heartbeat = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {}
      }, 15000);
      heartbeat.unref?.();

      const unsubscribe = subscribeLogs((entry) => {
        try {
          res.write(`event: line\ndata: ${JSON.stringify(entry)}\n\n`);
        } catch {}
      });

      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    });

    app.get('/api/theme', (_req, res) => res.json({ ok: true, preferences: getPreferences() }));

    app.post('/api/prefs', (req, res) => {
      try {
        const preferences = savePreferences(req.body ?? {});
        return res.json({ ok: true, preferences });
      } catch (err) {
        return res.json({ ok: false, error: err.message });
      }
    });

    app.get('/api/detected', async (_req, res) => {
      try {
        const sessions = await getDetectedSessions();
        const enabledSources = getEnabledSources();
        res.json({
          ok: true,
          sessions: sessions.map((s) => {
            const app = String(s.sourceApp || '').toLowerCase();
            const source = enabledSources.find((src) =>
              src.match.some((token) => app.includes(token))
            );
            const browser = isBrowserApp(s.sourceApp) || !!(source && source.browser);
            const musicOnly = !!(source && source.browser && source.musicOnly !== false);
            const filtered = !!(source && musicOnly && looksLikeNonMusicSession(s));
            return {
              sourceApp: s.sourceApp,
              title: s.title,
              artist: s.artist,
              albumTitle: s.albumTitle,
              isPlaying: s.isPlaying,
              browser,
              enabled: isSourceEnabled(s.sourceApp),
              musicOnly,
              filtered,
            };
          }),
        });
      } catch (err) {
        res.json({ ok: false, error: err.message });
      }
    });

    app.post('/api/token', async (req, res) => {
      const { token } = req.body ?? {};

      if (!token || typeof token !== 'string' || token.length < 20) {
        return res.json({ ok: false, error: 'Token muito curto ou inválido.' });
      }

      try {
        const check = await fetch('https://discord.com/api/v9/users/@me', {
          headers: { Authorization: token.trim() },
        });
        if (check.status === 401) {
          return res.json({ ok: false, error: 'Token inválido (o Discord recusou). Confira e cole de novo.' });
        }
        if (!check.ok) {
          return res.json({ ok: false, error: `Discord respondeu ${check.status}. Tente de novo.` });
        }
        const user = await check.json();
        console.log(`[Setup] Token válido — login: ${user.username}`);
      } catch {
        return res.json({ ok: false, error: 'Não foi possível falar com o Discord. Verifique a internet.' });
      }

      saveToken(token.trim());
      // A saved valid token is enough to resume a monitor paused by 401; the
      // explicit "Concluir" button still validates sources and shows feedback.
      controller.resolveWaiters();
      if (typeof options.onFinish === 'function') {
        try {
          options.onFinish(getToken());
        } catch {}
      }
      return res.json({ ok: true });
    });

    app.post('/api/sources', (req, res) => {
      const { action, id, label, match, enabled } = req.body ?? {};

      try {
        let result;
        if (action === 'add') {
          result = addSource(id ? { id } : { label, match });
        } else if (action === 'remove') {
          result = removeSource(id);
        } else if (action === 'toggle') {
          result = setSourceEnabled(id, enabled === true);
        } else if (action === 'musiconly') {
          result = setSourceMusicOnly(id, enabled === true);
        } else {
          return res.json({ ok: false, error: 'Ação desconhecida.' });
        }

        if (!result.ok) return res.json({ ok: false, error: result.error });
        return res.json(buildStatePayload(defaultBrowser));
      } catch (err) {
        return res.json({ ok: false, error: err.message });
      }
    });

    app.post('/api/suggestions', (req, res) => {
      const { action, id, name, note } = req.body ?? {};
      const current = getSuggestions();

      if (action === 'add') {
        if (!name || typeof name !== 'string' || !name.trim()) {
          return res.json({ ok: false, error: 'Dê um nome ao site ou player.' });
        }
        const taken = new Set(current.map((s) => s.id));
        const entry = {
          id: makeSuggestionId(taken),
          name: name.trim().slice(0, 80),
          note: typeof note === 'string' ? note.trim().slice(0, 280) : '',
          match: '',
          createdAt: new Date().toISOString(),
        };
        return res.json({ ok: true, suggestions: saveSuggestions([...current, entry]) });
      }

      if (action === 'remove') {
        return res.json({ ok: true, suggestions: saveSuggestions(current.filter((s) => s.id !== id)) });
      }

      if (action === 'promote') {
        const entry = current.find((s) => s.id === id);
        if (!entry) return res.json({ ok: false, error: 'Sugestão não encontrada.' });

        // Without a real app id the promotion would create a source that can
        // never match. Ask for the id instead of silently writing dead config.
        if (!entry.match) {
          return res.json({
            ok: false,
            error: 'Essa sugestão ainda não tem ID de app. Copie em “Players” e adicione como fonte personalizada.',
          });
        }

        const added = addSource({ label: entry.name, match: entry.match });
        if (!added.ok) return res.json({ ok: false, error: added.error });

        const list = saveSuggestions(current.filter((s) => s.id !== id));
        return res.json({
          ...buildStatePayload(defaultBrowser),
          suggestions: list,
          message: `“${entry.name}” virou fonte habilitada.`,
        });
      }

      return res.json({ ok: false, error: 'Ação desconhecida.' });
    });

    app.post('/api/finish', (_req, res) => {
      if (!hasToken()) {
        return res.json({ ok: false, error: 'Salve um token válido antes de concluir.' });
      }
      if (getSources().filter((s) => s.enabled).length === 0) {
        return res.json({ ok: false, error: 'Ligue pelo menos uma fonte de mídia para o app saber o que transmitir.' });
      }
      res.json({ ok: true });
      controller.resolveWaiters();
      if (typeof options.onFinish === 'function') {
        try {
          options.onFinish(getToken());
        } catch {}
      }
    });

    startServer(app)
      .then((started) => {
        httpServer = started;
        controller.server = started;
        const { port } = started.address();
        controller.port = port;
        controller.url = formatUrl(port);
        activeSettingsServer = controller;
        console.log(`[Setup] Ajustes em ${controller.url}`);
        if (options.open) controller.openWindow();
        resolve(controller);
      })
      .catch((err) => {
        settingsServerPromise = null;
        console.error('[Setup] Server error:', err.message);
        reject(err);
      });
  });

  return settingsServerPromise;
}
