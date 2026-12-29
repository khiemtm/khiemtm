import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');
const fontsDir = path.join(__dirname, 'fonts');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const regularFontBuf = await fs.readFile(path.join(fontsDir, 'JetBrainsMono-Regular.ttf'));
const boldFontBuf = await fs.readFile(path.join(fontsDir, 'JetBrainsMono-Bold.ttf'));

// ---------------------------------------------------------------------------
// Load fetched GitHub data (or deterministic sample data if absent)
// ---------------------------------------------------------------------------
let isSampleData = false;
let ghData;
try {
  ghData = JSON.parse(await fs.readFile(dataPath, 'utf8'));
} catch {
  isSampleData = true;
  ghData = buildSampleData(config.username);
}

function buildSampleData(username) {
  const weeks = [];
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 52 * 7);
  let total = 0;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + w * 7 + d);
      if (dt > today) continue;
      const inStreak = w >= 36 && w <= 38;
      const r = rand();
      const count = inStreak ? Math.floor(r * 8) + 2 : r < 0.45 ? 0 : Math.floor(r * 7) + 1;
      total += count;
      const level =
        count === 0 ? 'NONE' : count <= 2 ? 'FIRST_QUARTILE' : count <= 4 ? 'SECOND_QUARTILE' : count <= 6 ? 'THIRD_QUARTILE' : 'FOURTH_QUARTILE';
      days.push({ date: dt.toISOString().slice(0, 10), contributionCount: count, contributionLevel: level });
    }
    weeks.push({ contributionDays: days });
  }
  return {
    username,
    stats: { commits: 428, prs: 24, issues: 15, stars: 19, repos: 11, followers: 12 },
    languages: [
      { name: 'TypeScript', color: '#3178c6', size: 420000 },
      { name: 'JavaScript', color: '#f1e05a', size: 210000 },
      { name: 'Python', color: '#3572A5', size: 150000 },
      { name: 'Rust', color: '#dea584', size: 110000 },
      { name: 'Kotlin', color: '#A97BFF', size: 70000 },
      { name: 'C++', color: '#f34b7d', size: 40000 },
    ],
    calendar: { totalContributions: total, weeks },
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 7);
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function lerpHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]);
}

function build7Shades(palette) {
  const sq = palette.squares; // 5 shades from empty -> full
  return [
    sq[0],
    lerpHex(sq[0], sq[1], 0.55),
    sq[1],
    lerpHex(sq[1], sq[2], 0.55),
    sq[2],
    sq[3],
    sq[4],
  ];
}

function formatNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mi = Math.max(0, Math.min(11, Number(m) - 1));
  return `${months[mi]} ${Number(d)}, ${y}`;
}

function truncate(text, maxLen) {
  const s = String(text || '').trim();
  return s.length > maxLen ? s.slice(0, maxLen - 1).trimEnd() + '…' : s;
}

// Lookup simple-icons by slug
const iconBySlug = new Map();
for (const val of Object.values(simpleIcons)) {
  if (val && typeof val === 'object' && val.slug && val.path) {
    iconBySlug.set(val.slug.toLowerCase(), val);
  }
}

function renderIconPath(slug, x, y, size, color) {
  const key = String(slug || '').toLowerCase();
  const si = iconBySlug.get(key);
  if (si) {
    const scale = (size / 24).toFixed(4);
    return `<g transform="translate(${x},${y}) scale(${scale})"><path d="${si.path}" fill="${color}"/></g>`;
  }
  // Clean line-art fallback icons when simple-icons doesn't have the logo
  const scale = (size / 24).toFixed(4);
  const fallbacks = {
    globe: `<circle cx="12" cy="12" r="9.5" fill="none" stroke="${color}" stroke-width="2"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5" fill="none" stroke="${color}" stroke-width="1.8"/><line x1="2.5" y1="12" x2="21.5" y2="12" stroke="${color}" stroke-width="1.8"/>`,
    mail: `<rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="none" stroke="${color}" stroke-width="2"/><path d="M3.5 6.5 L12 13 L20.5 6.5" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="${color}" stroke-width="2"/><circle cx="8" cy="8.5" r="1.3" fill="${color}"/><line x1="8" y1="11.5" x2="8" y2="17" stroke="${color}" stroke-width="2" stroke-linecap="round"/><path d="M12 17 V11.5 M12 13.5 C12 11.8 16.5 11.5 16.5 14 V17" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`,
    default: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="${color}" stroke-width="2"/><path d="M8.5 9.5 L12 12 L8.5 14.5 M13 14.5 H16" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  };
  return `<g transform="translate(${x},${y}) scale(${scale})">${fallbacks[key] || fallbacks.default}</g>`;
}

// ---------------------------------------------------------------------------
// Font subsetting (JetBrains Mono Regular & Bold as WOFF2 base64 per card)
// ---------------------------------------------------------------------------
async function buildFontCss(textContent) {
  const unique = Array.from(new Set(String(textContent || '') + ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.-_:/()[]@')).join('');
  const [regSub, boldSub] = await Promise.all([
    subsetFont(regularFontBuf, unique, { targetFormat: 'woff2' }),
    subsetFont(boldFontBuf, unique, { targetFormat: 'woff2' }),
  ]);
  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-weight: 400;
  font-style: normal;
  src: url('data:font/woff2;base64,${regSub.toString('base64')}') format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-weight: 700;
  font-style: normal;
  src: url('data:font/woff2;base64,${boldSub.toString('base64')}') format('woff2');
}`;
}

function wrapSvg({ width, height, palette, fontCss, extraCss = '', body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
  <style>
    ${fontCss}
    svg { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
    }
  </style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${palette.card}" stroke="${palette.border}" stroke-width="2"/>
  ${body}
</svg>
`;
}

// ---------------------------------------------------------------------------
// 5x7 Pixel Font (A-Z, 0-9, space, dash, dot)
// ---------------------------------------------------------------------------
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
};

