// Theme catalog: ids, labels, categories, palettes and generated CSS.
// Background images live in theme-assets.js and are served at /theme-bg/<id>.webp.

export const DEFAULT_THEME = 'midnight';

export const THEME_CATEGORIES = [
  { id: 'anime', label: 'Anime', blurb: 'Personagens e cenas de anime em paletas neon.' },
  { id: 'games', label: 'Jogos', blurb: 'Games competitivos, RPGs e indies.' },
  { id: 'dark', label: 'Escuros & alternativos', blurb: 'Visuais monocromáticos, noturnos e minimalistas.' },
  { id: 'original', label: 'Originais', blurb: 'O tema padrão criado junto com o app.' },
];

export const THEMES = [
  // ── Temas originais do app ────────────────────────────────────────────────
  { id: 'midnight', label: 'Midnight', category: 'original', swatch: ['#1ed760', '#5865f2'] },
  { id: 'aurora', label: 'Aurora', category: 'dark', swatch: ['#5eead4', '#a78bfa'] },
  { id: 'nerv', label: 'NERV', category: 'anime', swatch: ['#ff2b2b', '#ff7a18'] },
  { id: 'kirby', label: 'Darling Kirby', category: 'anime', swatch: ['#ff9ec7', '#c4b5fd'] },
  { id: 'zero-two', label: 'Zero Two', category: 'anime', swatch: ['#ff4d8d', '#ff2d55'] },
  { id: 'sword-art', label: 'Sword Art', category: 'anime', swatch: ['#38bdf8', '#6366f1'] },
  { id: 'pretty-dark', label: 'Pretty Dark', category: 'dark', swatch: ['#c084fc', '#fb7185'] },
  { id: 'solyanka', label: 'Solyanka', category: 'dark', swatch: ['#f0a63a', '#ef8354'] },
  { id: 'gojo', label: 'Gojo', category: 'anime', swatch: ['#e8f0ff', '#67e8f9'] },
  { id: 'kobayashi', label: 'Kobayashi', category: 'anime', swatch: ['#6ee7b7', '#f9a8d4'] },
  { id: 'blue-sphere', label: 'Blue Sphere', category: 'dark', swatch: ['#3b82f6', '#22d3ee'] },
  { id: 'anime-blue', label: 'Anime Blue', category: 'anime', swatch: ['#60a5fa', '#a5b4fc'] },

  // ── Novos temas da loja ───────────────────────────────────────────────────
  { id: 'your-name', label: 'Your Name v.4', category: 'anime', swatch: ['#7dd3fc', '#f472b6'] },
  { id: 'toji-fushiguro', label: 'Toji Fushiguro', category: 'anime', swatch: ['#4ade80', '#a3e635'] },
  { id: 'spirit-blossom', label: 'Spirit Blossom Ahri', category: 'games', swatch: ['#ff6fb5', '#a78bfa'] },
  { id: 'black-city', label: 'Black City', category: 'dark', swatch: ['#38bdf8', '#64748b'] },
  { id: 'evangelion', label: 'Evangelion', category: 'anime', swatch: ['#a855f7', '#22c55e'] },
  { id: 'horizon-zero-dawn', label: 'Horizon Zero Dawn', category: 'games', swatch: ['#fb923c', '#2dd4bf'] },
  { id: 'nervozeus', label: 'Nervozeus v1.2', category: 'dark', swatch: ['#60a5fa', '#e2e8f0'] },
  { id: 'ken-kaneki', label: 'Ken Kaneki', category: 'anime', swatch: ['#f43f5e', '#fb923c'] },
  { id: 'miku', label: 'Hatsune Miku', category: 'anime', swatch: ['#22d3ee', '#f472b6'] },
  { id: 'date-a-live', label: 'Date A Live', category: 'anime', swatch: ['#ef4444', '#fb7185'] },
  { id: 'csgo', label: 'CS:GO', category: 'games', swatch: ['#f59e0b', '#94a3b8'] },
  { id: 'gojo-blue', label: 'Gojo Satoru Blue', category: 'anime', swatch: ['#38bdf8', '#818cf8'] },
  { id: 'hisoka', label: 'Hisoka HxH', category: 'anime', swatch: ['#ec4899', '#fbbf24'] },
  { id: 'akame', label: 'Akame ga Kill', category: 'anime', swatch: ['#ef4444', '#fb7185'] },
  { id: 'rem', label: 'Rem Clean Blue', category: 'anime', swatch: ['#60a5fa', '#a5b4fc'] },
  { id: 'miku-winter', label: 'Miku Winter', category: 'anime', swatch: ['#7dd3fc', '#f9a8d4'] },
  { id: 'levi', label: 'Levi Ackerman', category: 'anime', swatch: ['#e2e8f0', '#38bdf8'] },
  { id: 'akane-kurokawa', label: 'Akane Kurokawa', category: 'anime', swatch: ['#60a5fa', '#f472b6'] },
  { id: 'stockings', label: 'Stockings', category: 'anime', swatch: ['#f472b6', '#c084fc'] },
  { id: 'kanna', label: 'Kanna Kamui', category: 'anime', swatch: ['#93c5fd', '#c4b5fd'] },
  { id: 'hollow-knight-art', label: 'Hollow Knight Art', category: 'games', swatch: ['#4ade80', '#a3e635'] },
  { id: 'hollow-knight-blue', label: 'Hollow Knight Blue Blood', category: 'games', swatch: ['#38bdf8', '#818cf8'] },
  { id: 'hu-tao', label: 'Hu Tao', category: 'games', swatch: ['#fb7185', '#fb923c'] },
  { id: 'satoru-gojo', label: 'Satoru Gojo', category: 'anime', swatch: ['#7dd3fc', '#c4b5fd'] },
  { id: 'dazai', label: 'Dazai', category: 'anime', swatch: ['#818cf8', '#e2e8f0'] },
  { id: 'astolfo', label: 'Astolfo', category: 'anime', swatch: ['#f9a8d4', '#c4b5fd'] },
];

