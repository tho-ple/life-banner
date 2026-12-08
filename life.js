// Game of Life core, shared by the hourly renderer (Node) and the live page (browser).

export const PALETTES = {
  terminal: { bg: '#0d1117', new: '#b6f5c2', mid: '#2ea043', old: '#1a5c38', trail: '#12261c', text: '#ffffff' },
  linkedin: { bg: '#0a1726', new: '#ffffff', mid: '#3d8fe0', old: '#0a66c2', trail: '#10263f', text: '#ffffff' },
  ember:    { bg: '#140a08', new: '#ffe08a', mid: '#f77f00', old: '#a4161a', trail: '#33110c', text: '#ffffff' },
  ocean:    { bg: '#031b2a', new: '#aef0ff', mid: '#2aa7d6', old: '#145c9e', trail: '#0a2c44', text: '#ffffff' },
  paper:    { bg: '#f4f1ea', new: '#111111', mid: '#4a4a4a', old: '#9a968c', trail: '#e2dccd', text: '#111111' },
  mint:     { bg: '#0e1518', new: '#e8fff6', mid: '#5eead4', old: '#0f766e', trail: '#13302d', text: '#ffffff' }
};

export const MAX_AGE = 30;

export function makeWorld(cols, rows) {
  const n = cols * rows;
  return { cols, rows, gen: 0, grid: new Uint8Array(n), next: new Uint8Array(n), age: new Uint8Array(n), fade: new Uint8Array(n) };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedWorld(w, density, rand = Math.random) {
  for (let i = 0; i < w.grid.length; i++) { w.grid[i] = rand() < density ? 1 : 0; w.age[i] = 0; w.fade[i] = 0; }
  w.gen = 0;
}

// Mutation: drop a random patch of cells into the world (a "spark").
// This keeps a settled world evolving instead of freezing into still lifes and blinkers.
export function spark(w, rand = Math.random, size = 10, density = 0.45) {
  const x0 = Math.floor(rand() * w.cols), y0 = Math.floor(rand() * w.rows);
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
    if (rand() < density) { const i = ((y0 + dy) % w.rows) * w.cols + ((x0 + dx) % w.cols); w.grid[i] = 1; w.age[i] = 0; }
  }
  w.sparks = (w.sparks || 0) + 1;
}

// Novelty check: every PERIOD generations, compare with the world PERIOD generations ago.
// Blinkers, toads, beacons (period 2), pulsars (3) and pentadecathlons (15) all line up
// after 30, so settled "ash" scores near zero even though it keeps blinking.
export const PERIOD = 30, CALM = 0.01;

// step() plus mutation: when less than CALM of the world is new, or too few cells live, spark it.
export function evolve(w, trail, rand = Math.random, minAlivePercent = 3) {
  step(w, trail);
  if (w.gen % PERIOD) return;
  const cells = w.grid.length;
  let novel = cells;
  if (w.ref && w.ref.length === cells) { novel = 0; for (let i = 0; i < cells; i++) novel += w.grid[i] !== w.ref[i]; }
  w.ref = w.grid.slice();
  if (novel / cells < CALM || population(w) < (cells * minAlivePercent) / 100) spark(w, rand);
}

// One generation on a torus. Newly dead cells start a trail of `trail` steps.
// Returns how many cells changed state.
export function step(w, trail) {
  const { cols, rows, grid, next, age, fade } = w;
  let changed = 0;
  for (let y = 0; y < rows; y++) {
    const ym = ((y - 1 + rows) % rows) * cols, y0 = y * cols, yp = ((y + 1) % rows) * cols;
    for (let x = 0; x < cols; x++) {
      const xm = (x - 1 + cols) % cols, xp = (x + 1) % cols;
      const n = grid[ym + xm] + grid[ym + x] + grid[ym + xp] + grid[y0 + xm] + grid[y0 + xp] + grid[yp + xm] + grid[yp + x] + grid[yp + xp];
      const i = y0 + x, alive = grid[i];
      const live = alive ? (n === 2 || n === 3) : n === 3;
      next[i] = live ? 1 : 0;
      if (live !== !!alive) changed++;
      if (live) { age[i] = alive ? Math.min(age[i] + 1, MAX_AGE) : 0; fade[i] = 0; }
      else { if (alive) fade[i] = trail; else if (fade[i]) fade[i]--; age[i] = 0; }
    }
  }
  w.grid = next; w.next = grid; w.gen++;
  return changed;
}

export function population(w) { let n = 0; for (const v of w.grid) n += v; return n; }

export function hash(grid) {
  let h = 0x811c9dc5;
  for (let i = 0; i < grid.length; i++) { h ^= grid[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

const toB64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function encode(w) {
  return { cols: w.cols, rows: w.rows, gen: w.gen, sparks: w.sparks || 0, grid: toB64(w.grid), age: toB64(w.age), fade: toB64(w.fade), ref: w.ref ? toB64(w.ref) : null };
}

export function decode(o) {
  const w = makeWorld(o.cols, o.rows);
  w.gen = o.gen; w.sparks = o.sparks || 0; w.grid = fromB64(o.grid); w.age = fromB64(o.age); w.fade = fromB64(o.fade); if (o.ref) w.ref = fromB64(o.ref);
  if (w.grid.length !== o.cols * o.rows) throw new Error('state size mismatch');
  return w;
}

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const toHex = a => '#' + a.map(v => v.toString(16).padStart(2, '0')).join('');

// Colour lookup tables: ageCols[age] for living cells, fadeCols[fade] for trails (0 = background).
export function colours(p, trail) {
  const n = hex(p.new), m = hex(p.mid), o = hex(p.old), bg = hex(p.bg), t = hex(p.trail);
  const ageCols = [];
  for (let a = 0; a <= MAX_AGE; a++) { const k = a / MAX_AGE; ageCols.push(toHex(k < 0.5 ? mix(n, m, k * 2) : mix(m, o, (k - 0.5) * 2))); }
  const fadeCols = [];
  for (let f = 0; f <= trail; f++) fadeCols.push(toHex(mix(bg, t, f / Math.max(trail, 1))));
  return { ageCols, fadeCols };
}
