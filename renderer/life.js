// Pet world life: where each pet goes, by what its session does (world.js moves them, one frame at a time).
// Working: to its desk, and types. Thinking: paces in front of its desk. Waiting: steps toward you and jumps.
// Done: celebrates, then wanders. Idle: wanders and rests. Asleep, out of usage or stopped with an error: stays.
// Pure functions: positions are fractions of a room's floor (x, y = where the pet's feet are); px sizes only keep
// distances and speeds real. A pet is { room, x, y, tx, ty, speed, mode: 'rest' | 'walk' | 'desk', until,
// facing: 1 | -1, ps (its last pet state), side }. Shared with the tests, like pets.js.
(function (root) {
  const WALK = 70; // px per second
  const PACE = 30;
  const DESK_W = 112; // px between desks
  const DESK_ROW = 108; // px between desk rows
  const DESK_TOP = 100; // px from the floor's top to the first row (room for a name above the pet)
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Desks in rows along the back wall, one per pet in the room (in a fixed order, so nobody swaps desks).
  function desks(n, w, h) {
    if (n <= 0) return [];
    const perRow = Math.max(1, Math.floor((w - 16) / DESK_W));
    const rows = Math.ceil(n / perRow);
    const room = Math.max(0, h * 0.62 - DESK_TOP); // the desks keep to the back two thirds of the floor
    const gap = rows > 1 ? Math.min(DESK_ROW, room / (rows - 1)) : 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / perRow);
      const inRow = Math.min(perRow, n - r * perRow);
      const c = i % perRow;
      const x = w / 2 + (c - (inRow - 1) / 2) * Math.min(DESK_W, (w - 16) / inRow);
      out.push({ x: clamp(x / w, 0.04, 0.96), y: clamp((DESK_TOP + r * gap) / h, 0.05, 0.9) });
    }
    return out;
  }
  // Where pets wander: in front of the desks (the whole floor when the room is too small for that).
  function lounge(deskList, h) {
    const back = deskList.length ? Math.max(...deskList.map((d) => d.y)) : 0;
    const top = back + 74 / h;
    return top < 0.88 ? top : 0.3;
  }

  // One frame of walking; true once it got there.
  function step(p, dt, w, h) {
    const dx = (p.tx - p.x) * w;
    const dy = (p.ty - p.y) * h;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.5) p.facing = dx < 0 ? -1 : 1;
    const s = p.speed * dt;
    if (dist <= s || dist < 0.5) { p.x = p.tx; p.y = p.ty; return true; }
    p.x += (dx / dist) * (s / w);
    p.y += (dy / dist) * (s / h);
    return false;
  }

  const go = (p, x, y, speed) => { p.tx = clamp(x, 0.04, 0.96); p.ty = clamp(y, 0.03, 0.97); p.speed = speed; p.mode = 'walk'; };
  const stay = (p, now, ms) => { p.tx = p.x; p.ty = p.y; p.mode = 'rest'; p.until = now + ms; };
  const near = (a, b, w, h) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) < 3;
  const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);

  // Got where it was going: what it does there.
  function arrive(p, now, rnd = Math.random) {
    if (p.ps === 'working') { p.mode = 'desk'; return; }
    if (p.ps === 'waiting' || p.ps === 'error' || p.ps === 'asleep') { stay(p, now, Infinity); return; }
    if (p.ps === 'thinking') { stay(p, now, between(rnd, 400, 1300)); return; }
    stay(p, now, between(rnd, 4000, 12000));
  }

  // A free spot in the lounge: the best of a few random tries (farthest from the others).
  function wanderSpot(ctx, rnd) {
    const { w, h, others = [], lounge: top = 0.3 } = ctx;
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 7; i++) {
      const c = { x: between(rnd, 0.08, 0.92), y: between(rnd, Math.min(top, 0.9), 0.95) };
      const d = others.length ? Math.min(...others.map((o) => Math.hypot((o.x - c.x) * w, (o.y - c.y) * h))) : 999;
      if (d > bestD) { bestD = d; best = c; }
    }
    return best;
  }

  // Each tick (and when its session changes): what the pet does next. Returns 'celebrate' when it just finished.
  // ctx: { desk: {x, y}, lounge, w, h, others: [{x, y}] }.
  function think(p, ps, now, ctx, rnd = Math.random) {
    const first = p.ps === undefined;
    const changed = p.ps !== ps;
    p.ps = ps;
    const { desk, w, h } = ctx;
    switch (ps) {
      case 'working':
        if (desk && !near(p, desk, w, h) && !(p.mode === 'walk' && near({ x: p.tx, y: p.ty }, desk, w, h))) go(p, desk.x, desk.y, WALK);
        else if (desk && p.mode !== 'walk') p.mode = 'desk';
        return null;
      case 'thinking': {
        if (!changed && (p.mode === 'walk' || (p.mode === 'rest' && now < p.until))) return null;
        const base = desk ? { x: desk.x, y: Math.min(0.95, desk.y + 50 / h) } : p;
        p.side = -(p.side || 1);
        const far = Math.hypot((base.x - p.x) * w, (base.y - p.y) * h) > 90; // first it walks over, then paces
        go(p, base.x + (p.side * between(rnd, 28, 80)) / w, base.y, far ? WALK : PACE);
        return null;
      }
      case 'waiting': // a step toward you, then it jumps where it is
        if (changed && !first) go(p, p.x, Math.min(0.95, p.y + 60 / h), WALK);
        else if (changed) stay(p, now, Infinity);
        return null;
      case 'error':
      case 'asleep':
        if (changed) stay(p, now, Infinity);
        return null;
      default: // done, idle
        if (changed) {
          stay(p, now, ps === 'done' && !first ? 2600 : between(rnd, 1500, 6000));
          return ps === 'done' && !first ? 'celebrate' : null;
        }
        if (p.mode === 'desk') { stay(p, now, between(rnd, 800, 3000)); return null; } // left its desk: off for a stroll soon
        if (p.mode === 'walk' || now < p.until) return null;
        if (rnd() < 0.55) { const s = wanderSpot(ctx, rnd); go(p, s.x, s.y, WALK); } else stay(p, now, between(rnd, 3000, 9000));
        return null;
    }
  }

  // A desk, seen from the front: the pet sits behind it, its laptop's lid toward you. Constant markup only.
  const DESK_SVG = '<svg viewBox="0 0 64 40" class="desk-svg" aria-hidden="true">' +
    '<rect class="d-lid" x="20" y="4" width="24" height="16" rx="2"/><circle class="d-logo" cx="32" cy="12" r="2.4"/>' +
    '<rect class="d-lid" x="16" y="19" width="32" height="2.6" rx="1"/>' +
    '<rect class="d-top" x="2" y="21" width="60" height="5" rx="2"/>' +
    '<rect class="d-front" x="6" y="26" width="52" height="12" rx="1.5"/></svg>';

  const api = { WALK, PACE, desks, lounge, step, arrive, think, wanderSpot, DESK_SVG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockletLife = api;
})(typeof window !== 'undefined' ? window : this);
