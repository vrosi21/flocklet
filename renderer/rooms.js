// Pet world (a fullscreen mode): one room per board, plus Main's, on a canvas you pan and zoom. Rooms are kept as
// fractions of the screen (x, y, w, h; 0..1 is the first screen), so they keep their place on any screen size; they
// can go anywhere within SPAN screens of it. The camera (cam) is where you look: x, y = where the first screen's
// top-left corner shows (fractions of the screen), z = zoom. Environments are the world's tabs: each has its own
// rooms (the first, "All rooms", every room), and keeps its own places, minimised rooms and camera; a room is the
// same board in every one. Pure functions; main.js stores the result, the world's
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
  const ENV_ID = /^[A-Za-z0-9_-]{1,24}$/;
  const MAX_ENVS = 12;
  const ALL = { id: 'all', name: 'All rooms' };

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

  const nameOf = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : fallback);
  function cleanEnv(e, ids, all) {
    const list = (v) => (Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string' && ids.has(id)))] : []);
    const rooms = {};
    const src = e.rooms && typeof e.rooms === 'object' && !Array.isArray(e.rooms) ? e.rooms : {};
    for (const [id, r] of Object.entries(src)) if (ids.has(id) && r && typeof r === 'object') rooms[id] = clampRoom(r);
    return { id: all ? ALL.id : e.id, name: nameOf(e.name, all ? ALL.name : 'Environment'), all, ids: all ? [] : list(e.ids),
      rooms, min: list(e.min), cam: clampCam(e.cam) };
  }
  // The saved world: names above pets (on by default), its environments (only rooms of boards that still exist) and
  // the one you had open. A world saved before environments had its rooms and camera on itself: "All rooms" gets them.
  function normalize(w, boardIds = []) {
    const ids = new Set(['main', ...boardIds]);
    const src = w && Array.isArray(w.envs) ? w.envs.filter((e) => e && typeof e === 'object') : [];
    const envs = [cleanEnv(src.find((e) => e.all) || (w ? { rooms: w.rooms, cam: w.cam } : {}), ids, true)];
    for (const e of src) {
      if (e.all || typeof e.id !== 'string' || !ENV_ID.test(e.id) || e.id === ALL.id || envs.some((x) => x.id === e.id)) continue;
      if (envs.length < MAX_ENVS) envs.push(cleanEnv(e, ids, false));
    }
    return { names: !(w && w.names === false), env: w && envs.some((e) => e.id === w.env) ? w.env : ALL.id, envs };
  }
  // An environment's rooms, in the world's order (Main first, then the boards). ids: every room there is.
  const members = (e, ids) => (e.all ? ids.slice() : ids.filter((id) => e.ids.includes(id)));
  const envOf = (w, id) => w.envs.find((e) => e.id === (id || w.env)) || w.envs[0];

  // What the world's page gets: the tabs (with their rooms), and the open one's rooms placed, minimised and camera.
  function view(w, ids) {
    const e = envOf(w);
    const mem = members(e, ids);
    return { names: w.names, env: e.id, envs: w.envs.map((x) => ({ id: x.id, name: x.name, all: x.all, ids: members(x, ids) })),
      ids: mem, rooms: place(e, mem), min: e.min.filter((id) => mem.includes(id)), cam: e.cam };
  }

  // A change from the world's page; op.env names the environment (the open one when left out). Returns the new world,
  // or null when nothing changes. ids: every room there is; now: for a new environment's id.
  function apply(w, op, ids, now = Date.now()) {
    if (!op || typeof op !== 'object') return null;
    const next = { ...w, envs: w.envs.map((e) => ({ ...e, ids: [...e.ids], min: [...e.min], rooms: { ...e.rooms } })) };
    const e = op.env === undefined ? envOf(next) : next.envs.find((x) => x.id === op.env);
    const room = typeof op.room === 'string' && ids.includes(op.room) ? op.room : null;
    if (op.op === 'names') { next.names = op.on !== false; return next; }
    if (op.op === 'envNew') {
      if (next.envs.length >= MAX_ENVS) return null;
      let id = `e${now.toString(36)}`;
      while (next.envs.some((x) => x.id === id)) id += 'x';
      next.envs.push({ id, name: nameOf(op.name, `Environment ${next.envs.length}`), all: false, ids: [], rooms: {}, min: [], cam: { ...CAM } });
      next.env = id;
      return next;
    }
    if (!e) return null;
    const mem = members(e, ids);
    switch (op.op) {
      case 'env': next.env = e.id; return next;
      case 'envRename': { const name = nameOf(op.name, null); if (!name || name === e.name) return null; e.name = name; return next; }
      case 'envDelete': // its rooms stay, in the others
        if (e.all) return null;
        next.envs = next.envs.filter((x) => x !== e);
        if (next.env === e.id) next.env = ALL.id;
        return next;
      case 'envAdd': if (e.all || !room || e.ids.includes(room)) return null; e.ids.push(room); return next;
      case 'envRemove': // out of this one only
        if (e.all || !room || !e.ids.includes(room)) return null;
        e.ids = e.ids.filter((x) => x !== room);
        delete e.rooms[room];
        e.min = e.min.filter((x) => x !== room);
        return next;
      case 'room': // the first room you arrange pins every room where it is (else the others would find new spots around it)
        if (!room || !mem.includes(room) || !op.rect || typeof op.rect !== 'object') return null;
        e.rooms = { ...place(e, mem), [room]: clampRoom(op.rect) };
        return next;
      case 'min':
        if (!room || !mem.includes(room)) return null;
        e.min = e.min.filter((x) => x !== room);
        if (op.on !== false) e.min.push(room);
        return next;
      case 'tidy': e.rooms = {}; e.cam = { ...CAM }; return next; // every room back on the grid, the view at 100 %
      case 'cam': e.cam = clampCam(op.cam); return next;
      default: return null;
    }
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

  const api = { normalize, place, view, apply, members, clampRoom, clampCam, zoomAt, fit, CAM, ALL, MAX_ENVS, MIN_W, MIN_H, MAX_WH, SPAN, Z_MIN, Z_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockletRooms = api;
})(typeof window !== 'undefined' ? window : this);