const THEME_IDS = new Set(THEMES.map((t) => t.id));

export function sanitizeTheme(value) {
  return typeof value === 'string' && THEME_IDS.has(value) ? value : DEFAULT_THEME;
}

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || null;
}

export function getCategoryLabel(id) {
  const cat = THEME_CATEGORIES.find((c) => c.id === id);
  return cat ? cat.label : 'Tema';
}

// Compact palette description → CSS custom properties.
function palette({ bg, a, b, ink, heroA, heroB, heroC }) {
  return `
      --bg: ${bg};
      --glow-a: color-mix(in srgb, ${a} 18%, transparent);
      --glow-b: color-mix(in srgb, ${b} 20%, transparent);
      --accent: ${a}; --accent-ink: ${ink};
      --accent-text: color-mix(in srgb, ${a} 68%, white);
      --accent-soft: color-mix(in srgb, ${a} 16%, transparent);
      --accent-line: color-mix(in srgb, ${a} 38%, transparent);
      --accent-2: ${b}; --accent-2-deep: color-mix(in srgb, ${b} 72%, black);
      --accent-2-text: color-mix(in srgb, ${b} 55%, white);
      --accent-2-soft: color-mix(in srgb, ${b} 17%, transparent);
      --accent-2-line: color-mix(in srgb, ${b} 38%, transparent);
      --hero-a: ${heroA}; --hero-b: ${heroB}; --hero-c: ${heroC};`;
}

