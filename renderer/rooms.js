// Pet world (a fullscreen mode): one room per board, plus Main's, on a canvas you pan and zoom. Rooms are kept as
// fractions of the screen (x, y, w, h; 0..1 is the first screen), so they keep their place on any screen size; they
// can go anywhere within SPAN screens of it. The camera (cam) is where you look: x, y = where the first screen's
// top-left corner shows (fractions of the screen), z = zoom. Pure functions; main.js stores the result, the world's
// page (renderer/world.js) pans and zooms with them. UMD: main.js requires it, the page has window.FlockletRooms.
(function (root) {
  'use strict';

  const MIN_W = 0.12;
  const MIN_H = 0.16;
  const MAX_WH = 3; // a room up to three screens big (zoom out to see it all)
  const SPAN = 4; // rooms stay within this many screens around the first one
  const Z_MIN = 0.2;
  const Z_MAX = 2.5;
  const GAP = 0.02; // between rooms, and from the screen's edge
  const CAM = { x: 0, y: 0, z: 1 };

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // A room's rect, whole and within the canvas.
  function clampRoom(r) {
    const w = clamp(num(r && r.w) ?? 0.3, MIN_W, MAX_WH);
    const h = clamp(num(r && r.h) ?? 0.3, MIN_H, MAX_WH);
    return { x: clamp(num(r && r.x) ?? 0, -SPAN, 1 + SPAN - w), y: clamp(num(r && r.y) ?? 0, -SPAN, 1 + SPAN - h), w, h };
  }
  // Where you look: zoom within its range, and never so far off that the canvas is out of sight.
  function clampCam(c) {
    const z = clamp(num(c && c.z) ?? 1, Z_MIN, Z_MAX);
    const far = (SPAN + 1) * z;
    return { x: clamp(num(c && c.x) ?? 0, 1 - far - 0.5, SPAN * z + 0.5), y: clamp(num(c && c.y) ?? 0, 1 - far - 0.5, SPAN * z + 0.5), z };
  }
  // Zoom to z, keeping the point at (sx, sy) of the screen (fractions) where it is.
  function zoomAt(cam, z, sx = 0.5, sy = 0.5) {
    const nz = clamp(z, Z_MIN, Z_MAX);
    const px = (sx - cam.x) / cam.z;
    const py = (sy - cam.y) / cam.z;
    return clampCam({ x: sx - px * nz, y: sy - py * nz, z: nz });
  }
  // The camera that shows every room, as big as it fits (never above 100 %), in the middle of the screen.
  function fit(rects) {
    const all = Object.values(rects || {});
    if (!all.length) return { ...CAM };
    const x0 = Math.min(...all.map((r) => r.x)) - GAP;
    const y0 = Math.min(...all.map((r) => r.y)) - GAP;
    const x1 = Math.max(...all.map((r) => r.x + r.w)) + GAP;
    const y1 = Math.max(...all.map((r) => r.y + r.h)) + GAP;
    const z = clamp(Math.min(1 / (x1 - x0), 1 / (y1 - y0)), Z_MIN, 1);
    return clampCam({ x: (1 - (x1 - x0) * z) / 2 - x0 * z, y: (1 - (y1 - y0) * z) / 2 - y0 * z, z });
  }

  // The saved world: names above pets (on by default), the rooms you placed (only for boards that still exist), and
  // where you looked last.
  function normalize(w, boardIds = []) {
    const ids = new Set(['main', ...boardIds]);
    const rooms = {};
    const src = w && typeof w.rooms === 'object' && !Array.isArray(w.rooms) ? w.rooms : {};
    for (const [id, r] of Object.entries(src)) if (ids.has(id) && r && typeof r === 'object') rooms[id] = clampRoom(r);
    return { names: !(w && w.names === false), rooms, cam: clampCam(w && w.cam) };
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

  const api = { normalize, place, clampRoom, clampCam, zoomAt, fit, CAM, MIN_W, MIN_H, MAX_WH, SPAN, Z_MIN, Z_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockletRooms = api;
})(typeof window !== 'undefined' ? window : this);
