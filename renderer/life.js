// Fullscreen life: where each pet goes, by what its session does (world.js moves them, one frame at a time).
// Working: to its desk, and types. Thinking: paces in front of its desk. Waiting: steps toward you and jumps.
// Done: celebrates, then wanders. Idle, asleep or out of usage: to its bed, and sleeps (without a bed: wanders and
// rests). Stopped with an error: stays.
// Talk: a pet that messages another walks up to it (or to its room's door, for another room), they chat a moment,
// then it goes back to what it was doing.
// Pure functions: positions are fractions of a room's floor (x, y = where the pet's feet are); px sizes only keep
// distances and speeds real. A pet is { room, x, y, tx, ty, speed, mode: 'rest' | 'walk' | 'desk' | 'bed', until,
// facing: 1 | -1, ps (its last pet state), side, toBed }. Shared with the tests, like pets.js.
(function (root) {
  const WALK = 70; // px per second
  const PACE = 30;
  const DESK_W = 112; // px between desks
  const DESK_ROW = 108; // px between desk rows
  const DESK_TOP = 100; // px from the floor's top to the first row (room for a name above the pet)
  const TALK_MS = 2600; // how long they chat
  const BED_W = 86; // px between beds
  const BED_ROW = 64; // px between bed rows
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
  // Beds in rows along the front wall, one per pet (in the same order as the desks); the second row behind the first.
  function beds(n, w, h) {
    if (n <= 0) return [];
    const perRow = Math.max(1, Math.floor((w - 16) / BED_W));
    const rows = Math.ceil(n / perRow);
    const gap = rows > 1 ? Math.min(BED_ROW, (h * 0.32) / (rows - 1)) : 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / perRow);
      const inRow = Math.min(perRow, n - r * perRow);
      const c = i % perRow;
      const x = w / 2 + (c - (inRow - 1) / 2) * Math.min(BED_W, (w - 16) / inRow);
      out.push({ x: clamp(x / w, 0.04, 0.96), y: clamp((h - 16 - r * gap) / h, 0.3, 0.97) });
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

  const go = (p, x, y, speed) => { p.tx = clamp(x, 0.04, 0.96); p.ty = clamp(y, 0.03, 0.97); p.speed = speed; p.mode = 'walk'; p.toBed = false; };
  const stay = (p, now, ms) => { p.tx = p.x; p.ty = p.y; p.mode = 'rest'; p.until = now + ms; };
  const near = (a, b, w, h) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) < 3;
  const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);

  // Got where it was going: what it does there.
  function arrive(p, now, rnd = Math.random) {
    if (p.talk && p.talk.phase === 'go') { // got to the one it talks to: they chat
      stay(p, now, TALK_MS);
      p.talk.phase = 'chat';
      p.talk.until = now + TALK_MS;
      if (p.talk.face) p.facing = p.talk.face;
      return;
    }
    if (p.toBed) { p.toBed = false; p.mode = 'bed'; p.until = Infinity; return; } // tucked in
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

  // To bed (it was asleep already when you came in: it is just there).
  function toBed(p, bed, w, h, first) {
    if (first) { p.x = p.tx = bed.x; p.y = p.ty = bed.y; p.mode = 'bed'; p.until = Infinity; p.toBed = false; return; }
    if (p.mode === 'bed' && near(p, bed, w, h)) return;
    if (p.mode === 'walk' && p.toBed && near({ x: p.tx, y: p.ty }, bed, w, h)) return;
    go(p, bed.x, bed.y, WALK);
    p.toBed = true;
  }

  // Each tick (and when its session changes): what the pet does next. Returns 'celebrate' when it just finished.
  // ctx: { desk: {x, y}, bed: {x, y}, lounge, w, h, others: [{x, y}] }.
  function think(p, ps, now, ctx, rnd = Math.random) {
    if (p.talk) { // a talk comes first; what changed meanwhile is caught up on after it
      if (now < p.talk.until) return null;
      p.talk = null;
      if (p.mode !== 'walk') stay(p, now, 0);
    }
    const first = p.ps === undefined;
    const changed = p.ps !== ps;
    p.ps = ps;
    const { desk, bed, w, h } = ctx;
    if (p.mode === 'bed' && ps !== 'idle' && ps !== 'asleep') { p.mode = 'rest'; p.until = 0; } // up: out of bed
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
        if (changed) stay(p, now, Infinity);
        return null;
      case 'asleep':
        if (bed) toBed(p, bed, w, h, first);
        else if (changed) stay(p, now, Infinity);
        return null;
      case 'idle':
        if (bed) { toBed(p, bed, w, h, first); return null; }
      // falls through: no bed, it wanders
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

  // A talk: walk to spot, face that way when there (1 right, -1 left). to: the other pet's key.
  function startTalk(p, spot, now, face, to) {
    p.talk = { phase: 'go', until: now + 20000, face, to };
    go(p, spot.x, spot.y, WALK);
  }
  // In front of the other pet (its desk is there), a little to this one's side: their names and bubbles stay apart.
  function talkSpot(p, q, w, h) {
    const side = p.x <= q.x ? -1 : 1;
    let x = q.x + (side * 44) / w;
    if (x < 0.04 || x > 0.96) x = q.x - (side * 44) / w;
    const y = q.y + 82 / h <= 0.97 ? q.y + 82 / h : q.y - 82 / h; // behind it when it stands at the front wall
    return { x: clamp(x, 0.04, 0.96), y: clamp(y, 0.03, 0.97) };
  }
  // The door toward another room: the edge of the floor facing it (dx, dy: where that room is, in px).
  function doorSpot(p, dx, dy) {
    if (Math.abs(dx) >= Math.abs(dy)) return { x: dx < 0 ? 0.05 : 0.95, y: clamp(p.y, 0.3, 0.95) };
    return { x: clamp(p.x, 0.08, 0.92), y: dy < 0 ? 0.06 : 0.96 };
  }

  // A desk, seen from the front: the pet sits behind it, its laptop's lid toward you. Constant markup only.
  const DESK_SVG = '<svg viewBox="0 0 64 40" class="desk-svg" aria-hidden="true">' +
    '<rect class="d-lid" x="20" y="4" width="24" height="16" rx="2"/><circle class="d-logo" cx="32" cy="12" r="2.4"/>' +
    '<rect class="d-lid" x="16" y="19" width="32" height="2.6" rx="1"/>' +
    '<rect class="d-top" x="2" y="21" width="60" height="5" rx="2"/>' +
    '<rect class="d-front" x="6" y="26" width="52" height="12" rx="1.5"/></svg>';

  // A letter flying to a pet in another room. Constant markup only.
  const MAIL_SVG = '<svg viewBox="0 0 20 14" class="mail-svg" aria-hidden="true"><rect class="m-env" x="1" y="1" width="18" height="12" rx="2"/>' +
    '<path class="m-flap" d="M1.8 2.2l8.2 6L18.2 2.2"/></svg>';

  // A bed, seen from the front: its headboard and pillow behind the pet, a blanket on it. Constant markup only.
  const BED_SVG = '<svg viewBox="0 0 70 44" class="bed-svg" aria-hidden="true">' +
    '<rect class="b-head" x="6" y="1" width="58" height="26" rx="9"/>' +
    '<rect class="b-pillow" x="19" y="9" width="32" height="11" rx="5.5"/>' +
    '<rect class="b-frame" x="2" y="23" width="66" height="13" rx="4.5"/>' +
    '<rect class="b-blanket" x="5" y="25" width="60" height="8" rx="3.5"/>' +
    '<rect class="b-leg" x="7" y="35" width="5" height="7" rx="1.5"/><rect class="b-leg" x="58" y="35" width="5" height="7" rx="1.5"/></svg>';

  const api = { WALK, PACE, TALK_MS, desks, beds, lounge, step, arrive, think, wanderSpot, startTalk, talkSpot, doorSpot, DESK_SVG, BED_SVG, MAIL_SVG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockletLife = api;
})(typeof window !== 'undefined' ? window : this);