// ---------------------------------------------------------------------------
// Load & process face portrait into 40x40 grayscale + background mask
// ---------------------------------------------------------------------------
async function loadPortraitGrid() {
  const photoAbs = path.resolve(rootDir, config.photo || 'profile/avatar.jpg');
  const { data, info } = await sharp(photoAbs)
    .resize(40, 40, { fit: 'cover', position: sharp.strategy.attention })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample border pixels to detect plain background color
  const borderSamples = [];
  for (let i = 0; i < 40; i++) {
    for (const [x, y] of [
      [i, 0],
      [i, 39],
      [0, i],
      [39, i],
    ]) {
      const idx = (y * 40 + x) * info.channels;
      borderSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }
  const avgBg = [0, 1, 2].map((c) => borderSamples.reduce((s, p) => s + p[c], 0) / borderSamples.length);

  // Build 40x40 brightness matrix (0 = darkest, 1 = brightest, null = plain background)
  const cells = [];
  for (let y = 0; y < 40; y++) {
    const row = [];
    for (let x = 0; x < 40; x++) {
      const idx = (y * 40 + x) * info.channels;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      const distBg = Math.hypot(r - avgBg[0], g - avgBg[1], b - avgBg[2]);
      const edgeBias = Math.hypot((x - 19.5) / 20, (y - 19.5) / 20);
      if (a < 40 || (distBg < 30 && edgeBias > 0.72)) {
        row.push(null);
      } else {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        row.push(lum);
      }
    }
    cells.push(row);
  }
  return cells;
}

const portraitGrid = await loadPortraitGrid();

// ---------------------------------------------------------------------------
// 1. HEADER CARD (1280 x 420)
// ---------------------------------------------------------------------------
async function renderHeader(mode, palette) {
  const shades7 = build7Shades(palette);
  const isDark = mode === 'dark';

  // Left: 40x40 portrait grid (x=36, y=30, cell=9px -> 360x360)
  const portraitRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const lum = portraitGrid[y][x];
      const px = 36 + x * 9;
      const py = 30 + y * 9;
      const delay = ((x + y) * 0.018).toFixed(3);
      if (lum === null) {
        portraitRects.push(
          `<rect x="${px}" y="${py}" width="7.2" height="7.2" rx="1.6" fill="${shades7[0]}" opacity="0.65"/>`
        );
      } else {
        // Flip shade mapping between light & dark so the face always reads naturally
        const shadeIdx = isDark
          ? Math.max(1, Math.min(6, Math.round(lum * 5) + 1))
          : Math.max(1, Math.min(6, Math.round((1 - lum) * 5) + 1));
        portraitRects.push(
          `<rect class="p-sq" style="animation-delay:${delay}s" x="${px}" y="${py}" width="7.2" height="7.2" rx="1.6" fill="${shades7[shadeIdx]}"/>`
        );
      }
    }
  }

  // Right: Name in 5x7 pixel font on a 42x11 contribution square grid
  const shortName = String(config.shortName || config.username || 'DEV')
    .toUpperCase()
    .slice(0, 8);
  const glyphs = shortName.split('').map((ch) => PIXEL_FONT[ch] || PIXEL_FONT[' ']);
  const totalNameCols = glyphs.reduce((sum, g) => sum + g[0].length, 0) + Math.max(0, glyphs.length - 1);
  const gridCols = Math.max(38, totalNameCols + 4);
  const gridRows = 11;
  const startCol = Math.floor((gridCols - totalNameCols) / 2);
  const startRow = 2;

  const nameMask = new Set();
  let curCol = startCol;
  for (const g of glyphs) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < g[r].length; c++) {
        if (g[r][c] === '1') nameMask.add(`${curCol + c},${startRow + r}`);
      }
    }
    curCol += g[0].length + 1;
  }

  const gridX = 436;
  const gridY = 48;
  const cellStep = Math.floor(804 / gridCols);
  const cellSize = Math.max(11, cellStep - 4);
  const nameRects = [];

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const rx = gridX + c * cellStep;
      const ry = gridY + r * cellStep;
      const isLetter = nameMask.has(`${c},${r}`);
      // Deterministic pseudo-random base contribution shade
      const h = ((c * 37 + r * 91 + 17) % 13);
      const baseLevel = h < 5 ? 0 : h < 9 ? 1 : h < 12 ? 2 : 3;
      const baseFill = palette.squares[baseLevel];

      if (isLetter) {
        const delay = (0.35 + c * 0.045).toFixed(3);
        nameRects.push(
          `<rect x="${rx}" y="${ry}" width="${cellSize}" height="${cellSize}" rx="3" fill="${baseFill}" opacity="0.55"/>` +
            `<rect class="n-sq" style="animation-delay:${delay}s" x="${rx}" y="${ry}" width="${cellSize}" height="${cellSize}" rx="3" fill="${palette.squares[4]}"/>`
        );
      } else {
        nameRects.push(
          `<rect class="bg-sq" x="${rx}" y="${ry}" width="${cellSize}" height="${cellSize}" rx="3" fill="${baseFill}"/>`
        );
      }
    }
  }

  const textUsed = `${shortName} ${config.fullName} @${config.username} ${config.role} ${config.location}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes portraitLoop {
      0% { opacity: 0; transform: scale(0.35); }
      7% { opacity: 1; transform: scale(1); }
      88% { opacity: 1; transform: scale(1); }
      95% { opacity: 0; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes nameReveal {
      0%, 8% { opacity: 0; transform: scale(0.4); }
      15% { opacity: 1; transform: scale(1); }
      88% { opacity: 1; transform: scale(1); }
      95% { opacity: 0; transform: scale(0.4); }
      100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes bgDim {
      0%, 10% { opacity: 0.9; }
      20%, 86% { opacity: 0.34; }
      96%, 100% { opacity: 0.9; }
    }
    @keyframes sheenSweep {
      0%, 26% { transform: translateX(-260px); opacity: 0; }
      32% { opacity: 0.45; }
      48% { transform: translateX(920px); opacity: 0; }
      100% { transform: translateX(920px); opacity: 0; }
    }
    .p-sq { transform-box: fill-box; transform-origin: center; animation: portraitLoop 12s cubic-bezier(.22,1,.36,1) infinite both; }
    .n-sq { transform-box: fill-box; transform-origin: center; animation: nameReveal 12s cubic-bezier(.22,1,.36,1) infinite both; }
    .bg-sq { animation: bgDim 12s ease-in-out infinite both; }
    .sheen { animation: sheenSweep 12s ease-in-out infinite; }
  `;

  const gridW = gridCols * cellStep;
  const gridH = gridRows * cellStep;

  const body = `
  <defs>
    <clipPath id="name-clip">
      <rect x="${gridX}" y="${gridY}" width="${gridW}" height="${gridH}" rx="8"/>
    </clipPath>
    <linearGradient id="sheen-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Left 40x40 Portrait Frame -->
  <rect x="28" y="22" width="376" height="376" rx="12" fill="${palette.squares[0]}" fill-opacity="0.35" stroke="${palette.border}" stroke-width="1.5"/>
  <g>${portraitRects.join('')}</g>

  <!-- Right Pixel Name on Contribution Grid -->
  <g>${nameRects.join('')}</g>
  <g clip-path="url(#name-clip)">
    <rect class="sheen" x="${gridX}" y="${gridY}" width="180" height="${gridH}" fill="url(#sheen-grad)"/>
  </g>

  <!-- Role & Location Underneath -->
  <g transform="translate(${gridX}, ${gridY + gridH + 34})">
    <text x="0" y="0" font-size="18" font-weight="700" fill="${palette.text}">${esc(config.fullName)} <tspan fill="${palette.secondary}" font-weight="400">@${esc(config.username)}</tspan></text>
    <text x="0" y="30" font-size="15.5" font-weight="400" fill="${palette.text}">${esc(truncate(config.role, 76))}</text>
    <g transform="translate(0, 50)">
      <rect x="0" y="2" width="11" height="11" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="20" y="12" font-size="13.5" font-weight="700" fill="${palette.secondary}">${esc(config.location)}</text>
    </g>
  </g>
  `;

  return wrapSvg({ width: 1280, height: 420, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 2. ABOUT CARD — git log --graph (1280 x 272)
// ---------------------------------------------------------------------------
async function renderAbout(mode, palette) {
  const commits = (config.about || []).slice(0, 5);
  const rowH = 44;
  const startY = 82;
  const height = startY + commits.length * rowH + 24;
  const lineH = Math.max(20, (commits.length - 1) * rowH);

  const rowsSvg = commits
    .map((c, idx) => {
      const y = startY + idx * rowH;
      const hash = shortHash(`${c.date}:${c.message}`);
      const delay = (0.25 + idx * 0.28).toFixed(2);
      const isHead = idx === 0;
      const headTag = isHead
        ? `<tspan fill="${palette.squares[3]}" font-weight="700"> (HEAD -&gt; main)</tspan>`
        : '';
      return `
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect x="40" y="${y - 10}" width="12" height="12" rx="3" fill="${isHead ? palette.squares[3] : palette.squares[2]}" stroke="${palette.card}" stroke-width="2"/>
        <text x="70" y="${y}" font-size="14" font-weight="700" fill="${palette.squares[3]}">${hash}</text>
        <text x="148" y="${y}" font-size="14" font-weight="400" fill="${palette.text}">${esc(truncate(c.message, 68))}${headTag}</text>
        <text x="1238" y="${y}" text-anchor="end" font-size="13" font-weight="400" fill="${palette.secondary}">${esc(c.date)}</text>
      </g>`;
    })
    .join('');

  const textUsed = `$ git log --graph --oneline (HEAD -> main) ` + commits.map((c) => `${c.date} ${c.message} ${shortHash(`${c.date}:${c.message}`)}`).join(' ');
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes drawBranch {
      0% { stroke-dashoffset: ${lineH}; }
      18%, 88% { stroke-dashoffset: 0; }
      95%, 100% { stroke-dashoffset: ${lineH}; }
    }
    @keyframes commitIn {
      0% { opacity: 0; transform: translateX(-10px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      95%, 100% { opacity: 0; transform: translateX(-6px); }
    }
    .branch-line { stroke-dasharray: ${lineH}; animation: drawBranch 12s ease-out infinite both; }
    .commit-row { animation: commitIn 12s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  <g transform="translate(36, 38)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="14" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline</text>
  </g>
  <line x1="36" y1="52" x2="1244" y2="52" stroke="${palette.border}" stroke-width="1"/>
  <line class="branch-line" x1="46" y1="${startY - 4}" x2="46" y2="${startY - 4 + lineH}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"/>
  ${rowsSvg}
  `;

  return wrapSvg({ width: 1280, height, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 3. STACK CARD — 8 square tiles per row, flipping in one by one (1280 x 304)
// ---------------------------------------------------------------------------
async function renderStack(mode, palette) {
  const stack = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.ceil(stack.length / cols);
  const tileW = 136;
  const tileH = 104;
  const gap = 16;
  const startX = 40;
  const startY = 66;
  const height = startY + rows * tileH + Math.max(0, rows - 1) * gap + 28;

  const tilesSvg = stack
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (tileW + gap);
      const y = startY + row * (tileH + gap);
      const delay = (0.1 + idx * 0.08).toFixed(2);
      const iconColor = palette.squares[3];
      return `
      <g class="tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.5"/>
        <rect x="${x + tileW - 18}" y="${y + 10}" width="8" height="8" rx="2" fill="${palette.squares[2]}"/>
        ${renderIconPath(item.icon, x + tileW / 2 - 18, y + 20, 36, iconColor)}
        <text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${palette.text}">${esc(truncate(item.name, 13))}</text>
      </g>`;
    })
    .join('');

  const textUsed = 'STACK TOOLS ' + stack.map((s) => s.name).join(' ');
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes tileFlip {
      0% { opacity: 0; transform: scaleX(0.08) scaleY(0.92); }
      9%, 88% { opacity: 1; transform: scaleX(1) scaleY(1); }
      95%, 100% { opacity: 0; transform: scaleX(0.08) scaleY(0.92); }
    }
    .tile { transform-box: fill-box; transform-origin: center; animation: tileFlip 12s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  <g transform="translate(40, 38)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="14" font-weight="700" fill="${palette.secondary}">STACK</text>
  </g>
  ${tilesSvg}
  `;

  return wrapSvg({ width: 1280, height, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 4. STATS CARD — Half width (630 x 340), log-scale stacked square towers
// ---------------------------------------------------------------------------
async function renderStats(mode, palette) {
  const s = ghData.stats || {};
  const metrics = [
    { label: 'COMMITS', val: s.commits || 0 },
    { label: 'PRS', val: s.prs || 0 },
    { label: 'ISSUES', val: s.issues || 0 },
    { label: 'STARS', val: s.stars || 0 },
    { label: 'REPOS', val: s.repos || 0 },
  ];

  const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(m.val + 1)));
  const maxBlocks = 10;
  const blockW = 44;
  const blockH = 14;
  const blockGap = 5;
  const baseBottomY = 278;
  const colSpacing = 112;
  const startX = 68;

  const towersSvg = metrics
    .map((m, ci) => {
      const cx = startX + ci * colSpacing;
      const blocks = m.val <= 0 ? 1 : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.val + 1) / maxLog) * maxBlocks)));
      const rects = [];
      for (let b = 0; b < blocks; b++) {
        const by = baseBottomY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((b + 1) / maxBlocks) * 4)));
        const fill = m.val === 0 ? palette.squares[0] : palette.squares[shadeIdx];
        const delay = (0.15 + ci * 0.14 + b * 0.06).toFixed(2);
        rects.push(
          `<rect class="drop-sq" style="animation-delay:${delay}s" x="${cx - blockW / 2}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${fill}"/>`
        );
      }
      const topY = baseBottomY - blocks * (blockH + blockGap) - 12;
      const valDelay = (0.15 + ci * 0.14 + blocks * 0.06).toFixed(2);
      return `
      ${rects.join('')}
      <text class="val-in" style="animation-delay:${valDelay}s" x="${cx}" y="${topY}" text-anchor="middle" font-size="16" font-weight="700" fill="${palette.text}">${formatNum(m.val)}</text>
      <text x="${cx}" y="304" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.secondary}">${m.label}</text>
      `;
    })
    .join('');

  const sampleBadge = isSampleData
    ? `<text x="594" y="37" text-anchor="end" font-size="11" font-weight="400" fill="${palette.secondary}">Sample data</text>`
    : `<text x="594" y="37" text-anchor="end" font-size="11" font-weight="400" fill="${palette.secondary}">log scale</text>`;

  const textUsed = `STATS Sample data log scale COMMITS PRS ISSUES STARS REPOS ${metrics.map((m) => formatNum(m.val)).join(' ')}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes dropIn {
      0% { opacity: 0; transform: translateY(-28px) scale(0.8); }
      9%, 88% { opacity: 1; transform: translateY(0) scale(1); }
      95%, 100% { opacity: 0; transform: translateY(-10px) scale(0.85); }
    }
    @keyframes fadeNum {
      0% { opacity: 0; }
      10%, 88% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
    .drop-sq { transform-box: fill-box; transform-origin: center; animation: dropIn 11s cubic-bezier(.22,1,.36,1) infinite both; }
    .val-in { animation: fadeNum 11s ease-out infinite both; }
  `;

  const body = `
  <g transform="translate(36, 38)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="14" font-weight="700" fill="${palette.secondary}">STATS</text>
  </g>
  ${sampleBadge}
  <line x1="36" y1="282" x2="594" y2="282" stroke="${palette.border}" stroke-width="1.5"/>
  ${towersSvg}
  `;

  return wrapSvg({ width: 630, height: 340, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 5. LANGUAGES CARD — Half width (630 x 340), 10x10 grid (1 square = 1%)
// ---------------------------------------------------------------------------
async function renderLanguages(mode, palette) {
  const rawLangs = (ghData.languages || []).filter((l) => l.size > 0);
  const totalBytes = rawLangs.reduce((s, l) => s + l.size, 0) || 1;
  const top = rawLangs.slice(0, 5);
  const otherSize = rawLangs.slice(5).reduce((s, l) => s + l.size, 0);
  if (otherSize > 0) top.push({ name: 'Other', size: otherSize });

  // Compute integer percentages summing to exactly 100
  const items = top.map((l) => ({
    name: l.name,
    exact: (l.size / totalBytes) * 100,
    pct: Math.floor((l.size / totalBytes) * 100),
  }));
  let rem = 100 - items.reduce((s, it) => s + it.pct, 0);
  const byFrac = [...items].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct));
  for (let i = 0; i < rem && i < byFrac.length; i++) byFrac[i].pct++;

  // Distinct shades built from the card's square palette (from darkest to lightest)
  const langShades = [
    palette.squares[4],
    palette.squares[3],
    palette.squares[2],
    palette.squares[1],
    lerpHex(palette.squares[1], palette.squares[0], 0.45),
    palette.squares[0],
  ];

  const cells = [];
  items.forEach((it, idx) => {
    const color = langShades[idx % langShades.length];
    for (let k = 0; k < it.pct; k++) cells.push(color);
  });
  while (cells.length < 100) cells.push(palette.squares[0]);

  const gridX = 38;
  const gridY = 66;
  const step = 24;
  const size = 19;
  const gridRects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * step;
    const y = gridY + r * step;
    const delay = (0.08 + i * 0.022).toFixed(3);
    gridRects.push(
      `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${palette.squares[0]}" opacity="0.4"/>` +
        `<rect class="lang-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${cells[i]}"/>`
    );
  }

  const legendSvg = items
    .map((it, idx) => {
      const y = 84 + idx * 38;
      const color = langShades[idx % langShades.length];
      return `
      <g transform="translate(308, ${y})">
        <rect x="0" y="-12" width="14" height="14" rx="3.5" fill="${color}" stroke="${palette.border}" stroke-width="0.8"/>
        <text x="24" y="0" font-size="13.5" font-weight="700" fill="${palette.text}">${esc(truncate(it.name, 14))}</text>
        <text x="284" y="0" text-anchor="end" font-size="13.5" font-weight="700" fill="${palette.secondary}">${it.pct}%</text>
      </g>`;
    })
    .join('');

  const sampleBadge = isSampleData
    ? `<text x="594" y="37" text-anchor="end" font-size="11" font-weight="400" fill="${palette.secondary}">Sample data</text>`
    : `<text x="594" y="37" text-anchor="end" font-size="11" font-weight="400" fill="${palette.secondary}">1 square = 1%</text>`;

  const textUsed = `LANGUAGES Sample data 1 square = 1% ${items.map((i) => `${i.name} ${i.pct}%`).join(' ')}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes fillSq {
      0% { opacity: 0; transform: scale(0.3); }
      7%, 88% { opacity: 1; transform: scale(1); }
      95%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .lang-sq { transform-box: fill-box; transform-origin: center; animation: fillSq 12s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  <g transform="translate(36, 38)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="14" font-weight="700" fill="${palette.secondary}">LANGUAGES</text>
  </g>
  ${sampleBadge}
  ${gridRects.join('')}
  ${legendSvg}
  `;

  return wrapSvg({ width: 630, height: 340, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 6. STREAK CARD — Full-year graph + longest streak spotlight (1280 x 290)
// ---------------------------------------------------------------------------
function computeStreaks(calendar) {
  const days = [];
  for (const w of calendar?.weeks || []) {
    for (const d of w.contributionDays || []) days.push(d);
  }
  let longest = { len: 0, start: '', end: '', dates: new Set() };
  let curLen = 0;
  let curStart = '';
  let curDates = [];

  for (const d of days) {
    if ((d.contributionCount || 0) > 0) {
      if (curLen === 0) curStart = d.date;
      curLen++;
      curDates.push(d.date);
      if (curLen >= longest.len) {
        longest = { len: curLen, start: curStart, end: d.date, dates: new Set(curDates) };
      }
    } else {
      curLen = 0;
      curDates = [];
    }
  }

  // Current streak (allowing today to be 0 if yesterday was active)
  let active = { len: 0, start: '', end: '' };
  let i = days.length - 1;
  if (i >= 0 && (days[i].contributionCount || 0) === 0) i--;
  if (i >= 0 && (days[i].contributionCount || 0) > 0) {
    active.end = days[i].date;
    while (i >= 0 && (days[i].contributionCount || 0) > 0) {
      active.start = days[i].date;
      active.len++;
      i--;
    }
  }

  return {
    total: calendar?.totalContributions || 0,
    firstDate: days[0]?.date || '',
    lastDate: days[days.length - 1]?.date || '',
    longest,
    current: active,
  };
}

async function renderStreak(mode, palette) {
  const cal = ghData.calendar || { totalContributions: 0, weeks: [] };
  const streak = computeStreaks(cal);
  const weeks = (cal.weeks || []).slice(-53);
  const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

  const gx = 38;
  const gy = 86;
  const step = 16;
  const sz = 12.5;
  const longestOrder = new Map();
  let lIdx = 0;
  for (const w of weeks) {
    for (const d of w.contributionDays || []) {
      if (streak.longest.dates.has(d.date)) {
        longestOrder.set(d.date, lIdx++);
      }
    }
  }

  const graphRects = [];
  weeks.forEach((w, wi) => {
    (w.contributionDays || []).forEach((d, di) => {
      const x = gx + wi * step;
      const y = gy + di * step;
      const lv = levelMap[d.contributionLevel] ?? (d.contributionCount > 0 ? 2 : 0);
      const isLong = longestOrder.has(d.date);
      if (isLong) {
        const ord = longestOrder.get(d.date);
        const delay = (0.7 + ord * 0.08).toFixed(2);
        graphRects.push(
          `<rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="2.8" fill="${palette.squares[Math.max(1, lv)]}" opacity="0.45"/>` +
            `<rect class="streak-lit" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sz}" height="${sz}" rx="2.8" fill="${palette.squares[4]}"/>`
        );
      } else {
        const delay = (wi * 0.014).toFixed(3);
        graphRects.push(
          `<rect class="cal-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sz}" height="${sz}" rx="2.8" fill="${palette.squares[lv]}"/>`
        );
      }
    });
  });

  const panelX = 924;
  const totalRange = streak.firstDate && streak.lastDate ? `${formatShortDate(streak.firstDate)} – ${formatShortDate(streak.lastDate)}` : 'Past 12 months';
  const curRange = streak.current.len > 0 ? `${formatShortDate(streak.current.start)} – ${formatShortDate(streak.current.end)}` : 'No active streak';
  const longRange = streak.longest.len > 0 ? `${formatShortDate(streak.longest.start)} – ${formatShortDate(streak.longest.end)}` : '—';

  const sampleBadge = isSampleData
    ? `<text x="1240" y="37" text-anchor="end" font-size="11" font-weight="400" fill="${palette.secondary}">Sample data</text>`
    : '';

  const textUsed = `CONTRIBUTIONS & STREAK Sample data TOTAL CURRENT STREAK LONGEST STREAK days ${formatNum(streak.total)} ${streak.current.len} ${streak.longest.len} ${totalRange} ${curRange} ${longRange}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes calIn {
      0% { opacity: 0; }
      8%, 88% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
    @keyframes streakLit {
      0%, 10% { opacity: 0; transform: scale(0.5); }
      18%, 88% { opacity: 1; transform: scale(1.06); }
      95%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .cal-sq { animation: calIn 13s ease-out infinite both; }
    .streak-lit { transform-box: fill-box; transform-origin: center; animation: streakLit 13s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  <g transform="translate(38, 38)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="14" font-weight="700" fill="${palette.secondary}">CONTRIBUTIONS &amp; STREAK</text>
  </g>
  ${sampleBadge}

  <!-- Full-year contribution graph -->
  ${graphRects.join('')}

  <!-- Legend below graph -->
  <g transform="translate(38, 226)">
    <text x="0" y="10" font-size="11" fill="${palette.secondary}">Less</text>
    ${palette.squares.map((c, i) => `<rect x="${38 + i * 16}" y="0" width="12" height="12" rx="2.5" fill="${c}"/>`).join('')}
    <text x="124" y="10" font-size="11" fill="${palette.secondary}">More</text>
    <rect x="190" y="0" width="12" height="12" rx="2.5" fill="${palette.squares[4]}"/>
    <text x="208" y="10" font-size="11" font-weight="700" fill="${palette.secondary}">Longest streak highlight</text>
  </g>

  <!-- Right Streak Summary Panel -->
  <line x1="900" y1="62" x2="900" y2="254" stroke="${palette.border}" stroke-width="1.5"/>
  <g transform="translate(${panelX}, 84)">
    <text x="0" y="0" font-size="11.5" font-weight="700" fill="${palette.secondary}">TOTAL CONTRIBUTIONS</text>
    <text x="0" y="28" font-size="26" font-weight="700" fill="${palette.text}">${formatNum(streak.total)}</text>
    <text x="0" y="46" font-size="11" fill="${palette.secondary}">${esc(totalRange)}</text>

    <text x="0" y="84" font-size="11.5" font-weight="700" fill="${palette.secondary}">CURRENT STREAK</text>
    <text x="0" y="110" font-size="22" font-weight="700" fill="${palette.squares[3]}">${streak.current.len} days</text>
    <text x="0" y="126" font-size="11" fill="${palette.secondary}">${esc(curRange)}</text>

    <text x="0" y="160" font-size="11.5" font-weight="700" fill="${palette.secondary}">LONGEST STREAK</text>
    <text x="0" y="186" font-size="22" font-weight="700" fill="${palette.squares[4]}">${streak.longest.len} days</text>
    <text x="0" y="202" font-size="11" fill="${palette.secondary}">${esc(longRange)}</text>
  </g>
  `;

  return wrapSvg({ width: 1280, height: 296, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 7. PROJECTS HEADING (1280 x 72) + 4 HALF-WIDTH PROJECT CARDS (630 x 196)
// ---------------------------------------------------------------------------
async function renderProjectsHeading(mode, palette) {
  const fontCss = await buildFontCss('PROJECTS FEATURED REPOSITORIES');
  const squares = Array.from({ length: 8 }, (_, i) => {
    const delay = (i * 0.08).toFixed(2);
    return `<rect class="h-sq" style="animation-delay:${delay}s" x="${1096 + i * 18}" y="30" width="12" height="12" rx="3" fill="${palette.squares[(i % 4) + 1]}"/>`;
  }).join('');
  const extraCss = `
    @keyframes popSq {
      0% { opacity: 0; transform: scale(0.3); }
      10%, 88% { opacity: 1; transform: scale(1); }
      95%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .h-sq { transform-box: fill-box; transform-origin: center; animation: popSq 11s ease-out infinite both; }
  `;
  const body = `
  <g transform="translate(38, 42)">
    <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="22" y="-1" font-size="15" font-weight="700" fill="${palette.text}">PROJECTS</text>
    <text x="116" y="-1" font-size="13" fill="${palette.secondary}">FEATURED REPOSITORIES</text>
  </g>
  ${squares}
  `;
  return wrapSvg({ width: 1280, height: 72, palette, fontCss, extraCss, body });
}

const LANG_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#EAB308',
  Python: '#3572A5',
  Rust: '#EA580C',
  Kotlin: '#A97BFF',
  'C++': '#F34B7D',
};

async function renderProjectCard(project, index, mode, palette) {
  const tags = (project.tags || []).slice(0, 3);
  const langColor = LANG_COLORS[project.language] || palette.squares[3];
  const delayBase = (0.1 + index * 0.14).toFixed(2);

  // Decorative 4x2 square corner grid
  const cornerSquares = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const lv = (index + r * 2 + c) % 4 + 1;
      const d = (0.15 + (r * 4 + c) * 0.06).toFixed(2);
      cornerSquares.push(
        `<rect class="p-dot" style="animation-delay:${d}s" x="${536 + c * 15}" y="${28 + r * 15}" width="10" height="10" rx="2.5" fill="${palette.squares[lv]}"/>`
      );
    }
  }

  // Wrap description into max 2 lines
  const words = String(project.description || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 52 && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);

  let tagX = 164;
  const tagsSvg = tags
    .map((tg) => {
      const w = Math.max(54, tg.length * 8.2 + 20);
      const out = `<g transform="translate(${tagX}, 144)">
        <rect x="0" y="0" width="${w.toFixed(0)}" height="24" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <text x="${(w / 2).toFixed(1)}" y="16" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.secondary}">${esc(tg)}</text>
      </g>`;
      tagX += w + 10;
      return out;
    })
    .join('');

  const textUsed = `${project.name} ${project.description} ${project.language} ${tags.join(' ')}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes cardPop {
      0% { opacity: 0; transform: translateY(8px); }
      10%, 88% { opacity: 1; transform: translateY(0); }
      95%, 100% { opacity: 0; transform: translateY(4px); }
    }
    .p-dot { transform-box: fill-box; transform-origin: center; animation: cardPop 12s cubic-bezier(.22,1,.36,1) infinite both; }
    .p-body { animation: cardPop 12s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  ${cornerSquares.join('')}
  <g class="p-body" style="animation-delay:${delayBase}s">
    <rect x="30" y="30" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="52" y="42" font-size="18" font-weight="700" fill="${palette.text}">${esc(truncate(project.name, 30))}</text>
    <text x="30" y="82" font-size="13.5" fill="${palette.secondary}">${esc(lines[0] || '')}</text>
    ${lines[1] ? `<text x="30" y="104" font-size="13.5" fill="${palette.secondary}">${esc(truncate(lines[1], 52))}</text>` : ''}
    <line x1="30" y1="128" x2="600" y2="128" stroke="${palette.border}" stroke-width="1"/>
    <rect x="30" y="150" width="12" height="12" rx="3" fill="${langColor}"/>
    <text x="50" y="161" font-size="13" font-weight="700" fill="${palette.text}">${esc(project.language || 'Code')}</text>
    ${tagsSvg}
  </g>
  `;

  return wrapSvg({ width: 630, height: 196, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 8. LINK BUTTON CARDS (300 x 92 each, 4 cards)
// ---------------------------------------------------------------------------
async function renderLinkCard(link, index, mode, palette) {
  const delay = (0.1 + index * 0.12).toFixed(2);
  const textUsed = `${link.name} ${link.handle || ''}`;
  const fontCss = await buildFontCss(textUsed);
  const extraCss = `
    @keyframes btnIn {
      0% { opacity: 0; transform: scale(0.88); }
      10%, 88% { opacity: 1; transform: scale(1); }
      95%, 100% { opacity: 0; transform: scale(0.9); }
    }
    .btn-wrap { transform-box: fill-box; transform-origin: center; animation: btnIn 11s cubic-bezier(.22,1,.36,1) infinite both; }
  `;

  const body = `
  <g class="btn-wrap" style="animation-delay:${delay}s">
    <rect x="20" y="20" width="52" height="52" rx="11" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.2"/>
    ${renderIconPath(link.icon, 32, 32, 28, palette.squares[3])}
    <text x="86" y="42" font-size="16" font-weight="700" fill="${palette.text}">${esc(link.name)}</text>
    <text x="86" y="64" font-size="12" fill="${palette.secondary}">${esc(truncate(link.handle || '', 20))}</text>
    <rect x="266" y="38" width="12" height="12" rx="3" fill="${palette.squares[2]}"/>
  </g>
  `;

  return wrapSvg({ width: 300, height: 92, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// 9. FOOTER CARD — "git push origin main", bar of squares, "Everything up-to-date" (1280 x 112)
// ---------------------------------------------------------------------------
async function renderFooter(mode, palette) {
  const blocks = 36;
  const startX = 330;
  const step = 18;
  const barRects = [];
  for (let i = 0; i < blocks; i++) {
    const delay = (0.2 + i * 0.055).toFixed(3);
    const shade = palette.squares[Math.min(4, Math.max(1, Math.ceil(((i + 1) / blocks) * 4)))];
    barRects.push(
      `<rect x="${startX + i * step}" y="48" width="13" height="16" rx="3" fill="${palette.squares[0]}"/>` +
        `<rect class="f-sq" style="animation-delay:${delay}s" x="${startX + i * step}" y="48" width="13" height="16" rx="3" fill="${shade}"/>`
    );
  }

  const fontCss = await buildFontCss('$ git push origin main Everything up-to-date');
  const extraCss = `
    @keyframes barFill {
      0% { opacity: 0; transform: scale(0.4); }
      7%, 88% { opacity: 1; transform: scale(1); }
      95%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes statusShow {
      0%, 22% { opacity: 0; transform: translateX(-6px); }
      30%, 88% { opacity: 1; transform: translateX(0); }
      95%, 100% { opacity: 0; transform: translateX(-6px); }
    }
    .f-sq { transform-box: fill-box; transform-origin: center; animation: barFill 11s cubic-bezier(.22,1,.36,1) infinite both; }
    .f-done { animation: statusShow 11s ease-out infinite both; }
  `;

  const body = `
  <rect x="38" y="50" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="60" y="61" font-size="16" font-weight="700" fill="${palette.text}">$ git push origin main</text>
  ${barRects.join('')}
  <text class="f-done" x="1240" y="61" text-anchor="end" font-size="15" font-weight="700" fill="${palette.squares[3]}">Everything up-to-date</text>
  `;

  return wrapSvg({ width: 1280, height: 112, palette, fontCss, extraCss, body });
}

// ---------------------------------------------------------------------------
// Generate all Light & Dark SVGs
// ---------------------------------------------------------------------------
await fs.mkdir(cardsDir, { recursive: true });

const cardJobs = [
  ['header', (m, p) => renderHeader(m, p)],
  ['about', (m, p) => renderAbout(m, p)],
  ['stack', (m, p) => renderStack(m, p)],
  ['stats', (m, p) => renderStats(m, p)],
  ['languages', (m, p) => renderLanguages(m, p)],
  ['streak', (m, p) => renderStreak(m, p)],
  ['projects-heading', (m, p) => renderProjectsHeading(m, p)],
  ...(config.projects || []).slice(0, 4).map((proj, idx) => [`project-${idx}`, (m, p) => renderProjectCard(proj, idx, m, p)]),
  ...(config.links || []).slice(0, 4).map((lnk, idx) => [`link-${idx}`, (m, p) => renderLinkCard(lnk, idx, m, p)]),
  ['footer', (m, p) => renderFooter(m, p)],
];

let written = 0;
for (const [name, fn] of cardJobs) {
  for (const mode of ['light', 'dark']) {
    const palette = config.colors[mode];
    const svg = await fn(mode, palette);
    const out = path.join(cardsDir, `${name}-${mode}.svg`);
    await fs.writeFile(out, svg, 'utf8');
    written++;
  }
}

// ---------------------------------------------------------------------------
// Generate README.md using <picture> + prefers-color-scheme
// ---------------------------------------------------------------------------
function pictureTag(name, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}"></picture>`;
}

const projects = (config.projects || []).slice(0, 4);
const links = (config.links || []).slice(0, 4);

const projectRow1 = projects
  .slice(0, 2)
  .map((p, i) => `<a href="${esc(p.url)}">${pictureTag(`project-${i}`, `${p.name} — ${p.description}`, '49%')}</a>`)
  .join('&nbsp;');

const projectRow2 = projects
  .slice(2, 4)
  .map((p, i) => `<a href="${esc(p.url)}">${pictureTag(`project-${i + 2}`, `${p.name} — ${p.description}`, '49%')}</a>`)
  .join('&nbsp;');

const linksRow = links
  .map((l, i) => `<a href="${esc(l.url)}">${pictureTag(`link-${i}`, `${l.name} (${l.handle})`, '23%')}</a>`)
  .join('&nbsp;');

const readme = `<p align="center">
  ${pictureTag('header', `${config.fullName} (@${config.username}) — ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', `About ${config.fullName} as git log`, '100%')}
</p>

<p align="center">
  ${pictureTag('stack', `Tech stack of ${config.fullName}`, '100%')}
</p>

<p align="center">
  ${pictureTag('stats', `GitHub stats for @${config.username}`, '49%')}&nbsp;${pictureTag('languages', `Top languages for @${config.username}`, '49%')}
</p>

<p align="center">
  ${pictureTag('streak', `Contribution calendar and streak for @${config.username}`, '100%')}
</p>

<p align="center">
  ${pictureTag('projects-heading', 'Featured projects heading', '100%')}
</p>

<p align="center">
  ${projectRow1}
</p>

<p align="center">
  ${projectRow2}
</p>

<p align="center">
  ${linksRow}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;

await fs.writeFile(path.join(rootDir, 'README.md'), readme, 'utf8');
console.log(`Rendered ${written} animated SVG cards into profile/cards/ and updated README.md (${isSampleData ? 'Sample data' : 'Real GitHub data'}).`);
