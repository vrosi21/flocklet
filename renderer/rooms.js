// The fullscreen Flocklet ("world" in the code): one room per board, plus Main's, on a canvas you pan and zoom. Rooms are kept as
// fractions of the screen (x, y, w, h; 0..1 is the first screen), so they keep their place on any screen size; they
// can go anywhere within SPAN screens of it. The camera (cam) is where you look: x, y = where the first screen's
// top-left corner shows (fractions of the screen), z = zoom. Environments are the world's tabs: each has its own
// rooms (the first, "All rooms", every room), and keeps its own places, minimised rooms and camera; a room is the
// same board in every one. Rooms go in rooms (each environment its own way): a room's floor holds its own pets (its
// hall) and the rooms inside it, side by side, stacked, in a grid, or where you put them (free). Every pet has a desk
// and a bed you can move (spots, the same in every environment: fractions of its room's hall).
// Pure functions; main.js stores the result, the world's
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
  const MAX_DEPTH = 2; // a room in a room in a room
  const LAYOUTS = ['row', 'column', 'grid', 'free'];
  const KID_MIN_W = 0.1; // a room inside a room: fractions of that room's floor
  const KID_MIN_H = 0.12;
  const KGAP = 0.025; // between the rooms inside a room, and from its walls
  const KEY = /^[A-Za-z0-9_-]{1,80}$/;
  const MAX_SPOTS = 600;

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // A room's rect, whole and within the canvas.
  function clampRoom(r) {
    const w = clamp(num(r && r.w) ?? 0.3, MIN_W, MAX_WH);
    const h = clamp(num(r && r.h) ?? 0.3, MIN_H, MAX_WH);
    return { x: clamp(num(r && r.x) ?? 0, -SPAN, 1 + SPAN - w), y: clamp(num(r && r.y) ?? 0, -SPAN, 1 + SPAN - h), w, h };
  }
  // A room inside a room: within that room's floor (fractions of it).
  function clampKid(r) {
    const w = clamp(num(r && r.w) ?? 0.4, KID_MIN_W, 1);
    const h = clamp(num(r && r.h) ?? 0.4, KID_MIN_H, 1);
    return { x: clamp(num(r && r.x) ?? 0, 0, 1 - w), y: clamp(num(r && r.y) ?? 0, 0, 1 - h), w, h };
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
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  // Which room is in which: { parent: [rooms inside, in order] }. Only rooms of this environment, each in one room,
  // no room inside itself (or inside a room inside it), never more than MAX_DEPTH deep.
  function cleanKids(src, mem) {
    const parentOf = {};
    const order = [];
    for (const [p, list] of Object.entries(obj(src))) {
      if (!mem.has(p) || !Array.isArray(list)) continue;
      for (const k of list) if (typeof k === 'string' && mem.has(k) && k !== p && parentOf[k] === undefined) { parentOf[k] = p; order.push(k); }
    }
    for (const k of order) { // a loop (a room inside a room inside it): cut where it closes
      const seen = new Set();
      for (let cur = parentOf[k]; cur !== undefined; cur = parentOf[cur]) {
        if (cur === k) { delete parentOf[k]; break; }
        if (seen.has(cur)) break;
        seen.add(cur);
      }
    }
    for (const k of order) if (parentOf[k] !== undefined && depthOf(k, parentOf) > MAX_DEPTH) delete parentOf[k]; // too deep: out
    const kids = {};
    for (const k of order) if (parentOf[k] !== undefined) (kids[parentOf[k]] = kids[parentOf[k]] || []).push(k);
    return kids;
  }
  const parents = (kids) => { const p = {}; for (const [id, list] of Object.entries(kids)) for (const k of list) p[k] = id; return p; };
  function depthOf(id, parentOf) { let d = 0; for (let cur = parentOf[id]; cur !== undefined && d <= MAX_DEPTH + 1; cur = parentOf[cur]) d += 1; return d; }
  // How many levels of rooms are inside it (0: none).
  function height(id, parentOf, n = 0) {
    let h = 0;
    if (n > MAX_DEPTH + 1) return h;
    for (const [k, p] of Object.entries(parentOf)) if (p === id) h = Math.max(h, 1 + height(k, parentOf, n + 1));
    return h;
  }
  const under = (id, anc, parentOf) => { for (let cur = parentOf[id], n = 0; cur !== undefined && n < 10; cur = parentOf[cur], n++) if (cur === anc) return true; return false; };
  const point = (p) => (p && typeof p === 'object' ? { x: clamp(num(p.x) ?? 0.5, 0.02, 0.98), y: clamp(num(p.y) ?? 0.5, 0.04, 0.98) } : null);

  function cleanEnv(e, ids, all) {
    const list = (v) => (Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string' && ids.has(id)))] : []);
    const mine = all ? null : list(e.ids);
    const kids = cleanKids(e.kids, all ? ids : new Set(mine));
    const parentOf = parents(kids);
    const rooms = {};
    for (const [id, r] of Object.entries(obj(e.rooms))) if (ids.has(id) && r && typeof r === 'object') rooms[id] = parentOf[id] ? clampKid(r) : clampRoom(r);
    const layout = {};
    const hall = {};
    for (const id of Object.keys(kids)) {
      if (LAYOUTS.includes(obj(e.layout)[id]) && e.layout[id] !== 'row') layout[id] = e.layout[id];
      if (obj(e.hall)[id] && typeof e.hall[id] === 'object') hall[id] = clampKid(e.hall[id]);
    }
    return { id: all ? ALL.id : e.id, name: nameOf(e.name, all ? ALL.name : 'Environment'), all, ids: all ? [] : mine,
      rooms, min: list(e.min), cam: clampCam(e.cam), kids, layout, hall };
  }
  // Every pet's desk and bed: { key: { room, desk, bed } } (a spot is null where it keeps its place in the rows).
  function cleanSpots(src, ids) {
    const out = {};
    const all = Object.entries(obj(src)).filter(([k, s]) => KEY.test(k) && s && typeof s === 'object' && ids.has(s.room));
    for (const [k, s] of all.slice(-MAX_SPOTS)) {
      const v = { room: s.room, desk: point(s.desk), bed: point(s.bed) };
      if (v.desk || v.bed) out[k] = v;
    }
    return out;
  }
  // The saved world: names above pets (on by default), pets or cards (look: kept only when it is cards), over the taskbar
  // too (full: kept only when it is), its environments (only rooms of boards that still exist) and
  // the one you had open. A world saved before environments had its rooms and camera on itself: "All rooms" gets them.
  function normalize(w, boardIds = []) {
    const ids = new Set(['main', ...boardIds]);
    const src = w && Array.isArray(w.envs) ? w.envs.filter((e) => e && typeof e === 'object') : [];
    const envs = [cleanEnv(src.find((e) => e.all) || (w ? { rooms: w.rooms, cam: w.cam } : {}), ids, true)];
    for (const e of src) {
      if (e.all || typeof e.id !== 'string' || !ENV_ID.test(e.id) || e.id === ALL.id || envs.some((x) => x.id === e.id)) continue;
      if (envs.length < MAX_ENVS) envs.push(cleanEnv(e, ids, false));
    }
    return { names: !(w && w.names === false), ...(w && w.look === 'cards' ? { look: 'cards' } : {}), ...(w && w.full === true ? { full: true } : {}),
      env: w && envs.some((e) => e.id === w.env) ? w.env : ALL.id, envs, spots: cleanSpots(w && w.spots, ids) };
  }
  // An environment's rooms, in the world's order (Main first, then the boards). ids: every room there is.
  const members = (e, ids) => (e.all ? ids.slice() : ids.filter((id) => e.ids.includes(id)));
  const envOf = (w, id) => w.envs.find((e) => e.id === (id || w.env)) || w.envs[0];

  // The rooms on the map (not inside another room), in the world's order.
  const topOf = (e, mem) => { const p = parents(e.kids || {}); return mem.filter((id) => p[id] === undefined || !mem.includes(p[id])); };

  // What the world's page gets: the tabs (with their rooms), and the open one's rooms placed, minimised and camera;
  // which room is inside which (kids), how each lays out the rooms inside it, and every pet's desk and bed.
  function view(w, ids) {
    const e = envOf(w);
    const mem = members(e, ids);
    const top = topOf(e, mem);
    const rooms = place(e, top);
    const kids = {};
    const layout = {};
    for (const [p, list] of Object.entries(e.kids || {})) {
      const l = list.filter((k) => mem.includes(k));
      if (!mem.includes(p) || !l.length) continue;
      kids[p] = l;
      layout[p] = (e.layout || {})[p] || 'row';
      for (const k of l) if (e.rooms[k]) rooms[k] = e.rooms[k];
    }
    return { names: w.names, look: w.look === 'cards' ? 'cards' : 'pets', full: w.full === true, env: e.id, envs: w.envs.map((x) => ({ id: x.id, name: x.name, all: x.all, ids: members(x, ids) })),
      ids: mem, top, kids, layout, hall: { ...(e.hall || {}) }, rooms, min: e.min.filter((id) => mem.includes(id)), cam: e.cam, spots: w.spots || {} };
  }

  // Where the rooms inside a room go, and its own floor (its hall, where its own pets live): fractions of its floor.
  // share: how much of the floor the hall takes. row: side by side along the back, the hall in front; column:
  // stacked on the left, the hall on the right; grid: as square as fits, the hall in front. (free: where you put
  // them; until you do, as in a row.)
  function arrange(layout, n, share = 0.4) {
    const G = KGAP;
    const box = (r) => ({ x: G + r.x * (1 - 2 * G), y: G + r.y * (1 - 2 * G), w: r.w * (1 - 2 * G), h: r.h * (1 - 2 * G) });
    if (n <= 0) return { hall: { x: 0, y: 0, w: 1, h: 1 }, cells: [] };
    const s = clamp(share, 0.12, 0.8);
    const cells = [];
    if (layout === 'column') {
      const w = 1 - s - G;
      const h = (1 - G * (n - 1)) / n;
      for (let i = 0; i < n; i++) cells.push(box({ x: 0, y: i * (h + G), w, h }));
      return { hall: box({ x: w + G, y: 0, w: s, h: 1 }), cells };
    }
    const band = 1 - s - G;
    const cols = layout === 'grid' ? Math.max(1, Math.ceil(Math.sqrt(n * 1.6))) : n;
    const rows = Math.ceil(n / cols);
    const w = (1 - G * (cols - 1)) / cols;
    const h = (band - G * (rows - 1)) / rows;
    for (let i = 0; i < n; i++) cells.push(box({ x: (i % cols) * (w + G), y: Math.floor(i / cols) * (h + G), w, h }));
    return { hall: box({ x: 0, y: band + G, w: 1, h: s }), cells };
  }
  // A room's inside as shown: its hall and the rect of every room in it ({ hall, cells: { id: rect } }).
  // own: how many pets it has itself (a hall with pets gets more of the floor).
  function inside(view, id, own = 0) {
    const kids = (view.kids || {})[id] || [];
    const layout = (view.layout || {})[id] || 'row';
    const a = arrange(layout === 'free' ? 'row' : layout, kids.length, own > 0 ? 0.42 : 0.24);
    const cells = {};
    kids.forEach((k, i) => { cells[k] = layout === 'free' && view.rooms[k] ? view.rooms[k] : a.cells[i]; });
    return { hall: layout === 'free' && view.hall && view.hall[id] ? view.hall[id] : a.hall, cells, layout };
  }

  // A change from the world's page; op.env names the environment (the open one when left out). Returns the new world,
  // or null when nothing changes. ids: every room there is; now: for a new environment's id.
  function apply(w, op, ids, now = Date.now()) {
    if (!op || typeof op !== 'object') return null;
    const next = { ...w, envs: w.envs.map((e) => ({ ...e, ids: [...e.ids], min: [...e.min], rooms: { ...e.rooms },
      kids: Object.fromEntries(Object.entries(e.kids || {}).map(([k, v]) => [k, [...v]])), layout: { ...(e.layout || {}) }, hall: { ...(e.hall || {}) } })) };
    const e = op.env === undefined ? envOf(next) : next.envs.find((x) => x.id === op.env);
    const room = typeof op.room === 'string' && ids.includes(op.room) ? op.room : null;
    if (op.op === 'names') { next.names = op.on !== false; return next; }
    if (op.op === 'look') { if (op.look === 'cards') next.look = 'cards'; else delete next.look; return next; } // the toolbar's Pets | Cards
    if (op.op === 'full') { if (op.on === true) next.full = true; else delete next.full; return next; } // over the taskbar too, or up to it
    if (op.op === 'spot') { // a pet's desk or bed, moved (in its room; another room starts from the rows again)
      const at = point(op.at);
      if (typeof op.key !== 'string' || !KEY.test(op.key) || !room || !['desk', 'bed'].includes(op.what) || !at) return null;
      const was = (w.spots || {})[op.key];
      const s = was && was.room === room ? { ...was } : { room, desk: null, bed: null };
      s[op.what] = at;
      const spots = { ...(w.spots || {}) };
      delete spots[op.key]; // the newest last: the oldest go first when there are too many
      spots[op.key] = s;
      next.spots = cleanSpots(spots, new Set(ids));
      return next;
    }
    if (op.op === 'spotsReset') { // a room's desks and beds back in their rows
      if (!room) return null;
      const spots = Object.fromEntries(Object.entries(w.spots || {}).filter(([, s]) => s.room !== room));
      if (Object.keys(spots).length === Object.keys(w.spots || {}).length) return null;
      next.spots = spots;
      return next;
    }
    if (op.op === 'envNew') {
      if (next.envs.length >= MAX_ENVS) return null;
      let id = `e${now.toString(36)}`;
      while (next.envs.some((x) => x.id === id)) id += 'x';
      next.envs.push({ id, name: nameOf(op.name, `Environment ${next.envs.length}`), all: false, ids: [], rooms: {}, min: [], cam: { ...CAM }, kids: {}, layout: {}, hall: {} });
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
      case 'envRemove': { // out of this one only; the rooms inside it stay, where it was
        if (e.all || !room || !e.ids.includes(room)) return null;
        const p = parents(e.kids)[room];
        const inner = e.kids[room] || [];
        if (p !== undefined) { const l = e.kids[p]; l.splice(l.indexOf(room), 1, ...inner); }
        for (const k of inner) delete e.rooms[k]; // on the map, or in its new room, it finds a new spot
        delete e.kids[room];
        delete e.layout[room];
        delete e.hall[room];
        if (p !== undefined && !e.kids[p].length) delete e.kids[p];
        e.ids = e.ids.filter((x) => x !== room);
        delete e.rooms[room];
        e.min = e.min.filter((x) => x !== room);
        return next;
      }
      case 'room': { // the first room you arrange pins every room where it is (else the others would find new spots around it)
        if (!room || !mem.includes(room) || !op.rect || typeof op.rect !== 'object') return null;
        if (parents(e.kids)[room] !== undefined) { e.rooms[room] = clampKid(op.rect); return next; } // inside a room: within its floor
        e.rooms = { ...e.rooms, ...place(e, topOf(e, mem)), [room]: clampRoom(op.rect) };
        return next;
      }
      case 'nest': { // into a room (op.into; at op.at in its order, or op.rect when it lays out freely), or onto the map (null)
        if (!room || !mem.includes(room)) return null;
        const into = op.into === null || op.into === undefined ? null : typeof op.into === 'string' && mem.includes(op.into) ? op.into : undefined;
        if (into === undefined || into === room) return null;
        const pOf = parents(e.kids);
        if (into && (under(into, room, pOf) || depthOf(into, pOf) + 1 + height(room, pOf) > MAX_DEPTH)) return null;
        const from = pOf[room];
        if (from !== undefined) { e.kids[from] = e.kids[from].filter((k) => k !== room); if (!e.kids[from].length) { delete e.kids[from]; delete e.layout[from]; delete e.hall[from]; } }
        if (into) {
          const list = e.kids[into] || [];
          const at = Number.isInteger(op.at) ? clamp(op.at, 0, list.length) : list.length;
          list.splice(at, 0, room);
          e.kids[into] = list;
          if (op.rect && typeof op.rect === 'object') e.rooms[room] = clampKid(op.rect); else delete e.rooms[room];
        } else {
          const top = topOf(e, mem);
          const others = place(e, top.filter((id) => id !== room)); // the others stay where they are
          delete e.rooms[room];
          e.rooms = { ...e.rooms, ...others };
          e.rooms[room] = op.rect && typeof op.rect === 'object' ? clampRoom(op.rect) : place(e, top)[room];
        }
        return next;
      }
      case 'layout': { // how a room lays out the rooms inside it; free starts from where they are now (op.rects, op.hall)
        if (!room || !e.kids[room] || !LAYOUTS.includes(op.layout)) return null;
        if (op.layout === 'row') delete e.layout[room]; else e.layout[room] = op.layout;
        if (op.layout === 'free') {
          const rects = op.rects && typeof op.rects === 'object' ? op.rects : {};
          for (const k of e.kids[room]) if (rects[k] && typeof rects[k] === 'object') e.rooms[k] = clampKid(rects[k]);
          if (op.hall && typeof op.hall === 'object') e.hall[room] = clampKid(op.hall);
        }
        return next;
      }
      case 'hall': // a room's own floor, where you put it (free layout)
        if (!room || !e.kids[room] || !op.rect || typeof op.rect !== 'object') return null;
        e.hall[room] = clampKid(op.rect);
        return next;
      case 'min':
        if (!room || !mem.includes(room)) return null;
        e.min = e.min.filter((x) => x !== room);
        if (op.on !== false) e.min.push(room);
        return next;
      case 'tidy': e.rooms = {}; e.hall = {}; e.layout = {}; e.cam = { ...CAM }; return next; // every room back on the grid (and in rows inside), the view at 100 %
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

  // Can room go into into? (Not itself, not a room inside it, never deeper than MAX_DEPTH.) kids: the view's.
  function canNest(kids, room, into) {
    if (!into || room === into) return false;
    const pOf = parents(kids || {});
    return !under(into, room, pOf) && depthOf(into, pOf) + 1 + height(room, pOf) <= MAX_DEPTH;
  }

  const api = { normalize, place, view, apply, members, arrange, inside, canNest, clampRoom, clampKid, clampCam, zoomAt, fit, CAM, ALL, MAX_ENVS, MAX_DEPTH,
    LAYOUTS, MIN_W, MIN_H, MAX_WH, SPAN, Z_MIN, Z_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockletRooms = api;
})(typeof window !== 'undefined' ? window : this);
