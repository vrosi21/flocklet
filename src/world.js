'use strict';
// Pet world (a fullscreen mode): one room per board, plus Main's. Rooms are kept as fractions of the screen
// (x, y, w, h in 0..1), so they keep their place on any screen size. Pure functions; main.js stores the result.

const MIN_W = 0.12;
const MIN_H = 0.16;
const GAP = 0.02; // between rooms, and from the screen's edge

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A room's rect, whole and on the screen.
function clampRoom(r) {
  const w = clamp(num(r && r.w) ?? 0.3, MIN_W, 1);
  const h = clamp(num(r && r.h) ?? 0.3, MIN_H, 1);
  return { x: clamp(num(r && r.x) ?? 0, 0, 1 - w), y: clamp(num(r && r.y) ?? 0, 0, 1 - h), w, h };
}

// The saved world: names above pets (on by default) and the rooms you placed (only for boards that still exist).
function normalize(w, boardIds = []) {
  const ids = new Set(['main', ...boardIds]);
  const rooms = {};
  const src = w && typeof w.rooms === 'object' && !Array.isArray(w.rooms) ? w.rooms : {};
  for (const [id, r] of Object.entries(src)) if (ids.has(id) && r && typeof r === 'object') rooms[id] = clampRoom(r);
  return { names: !(w && w.names === false), rooms };
}

const overlaps = (a, b) => a.x < b.x + b.w + GAP / 2 && b.x < a.x + a.w + GAP / 2 && a.y < b.y + b.h + GAP / 2 && b.y < a.y + a.h + GAP / 2;

function grid(cols, rows) {
  const w = (1 - GAP * (cols + 1)) / cols;
  const h = (1 - GAP * (rows + 1)) / rows;
  const cells = [];
  if (w < MIN_W || h < MIN_H) return cells;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: GAP + c * (w + GAP), y: GAP + r * (h + GAP), w, h });
  return cells;
}
// Every room's rect: the ones you placed stay; a new room takes the first free cell of a grid sized for all the
// rooms (Main first), then of finer grids; only when nothing is free does it share the least crowded cell.
function place(world, ids) {
  const out = {};
  for (const id of ids) if (world.rooms[id]) out[id] = world.rooms[id];
  const missing = ids.filter((id) => !out[id]);
  if (!missing.length) return out;
  const n = ids.length;
  const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.6)))); // screens are wide
  const rows = Math.max(1, Math.ceil(n / cols));
  const grids = [0, 1, 2, 3].map((k) => grid(cols + k, rows + k)).filter((g) => g.length);
  for (const id of missing) {
    const taken = Object.values(out);
    let best = null;
    for (const cells of grids) { best = cells.find((cell) => !taken.some((t) => overlaps(cell, t))); if (best) break; }
    if (!best) best = grids[0].map((cell) => ({ cell, hits: taken.filter((t) => overlaps(cell, t)).length }))
      .sort((a, b) => a.hits - b.hits)[0].cell;
    out[id] = clampRoom(best);
  }
  return out;
}

module.exports = { normalize, place, clampRoom, MIN_W, MIN_H };
