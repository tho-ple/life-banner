// Advances the persistent Life world and renders banner.svg.
// Reads config.json and (if present) state.json; writes banner.svg and state.json.
import fs from 'node:fs';
import * as L from './life.js';

const W = 1584, H = 396;
const cfg = JSON.parse(fs.readFileSync('config.json', 'utf8'));
const pal = L.PALETTES[cfg.palette] || L.PALETTES.terminal;
const cs = cfg.cellSize, cols = Math.ceil(W / cs), rows = Math.ceil(H / cs);
const rand = L.mulberry32((Date.now() / 3600000) | 0);

let st = null;
try { st = JSON.parse(fs.readFileSync('state.json', 'utf8')); } catch { /* fresh start */ }

let w = null, hist = [], world = 1;
if (st && st.cols === cols && st.rows === rows) {
  try { w = L.decode(st); hist = st.hist || []; world = st.world || 1; } catch { w = null; }
}
function reseed(reason) {
  if (w) { world++; console.log(`world ${world - 1} ended at gen ${w.gen} (${reason})`); }
  w = L.makeWorld(cols, rows);
  L.seedWorld(w, cfg.density, rand);
  for (let i = 0; i < 20; i++) L.step(w, cfg.trail); // let the noise settle into shapes
  hist = [];
}
if (!w) reseed('fresh');

const minAlive = (cols * rows * cfg.minAlivePercent) / 100;
for (let i = 0; i < cfg.gensPerRun; i++) {
  L.step(w, cfg.trail);
  const h = L.hash(w.grid);
  if (hist.includes(h)) reseed('repeating');
  else if (L.population(w) < minAlive) reseed('died out');
  else if (w.gen >= cfg.maxGenerations) reseed('old age');
  else { hist.push(h); if (hist.length > 60) hist.shift(); }
}

// ---- SVG: one path per colour keeps the file small
const { ageCols, fadeCols } = L.colours(pal, cfg.trail);
const paths = new Map();
const add = (i, col) => {
  const x = (i % cols) * cs, y = ((i / cols) | 0) * cs, s = cs - 1;
  paths.set(col, (paths.get(col) || '') + `M${x} ${y}h${s}v${s}h-${s}z`);
};
for (let i = 0; i < w.grid.length; i++) {
  if (w.grid[i]) add(i, ageCols[w.age[i]]);
  else if (w.fade[i] && fadeCols[w.fade[i]]) add(i, fadeCols[w.fade[i]]);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Fixed sizes, no shrinking: the limits below guarantee the text fits; the headline wraps to two lines.
const LIMITS = { name: 26, headline: 90, code: 44 };
for (const [k, max] of Object.entries(LIMITS)) {
  if (String(cfg[k]).length > max) { console.error(`config.json: "${k}" is ${String(cfg[k]).length} characters; the limit is ${max}.`); process.exit(1); }
}
const wrap2 = (txt, perLine) => {
  const lines = [''];
  for (const word of String(txt).split(/\s+/)) {
    const cur = lines[lines.length - 1], t = cur ? cur + ' ' + word : word;
    if (cur && t.length > perLine) lines.push(word); else lines[lines.length - 1] = t;
  }
  return lines;
};
const hl = wrap2(cfg.headline, 48);
const bw = 880, pad = 44, tx = W - bw - 48 + pad;
const bh = pad + 58 + 18 + hl.length * 38 + 16 + 22 + 30 + pad - 6, bx = W - bw - 48, by = (H - bh) / 2;
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
const sans = "'Inter','Segoe UI','Helvetica Neue',Arial,sans-serif", mono = "'JetBrains Mono',Consolas,'Courier New',monospace";
const bgRgb = [1, 3, 5].map(i => parseInt(pal.bg.slice(i, i + 2), 16)).join(',');
let ty = by + pad + 48;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<title>${esc(cfg.name)}: Game of Life, generation ${w.gen}</title>
<rect width="${W}" height="${H}" fill="${pal.bg}"/>
${[...paths].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('\n')}
<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="18" fill="rgb(${bgRgb})" fill-opacity="0.8"/>
<text x="${tx}" y="${ty}" fill="${pal.text}" font-family="${sans}" font-weight="700" font-size="58">${esc(cfg.name)}</text>
${hl.map(l => `<text x="${tx}" y="${(ty += 38) + 4}" fill="${pal.text}" fill-opacity="0.92" font-family="${sans}" font-size="29">${esc(l)}</text>`).join('\n')}
<text x="${tx}" y="${(ty += 50)}" fill="${pal.new}" fill-opacity="0.8" font-family="${mono}" font-size="22">${esc(cfg.code)}</text>
<text x="${tx}" y="${(ty += 32)}" fill="${pal.text}" fill-opacity="0.55" font-family="${mono}" font-size="15">world ${world} · gen ${w.gen} · ${L.population(w)} alive · ${stamp} UTC</text>
</svg>
`;

fs.writeFileSync('banner.svg', svg);
fs.writeFileSync('state.json', JSON.stringify({ ...L.encode(w), world, hist, updated: new Date().toISOString() }));
console.log(`world ${world} gen ${w.gen}: ${L.population(w)} alive, banner.svg ${(svg.length / 1024).toFixed(0)} KB`);