const PALETTE_DEFS = {
  aurora: { bg: '#060b10', a: '#5eead4', b: '#a78bfa', ink: '#032019', heroA: '#10202a', heroB: '#0a1219', heroC: '#141024' },
  nerv: { bg: '#080809', a: '#ff2b2b', b: '#ff7a18', ink: '#1b0000', heroA: '#1d1112', heroB: '#0c0a0b', heroC: '#1a0d08' },
  kirby: { bg: '#0c0710', a: '#ff9ec7', b: '#c4b5fd', ink: '#2a0a18', heroA: '#231727', heroB: '#140d18', heroC: '#1b1326' },
  'zero-two': { bg: '#0e070b', a: '#ff4d8d', b: '#ff2d55', ink: '#26020f', heroA: '#26121b', heroB: '#140a0f', heroC: '#1e0c10' },
  'sword-art': { bg: '#050a14', a: '#38bdf8', b: '#6366f1', ink: '#041825', heroA: '#0d1a2b', heroB: '#07101c', heroC: '#0c1029' },
  'pretty-dark': { bg: '#0b0910', a: '#c084fc', b: '#fb7185', ink: '#1c0526', heroA: '#1e1527', heroB: '#110c18', heroC: '#1a0f14' },
  solyanka: { bg: '#0c0a07', a: '#f0a63a', b: '#ef8354', ink: '#241304', heroA: '#241a10', heroB: '#140f09', heroC: '#1e130b' },
  gojo: { bg: '#070b12', a: '#e8f0ff', b: '#67e8f9', ink: '#0a1119', heroA: '#111a26', heroB: '#0a1119', heroC: '#0b1a22' },
  kobayashi: { bg: '#061012', a: '#6ee7b7', b: '#f9a8d4', ink: '#03231b', heroA: '#0f2224', heroB: '#081417', heroC: '#1a1220' },
  'blue-sphere': { bg: '#04070f', a: '#3b82f6', b: '#22d3ee', ink: '#04101f', heroA: '#0b1a33', heroB: '#060d1a', heroC: '#071c26' },
  'anime-blue': { bg: '#060a13', a: '#60a5fa', b: '#a5b4fc', ink: '#041426', heroA: '#101a2e', heroB: '#080e1a', heroC: '#0f1226' },

  'your-name': { bg: '#060b18', a: '#7dd3fc', b: '#f472b6', ink: '#041526', heroA: '#0e1d36', heroB: '#07101f', heroC: '#1c1029' },
  'toji-fushiguro': { bg: '#070b08', a: '#4ade80', b: '#a3e635', ink: '#03180b', heroA: '#102016', heroB: '#070d09', heroC: '#141a08' },
  'spirit-blossom': { bg: '#0e0711', a: '#ff6fb5', b: '#a78bfa', ink: '#2b0620', heroA: '#26112a', heroB: '#120a19', heroC: '#1d102b' },
  'black-city': { bg: '#05080d', a: '#38bdf8', b: '#64748b', ink: '#041522', heroA: '#0d1a29', heroB: '#070c14', heroC: '#10151d' },
  evangelion: { bg: '#0a0710', a: '#a855f7', b: '#22c55e', ink: '#1b0630', heroA: '#1e112e', heroB: '#0d0916', heroC: '#0a1b10' },
  'horizon-zero-dawn': { bg: '#0d0906', a: '#fb923c', b: '#2dd4bf', ink: '#2a1204', heroA: '#26160d', heroB: '#130d09', heroC: '#081d1a' },
  nervozeus: { bg: '#060a11', a: '#60a5fa', b: '#e2e8f0', ink: '#041326', heroA: '#101b2c', heroB: '#080e18', heroC: '#121a24' },
  'ken-kaneki': { bg: '#0c0607', a: '#f43f5e', b: '#fb923c', ink: '#2a0410', heroA: '#261015', heroB: '#13080a', heroC: '#1f1008' },
  miku: { bg: '#041012', a: '#22d3ee', b: '#f472b6', ink: '#031a1e', heroA: '#0a2329', heroB: '#061418', heroC: '#22101e' },
  'date-a-live': { bg: '#0d0608', a: '#ef4444', b: '#fb7185', ink: '#2a0505', heroA: '#261014', heroB: '#13080b', heroC: '#1e0b10' },
  csgo: { bg: '#0b0a08', a: '#f59e0b', b: '#94a3b8', ink: '#261703', heroA: '#211b10', heroB: '#110e09', heroC: '#13171c' },
  'gojo-blue': { bg: '#040a14', a: '#38bdf8', b: '#818cf8', ink: '#041725', heroA: '#0b1e33', heroB: '#060f1c', heroC: '#101332' },
  hisoka: { bg: '#100710', a: '#ec4899', b: '#fbbf24', ink: '#2b0620', heroA: '#261126', heroB: '#140a14', heroC: '#241a08' },
  akame: { bg: '#0c0506', a: '#ef4444', b: '#fb7185', ink: '#2a0407', heroA: '#240f12', heroB: '#12080a', heroC: '#1d0c0e' },
  rem: { bg: '#040a15', a: '#60a5fa', b: '#a5b4fc', ink: '#041426', heroA: '#0d1e36', heroB: '#07101f', heroC: '#10132c' },
  'miku-winter': { bg: '#06101a', a: '#7dd3fc', b: '#f9a8d4', ink: '#041a2b', heroA: '#0f2336', heroB: '#081520', heroC: '#231324' },
  levi: { bg: '#080a0d', a: '#e2e8f0', b: '#38bdf8', ink: '#0a1119', heroA: '#18202b', heroB: '#0c1016', heroC: '#0a1a26' },
  'akane-kurokawa': { bg: '#060a15', a: '#60a5fa', b: '#f472b6', ink: '#041426', heroA: '#101d36', heroB: '#080f1e', heroC: '#211024' },
  stockings: { bg: '#0d0810', a: '#f472b6', b: '#c084fc', ink: '#2a0720', heroA: '#241326', heroB: '#130b16', heroC: '#1c1027' },
  kanna: { bg: '#080c15', a: '#93c5fd', b: '#c4b5fd', ink: '#081a30', heroA: '#14223a', heroB: '#0a1220', heroC: '#17142c' },
  'hollow-knight-art': { bg: '#050b07', a: '#4ade80', b: '#a3e635', ink: '#041a0c', heroA: '#0c2214', heroB: '#06120a', heroC: '#131c07' },
  'hollow-knight-blue': { bg: '#040a12', a: '#38bdf8', b: '#818cf8', ink: '#041725', heroA: '#0b1e33', heroB: '#06101c', heroC: '#10122e' },
  'hu-tao': { bg: '#0e0706', a: '#fb7185', b: '#fb923c', ink: '#2a0810', heroA: '#271017', heroB: '#140a0b', heroC: '#211108' },
  'satoru-gojo': { bg: '#050a13', a: '#7dd3fc', b: '#c4b5fd', ink: '#041a2b', heroA: '#0e1f33', heroB: '#07111e', heroC: '#17132c' },
  dazai: { bg: '#08090d', a: '#818cf8', b: '#e2e8f0', ink: '#0b0c2a', heroA: '#171a2b', heroB: '#0b0c12', heroC: '#14161f' },
  astolfo: { bg: '#0e0812', a: '#f9a8d4', b: '#c4b5fd', ink: '#2a0a20', heroA: '#241428', heroB: '#130c18', heroC: '#1b142c' },
};

export const THEME_PALETTES = Object.fromEntries(
  Object.entries(PALETTE_DEFS).map(([id, def]) => [id, palette(def)])
);

export function buildThemeCss() {
  const blocks = [];
  for (const theme of THEMES) {
    if (theme.id === 'midnight') {
      blocks.push(`html[data-theme="midnight"] { --bg-image: none; }`);
      blocks.push(`.theme-thumb[data-preview="midnight"] { background-image: linear-gradient(140deg, #1d2536 0%, #0b0e14 55%, #1b1630 100%); }`);
      continue;
    }
    const pal = THEME_PALETTES[theme.id] || '';
    const bgUrl = `/theme-bg/${theme.id}.webp`;
    blocks.push(
      `html[data-theme="${theme.id}"] {${pal}\n      --bg-image: url("${bgUrl}");\n    }`
    );
    blocks.push(
      `.theme-thumb[data-preview="${theme.id}"] { background-image: url("${bgUrl}"); }`
    );
  }
  return blocks.join('\n    ');
}

export const THEME_CSS = buildThemeCss();
