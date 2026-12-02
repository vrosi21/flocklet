// Pet world: a fullscreen mode in its own window (?view=world). Every board is a room, plus Main's; a board's
// sessions are pets in its room, with their names above them (the toolbar hides them). Click a pet: its chat.
// Its arrow or right-click: its card. Drag a pet to another room and its session moves to that board, so the
// normal view shows the same change. Drag a room by its name to move it, by its corner to resize it; main.js
// keeps each room's place (fractions of the map, so any screen size works). Esc or Back: the normal view.
// The pets live (life.js decides where each goes): to their desks to work, pacing while they think, a step toward
// you when they need you; subagents trail their pet as little ones. When a session messages another (or starts one),
// its pet walks over and they chat (speech bubbles, never the words); for another room, it goes to the door and a
// letter flies over.
// The world is a canvas (rooms.js): rooms go anywhere; drag the floor (or with the middle button) to look around,
// the wheel to zoom, Fit to see every room. Each room wears its board's style (palette, look, light or dark).
// Loaded after app.js and uses its globals (state, api, VIEW, h, pet, icon, kbd, P, T, petColor, card, emote,
// sessionMenu, closeMenu, bubbleOf, bubbleSig, seenBubbles, dockWord, WAIT_LABEL, boardSquare, systemDark).
(function () {
  if (VIEW !== 'world') return;
  const START_PX = 6; // a press that moves less than this is a click
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  const R = window.FlockletRooms;

  const bar = h('div', { class: 'wtools' });
  const plane = h('div', { class: 'wplane' }); // the canvas: the rooms are on it, the camera moves and scales it
  const map = h('div', { class: 'wmap' }, plane);
  const root = h('div', { id: 'world', class: 'world' }, bar, map);
  document.body.append(root);

  const L = window.FlockletLife;
  const life = new Map(); // session key -> its pet in the world (life.js): room, where it stands, where it goes
  const floors = new Map(); // room id -> { w, h, lounge }: its floor in px, and where pets wander
  const deskOf = new Map(); // session key -> its desk { x, y } (fractions of its room's floor)
  const elOf = new Map(); // session key -> its pet's element (rebuilt every render)
  const deskEls = new Map(); // session key -> its desk's element
  const zOrder = []; // room ids; the one you touched last is on top
  const localRects = new Map(); // room id -> the rect you just gave it, until main sends it back
  let open = null; // the pet whose card shows
  let press = null; // a press on a pet or a room, not yet moved far enough
  let drag = null;
  let swallow = false; // the click that ends a drag is not a click
  let missed = false; // a render that waited for a drag to end
  let cam = null; // where you look ({ x, y, z }, rooms.js): from main when the world opens, then yours

  const rooms = (ui) => [{ id: 'main', name: 'Main', board: null }, ...(ui.boards || []).map((b) => ({ id: b.id, name: b.name, board: b }))];
  const pets = () => state.cards.filter((c) => c.group === 'active');
  const roomOf = (c, ids) => (c.board && ids.has(c.board) ? c.board : 'main');
  const rectOf = (id) => localRects.get(id) || (state.ui.world && state.ui.world.rooms[id]) || { x: 0.02, y: 0.02, w: 0.3, h: 0.3 };
  const hash = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };

  // A new pet's spot: near the middle of the floor, with room around it (a fine grid of points: far enough from
  // the pets already there, then the closest to the middle; its key breaks ties).
  function freeSpot(room, key, taken, aspect, floorH) {
    const k = hash(key);
    const room1 = Math.min(0.45, 110 / Math.max(1, floorH)); // about one pet and its name apart
    let best = null;
    let bestS = -Infinity;
    for (let gy = 0; gy < 9; gy++) {
      for (let gx = 0; gx < 13; gx++) {
        const x = 0.1 + (gx * 0.8) / 12;
        const y = 0.28 + (gy * 0.64) / 8;
        const near = taken.length ? Math.min(...taken.map((t) => Math.hypot((t.x - x) * aspect, t.y - y))) : 1;
        const s = Math.min(near, room1) * 4 - Math.hypot((x - 0.5) * aspect, y - 0.6) + ((k >> ((gx + gy * 5) % 24)) & 7) / 900;
        if (s > bestS) { bestS = s; best = { x, y }; }
      }
    }
    return { room, ...best };
  }
  // A dropped pet does not stand on another one: it steps aside.
  function aside(room, key, s, floor) {
    const others = [...life].filter(([k, t]) => k !== key && t.room === room).map(([, t]) => t);
    const hit = (x, y) => others.some((t) => Math.abs((t.x - x) * floor.width) < 64 && Math.abs((t.y - y) * floor.height) < 70);
    for (const dx of [0, 72, -72, 144, -144, 216, -216]) {
      const x = clamp(s.x + dx / floor.width, 0.05, 0.95);
      if (!hit(x, s.y)) return { ...s, x };
    }
    return s;
  }

  const zOf = (p) => 10 + Math.round(p.y * 1000); // nearer the front of the room is in front
  function petEl(c, p, names) {
    const b = bubbleOf(c);
    const kids = Math.max(0, c.subagents || 0);
    const unseen = b && seenBubbles.get(c.key) !== bubbleSig(c);
    const word = c.state === 'waiting' && c.waiting ? (WAIT_LABEL[c.waiting.kind] || 'Needs you') : dockWord(c);
    const on = open === c.key;
    return h('div', { class: `wpet ${c.state} ${looks(p)}${c.limited ? ' limited' : ''}${on ? ' on' : ''}${c.canJump ? ' canjump' : ''}`,
      style: `${petColor(c)};left:${pct(p.x)};top:${pct(p.y)};z-index:${zOf(p)}`, 'data-k': c.key, role: 'button', tabindex: '0',
      title: `${c.name}: ${word}${kids ? ` (+${kids} subagent${kids > 1 ? 's' : ''})` : ''} · ${c.canJump ? 'click: open the chat · arrow: details' : 'click: details'} · drag: move to another room`,
      'aria-label': `${c.name}: ${word}`,
      onclick: () => { if (!swallow) tap(c); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(c); } },
      onmouseenter: () => { if (!drag) markSeen(c); },
      oncontextmenu: (e) => sessionMenu(e, c, 'world') },
    names && h('span', { class: 'wname' }, c.name),
    h('span', { class: 'wbody' },
      c.review ? patBtn(c) : unseen && h('span', { class: `bubble ${c.limited ? 'limited' : c.state}` }, b),
      h('span', { class: 'dinfo', 'aria-hidden': 'true', title: on ? 'Hide the details' : 'Details',
        onclick: (e) => { e.stopPropagation(); details(c.key); } }, icon(on ? 'down' : 'up')),
      pet(c.pet, P.petState(c), { 'data-key': c.key }),
      sayEl(p, Date.now()),
      kids > 0 && h('span', { class: 'wkids', 'aria-hidden': 'true' },
        Array.from({ length: Math.min(3, kids) }, (_, i) => h('span', { class: 'wkid', style: `--i:${i}` }, pet(c.pet, 'working'))),
        kids > 3 && h('span', { class: 'wkidn' }, `+${kids - 3}`))),
    h('span', { class: `dbar ${c.limited ? 'limited' : c.state}` }));
  }
  // its classes from what it does: walking (and which way), pacing, at its desk, its pet state
  const looks = (p) => `s-${p.ps || 'idle'}${p.mode === 'walk' ? ' walking' : ''}${p.mode === 'walk' && p.speed < L.WALK ? ' pace' : ''}${p.facing < 0 ? ' left' : ''}${p.mode === 'desk' ? ' atdesk' : ''}`;

  function roomEl(r, mine, names, box) {
    const rect = rectOf(r.id);
    const t = r.board && r.board.theme; // its board's style (Main's room has the window's own)
    const w = Math.max(1, rect.w * box.width);
    const fh = Math.max(1, rect.h * box.height - 38); // the floor, below the room's name
    const aspect = w / fh;
    // a desk for every pet here, in a fixed order (by session), so nobody swaps desks when one leaves its own
    const byKey = [...mine].sort((a, b) => (a.key < b.key ? -1 : 1));
    const dl = L.desks(byKey.length, w, fh);
    byKey.forEach((c, i) => deskOf.set(c.key, dl[i]));
    floors.set(r.id, { w, h: fh, lounge: L.lounge(dl, fh) });
    const now = Date.now();
    const taken = [...life.values()].filter((p) => p.room === r.id);
    const kids = mine.map((c) => {
      let p = life.get(c.key);
      if (!p || p.room !== r.id) { // new here: a free spot, a moment to look around
        const s = freeSpot(r.id, c.key, taken, aspect, fh);
        p = { ...s, tx: s.x, ty: s.y, speed: 0, mode: 'rest', until: now + 600 + Math.random() * 1400, facing: 1, ps: p ? p.ps : undefined };
        life.set(c.key, p);
        taken.push(p);
      }
      return petEl(c, p, names);
    });
    const deskKids = byKey.map((c) => {
      const d = deskOf.get(c.key);
      return h('span', { class: `wdesk${deskOn(c.key) ? ' on' : ''}`, 'data-desk': c.key, style: `left:${pct(d.x)};top:${pct(d.y)};z-index:${zOf(d) + 1}` });
    });
    const waiting = mine.filter((c) => c.state === 'waiting').length;
    return h('section', { class: `room${r.board ? '' : ' home'}`, 'data-room': r.id,
      ...(t ? { 'data-palette': t.palette, 'data-look': t.look, 'data-mode': T.resolveMode(t, systemDark()) } : {}),
      style: `left:${pct(rect.x)};top:${pct(rect.y)};width:${pct(rect.w)};height:${pct(rect.h)};z-index:${1 + zOrder.indexOf(r.id)}` },
    h('header', { class: 'rhead', title: `${r.name}: drag to move this room` },
      r.board ? boardSquare(r.board) : h('span', { class: 'bsq home' }, icon('home')),
      h('span', { class: 'rname' }, r.name),
      waiting > 0 && h('span', { class: 'rwait', title: `${waiting} need${waiting > 1 ? '' : 's'} you` }, String(waiting)),
      h('span', { class: 'rcount', title: `${mine.length} session${mine.length === 1 ? '' : 's'}` }, String(mine.length))),
    h('div', { class: 'rfloor' }, kids.length ? [...deskKids, ...kids] : h('span', { class: 'rempty' }, 'No one here. Drag a pet in.')),
    h('span', { class: 'rgrow', title: 'Drag to resize this room' }));
  }

  function tools(names) {
    return [
      h('span', { class: 'wtitle' }, icon('fullscreen'), 'Pet world'),
      h('span', { class: 'whint' }, 'Click a pet: its chat · drag a pet to another room · drag a room by its name or corner · drag the floor to look around, wheel to zoom'),
      h('span', { class: 'spacer' }),
      h('div', { class: 'wzoom', role: 'group', 'aria-label': 'Zoom' },
        h('button', { class: 'wtbtn sq', title: 'Zoom out (-)', 'aria-label': 'Zoom out', onclick: () => zoomBy(1 / 1.25) }, icon('minus')),
        h('button', { class: 'wtbtn zpct', title: 'Back to 100 % (0)', onclick: () => zoomTo(1) }, `${Math.round(cam.z * 100)}%`),
        h('button', { class: 'wtbtn sq', title: 'Zoom in (+)', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.25) }, icon('plus'))),
      h('button', { class: 'wtbtn', title: 'Show every room (F)', onclick: fitAll }, icon('fit'), 'Fit'),
      h('button', { class: 'wtbtn', title: 'Put every room back on a tidy grid, and the view back to 100 %',
        onclick: () => { cam = { ...R.CAM }; applyCam(true, true); api.world({ op: 'tidy' }); } }, icon('layers'), 'Tidy rooms'),
      h('button', { class: `wtbtn names${names ? ' on' : ''}`, 'aria-pressed': names ? 'true' : 'false',
        title: names ? 'Hide the names above the pets' : 'Show the names above the pets',
        onclick: () => api.world({ op: 'names', on: !names }) }, icon('tag'), names ? 'Names on' : 'Names off'),
      h('button', { class: 'wtbtn primary', title: 'Back to the normal view (Esc)', onclick: () => api.world({ op: 'close' }) },
        icon('fullscreenExit'), 'Back', kbd('Esc')),
    ];
  }

  window.renderWorld = function () {
    if (!state) return;
    if (drag) { missed = true; return; }
    const ui = state.ui;
    if (!cam) cam = R.clampCam(ui.world && ui.world.cam);
    const names = !(ui.world && ui.world.names === false);
    const list = rooms(ui);
    const ids = new Set(list.map((r) => r.id));
    for (const r of list) if (!zOrder.includes(r.id)) zOrder.push(r.id);
    for (let i = zOrder.length - 1; i >= 0; i--) if (!ids.has(zOrder[i])) zOrder.splice(i, 1);
    for (const [id, rect] of localRects) {
      const saved = ui.world && ui.world.rooms[id];
      if (!ids.has(id) || (saved && ['x', 'y', 'w', 'h'].every((k) => Math.abs(saved[k] - rect[k]) < 1e-4))) localRects.delete(id);
    }
    const all = pets();
    if (open && !all.some((c) => c.key === open)) open = null;
    const live = new Set(all.map((c) => c.key));
    for (const k of [...life.keys()]) if (!live.has(k)) { life.delete(k); deskOf.delete(k); }
    const box = map.getBoundingClientRect();
    bar.replaceChildren(...tools(names));
    const focusKey = document.activeElement && document.activeElement.closest && document.activeElement.closest('.wpet') ? document.activeElement.dataset.k : null;
    plane.replaceChildren(...list.map((r) => roomEl(r, all.filter((c) => roomOf(c, ids) === r.id), names, box)));
    map.replaceChildren(plane, ...[popEl(all)].filter(Boolean));
    if (focusKey) { const el = map.querySelector(`.wpet[data-k="${CSS.escape(focusKey)}"]`); if (el) el.focus(); }
    elOf.clear();
    deskEls.clear();
    for (const el of map.querySelectorAll('.wpet[data-k]')) elOf.set(el.dataset.k, el);
    for (const el of map.querySelectorAll('.wdesk[data-desk]')) {
      el.innerHTML = L.DESK_SVG; // constant markup only
      deskEls.set(el.dataset.desk, el);
    }
    applyCam(false);
    talks();
    tick();
  };

  // ---- life: a tick decides, frames walk ----
  const deskOn = (key) => { const p = life.get(key); return !!p && p.mode === 'desk' && p.ps === 'working'; };
  function paint(key, p) {
    const el = elOf.get(key);
    if (el) {
      el.style.left = pct(p.x);
      el.style.top = pct(p.y);
      el.style.zIndex = String(zOf(p));
      const keep = [...el.classList].filter((k) => !/^s-|^(walking|pace|left|atdesk)$/.test(k));
      el.className = `${keep.join(' ')} ${looks(p)}`;
      const body = el.querySelector(':scope > .wbody');
      const was = body && body.querySelector(':scope > .wsay');
      const say = sayOf(p, Date.now());
      if (body && (was ? was.dataset.say : null) !== say) { if (was) was.remove(); if (say) body.append(sayEl(p, Date.now())); }
    }
    const d = deskEls.get(key);
    if (d) d.classList.toggle('on', deskOn(key));
  }
  let raf = 0;
  let last = 0;
  function frame(t) {
    raf = 0;
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60;
    last = t;
    let moving = false;
    const now = Date.now();
    for (const [key, p] of life) {
      if (p.mode !== 'walk' || (drag && drag.key === key)) continue;
      const f = floors.get(p.room);
      if (!f) continue;
      if (L.step(p, dt, f.w, f.h)) { L.arrive(p, now); chatStarted(key, p, now); } else moving = true;
      paint(key, p);
    }
    if (moving) raf = requestAnimationFrame(frame); else last = 0;
  }
  function tick() {
    if (!state || (drag && drag.kind !== 'pan')) return; // a pet or a room in hand: they wait
    const now = Date.now();
    let walk = false;
    for (const c of pets()) {
      const p = life.get(c.key);
      const f = p && floors.get(p.room);
      if (!f) continue;
      const others = [...life].filter(([k, o]) => k !== c.key && o.room === p.room).map(([, o]) => ({ x: o.tx, y: o.ty }));
      const ev = L.think(p, P.petState(c), now, { desk: deskOf.get(c.key), lounge: f.lounge, w: f.w, h: f.h, others });
      if (ev === 'celebrate' && state.ui.emotes !== false && !still()) {
        emote(c.key, 'twirl');
        setTimeout(() => emote(c.key, 'sparkle'), 1300);
      }
      if (p.mode === 'walk' && still()) { p.x = p.tx; p.y = p.ty; L.arrive(p, now); } // no walking: it is just there
      chatStarted(c.key, p, now);
      if (p.mode === 'walk') walk = true;
      paint(c.key, p);
    }
    if (walk && !raf) raf = requestAnimationFrame(frame);
  }
  setInterval(tick, 400);

  // ---- talk: who -> whom from main (store.talksNow), never the words ----
  const seenTalks = new Set();
  const openedAt = Date.now();
  const sayOf = (p, now) => (p.talk && p.talk.phase === 'chat' ? 'say' : p.reply && now >= p.reply.at && now < p.reply.until ? 'reply' : null);
  function sayEl(p, now) {
    const say = sayOf(p, now);
    return say && h('span', { class: `wsay${say === 'reply' ? ' reply' : ''}`, 'data-say': say, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  }
  const centerOf = (id) => { const r = rectOf(id); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
  function talks() {
    const now = Date.now();
    const box = map.getBoundingClientRect();
    for (const t of state.talks || []) {
      if (seenTalks.has(t.id)) continue;
      if (t.at < openedAt - 8000) { seenTalks.add(t.id); continue; } // before you came in
      const p = life.get(t.from);
      const q = life.get(t.to);
      if (!q) { if (now - t.at > 20000) seenTalks.add(t.id); continue; } // a session just started: wait for its pet
      seenTalks.add(t.id);
      const f = p && floors.get(p.room);
      if (!f || p.talk || (drag && drag.key === t.from)) continue; // one talk at a time
      if (p.room === q.room) {
        const s = L.talkSpot(p, q, f.w, f.h);
        L.startTalk(p, s, now, q.x >= s.x ? 1 : -1, t.to);
      } else { // another room: to the door that faces it; a letter flies over from there
        const a = centerOf(p.room);
        const b = centerOf(q.room);
        const dx = (b.x - a.x) * box.width;
        L.startTalk(p, L.doorSpot(p, dx, (b.y - a.y) * box.height), now, dx >= 0 ? 1 : -1, t.to);
        p.talk.far = true;
      }
    }
  }
  // They got there: the other one turns to listen and answers (or the letter flies to it, in another room).
  function chatStarted(key, p, now) {
    if (!p.talk || p.talk.phase !== 'chat' || p.talk.shown) return;
    p.talk.shown = true;
    const q = life.get(p.talk.to);
    if (!q) return;
    if (!p.talk.far) {
      if (q.mode !== 'walk') q.facing = p.x <= q.x ? -1 : 1;
      q.reply = { at: now + 1100, until: now + L.TALK_MS + 300 };
      paint(p.talk.to, q);
      return;
    }
    const to = p.talk.to;
    letter(key, to, () => {
      const t = Date.now();
      q.reply = { at: t, until: t + 1800 };
      if (state.ui.emotes !== false && !still()) emote(to, 'hop');
      paint(to, q);
    });
  }
  // A letter from one pet to another, over the rooms (in the world's own layer: renders leave it alone).
  function letter(from, to, done) {
    const a = elOf.get(from);
    const b = elOf.get(to);
    if (!a || !b || still()) { done(); return; }
    const ra = a.querySelector('.wbody').getBoundingClientRect();
    const rb = b.querySelector('.wbody').getBoundingClientRect();
    const x0 = ra.left + ra.width / 2;
    const y0 = ra.top;
    const dx = rb.left + rb.width / 2 - x0;
    const dy = rb.top - y0;
    const lift = Math.min(180, 50 + Math.hypot(dx, dy) * 0.2);
    const m = h('span', { class: 'wmail', style: `left:${x0}px;top:${y0}px` });
    m.innerHTML = L.MAIL_SVG; // constant markup only
    root.append(m);
    m.animate([
      { transform: 'translate(-50%, -50%) rotate(-10deg) scale(0.6)', opacity: 0 },
      { transform: `translate(-50%, -50%) translate(${dx * 0.15}px, ${dy * 0.15 - lift * 0.5}px) rotate(-4deg)`, opacity: 1, offset: 0.15 },
      { transform: `translate(-50%, -50%) translate(${dx / 2}px, ${dy / 2 - lift}px) rotate(6deg)`, offset: 0.5 },
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(0deg) scale(0.8)`, opacity: 1 },
    ], { duration: 1300, easing: 'ease-in-out' }).finished.then(() => { m.remove(); done(); }, () => { m.remove(); done(); });
  }

  // ---- the camera: drag the floor to look around, the wheel to zoom ----
  let camSave = 0;
  let glideT = 0;
  function applyCam(save = true, glide = false) {
    if (!cam) return;
    plane.classList.toggle('glide', glide && !still());
    plane.style.transform = `translate(${(cam.x * 100).toFixed(4)}%, ${(cam.y * 100).toFixed(4)}%) scale(${cam.z})`;
    const box = map.getBoundingClientRect();
    map.style.setProperty('--gx', `${(cam.x * box.width).toFixed(1)}px`);
    map.style.setProperty('--gy', `${(cam.y * box.height).toFixed(1)}px`);
    root.style.setProperty('--gz', String(cam.z));
    const zl = bar.querySelector('.zpct');
    if (zl) zl.textContent = `${Math.round(cam.z * 100)}%`;
    clearTimeout(glideT);
    if (glide && !still()) glideT = setTimeout(() => { plane.classList.remove('glide'); placePop(); }, 280); // the card follows after
    else placePop();
    if (save) { clearTimeout(camSave); camSave = setTimeout(() => api.world({ op: 'cam', cam }), 500); }
  }
  // Zoom to z around a point of the map (fractions; its middle when not given).
  function zoomTo(z, sx, sy) {
    const glide = sx === undefined;
    cam = R.zoomAt(cam, z, glide ? 0.5 : sx, glide ? 0.5 : sy);
    applyCam(true, glide);
  }
  const zoomBy = (k, sx, sy) => zoomTo(cam.z * k, sx, sy);
  function fitAll() {
    cam = R.fit(Object.fromEntries(rooms(state.ui).map((r) => [r.id, rectOf(r.id)])));
    applyCam(true, true);
  }
  map.addEventListener('wheel', (e) => {
    if (!cam || (e.target instanceof Element && e.target.closest('.wpop'))) return; // the card scrolls itself
    e.preventDefault();
    if (drag && drag.kind !== 'pan') return;
    const box = map.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.height : 1;
    const dx = e.deltaX * unit;
    const dy = e.deltaY * unit;
    if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) { // a touchpad's sideways swipe (or Shift + wheel): look sideways
      cam = R.clampCam({ ...cam, x: cam.x - dx / box.width });
      applyCam();
      return;
    }
    // the wheel, or a touchpad's pinch (Ctrl): zoom where the pointer is
    zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)), (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  }, { passive: false });
  map.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no autoscroll
  function zoomKey(e) {
    if (e.altKey || e.metaKey || drag || !cam) return;
    const k = e.key;
    if (k === '+' || k === '=') zoomBy(1.25);
    else if (k === '-' || k === '_') zoomBy(1 / 1.25);
    else if (k === '0') zoomTo(1);
    else if ((k === 'f' || k === 'F') && !e.ctrlKey) fitAll();
    else return;
    e.preventDefault();
  }

  // ---- a pet's card ----
  function popEl(all) {
    const c = open && all.find((x) => x.key === open);
    if (!c) return null;
    return h('div', { class: 'wpop', role: 'dialog', 'aria-label': c.name }, card(c, 0));
  }
  function placePop() {
    const pop = map.querySelector('.wpop');
    const pe = pop && map.querySelector(`.wpet[data-k="${CSS.escape(open)}"]`);
    if (!pe) return;
    const box = map.getBoundingClientRect();
    const r = pe.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    let top = r.top - box.top - pr.height - 8;
    if (top < 6) top = r.bottom - box.top + 8;
    pop.style.left = `${clamp(r.left - box.left + r.width / 2 - pr.width / 2, 6, box.width - pr.width - 6)}px`;
    pop.style.top = `${clamp(top, 6, box.height - pr.height - 6)}px`;
  }
  function details(key) {
    open = open === key ? null : key;
    const c = open && pets().find((x) => x.key === open);
    if (c) seenBubbles.set(c.key, bubbleSig(c));
    window.renderWorld();
  }
  window.worldDetails = details;
  // Click a pet: a quick hop, and you are in its chat (Claude comes in front of this window).
  function tap(c) {
    if (!c.canJump) { details(c.key); return; }
    seenBubbles.set(c.key, bubbleSig(c));
    if (!still()) emote(c.key, 'hop');
    api.jump(c.hostId);
  }

  // ---- drags: a pet to another room (or another spot in its own), a room by its name or its corner ----
  function raise(id) {
    const i = zOrder.indexOf(id);
    if (i < 0) return;
    zOrder.splice(i, 1);
    zOrder.push(id);
    for (const el of map.querySelectorAll('.room[data-room]')) el.style.zIndex = String(1 + zOrder.indexOf(el.dataset.room));
  }
  function roomAt(x, y) {
    let best = null;
    for (const el of map.querySelectorAll('.room[data-room]')) {
      const r = el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      if (!best || zOrder.indexOf(el.dataset.room) > zOrder.indexOf(best.dataset.room)) best = el;
    }
    return best;
  }
  function begin(e) {
    const p = press;
    press = null;
    closeMenu();
    if (p.kind === 'pan') {
      drag = { ...p, cam0: { ...cam }, box: map.getBoundingClientRect() };
      document.documentElement.classList.add('panning');
      step(e);
      return;
    }
    if (p.kind === 'pet') {
      const el = map.querySelector(`.wpet[data-k="${CSS.escape(p.key)}"]`);
      if (!el) return;
      open = null;
      map.querySelector('.wpop')?.remove();
      const r = el.getBoundingClientRect();
      const fly = el.cloneNode(true);
      fly.classList.add('flying');
      fly.classList.remove('on');
      fly.style.setProperty('--fz', String(cam.z)); // as big as the pets you see
      fly.style.left = `${r.left + r.width / 2}px`;
      fly.style.top = `${r.bottom}px`;
      root.append(fly);
      el.classList.add('ghosting');
      document.documentElement.classList.add('carrying');
      drag = { ...p, el, fly, dx: r.left + r.width / 2 - p.x, dy: r.bottom - p.y };
    } else {
      raise(p.id);
      drag = { ...p, el: map.querySelector(`.room[data-room="${CSS.escape(p.id)}"]`), from: { ...rectOf(p.id) }, box: map.getBoundingClientRect() };
      if (!drag.el) { drag = null; return; }
      drag.el.classList.add(p.kind === 'grow' ? 'sizing' : 'moving');
    }
    step(e);
  }
  function step(e) {
    const d = drag;
    if (d.kind === 'pan') {
      cam = R.clampCam({ ...d.cam0, x: d.cam0.x + (e.clientX - d.x) / d.box.width, y: d.cam0.y + (e.clientY - d.y) / d.box.height });
      applyCam(false);
      return;
    }
    if (d.kind === 'pet') {
      d.fly.style.left = `${e.clientX + d.dx}px`;
      d.fly.style.top = `${e.clientY + d.dy}px`;
      const over = roomAt(e.clientX, e.clientY);
      for (const el of map.querySelectorAll('.room.target')) if (el !== over) el.classList.remove('target');
      if (over) over.classList.add('target');
      return;
    }
    const fx = (e.clientX - d.x) / (d.box.width * cam.z); // the pointer moves on the screen; the room on the canvas
    const fy = (e.clientY - d.y) / (d.box.height * cam.z);
    const f = d.from;
    let r;
    if (d.kind === 'room') {
      r = R.clampRoom({ ...f, x: f.x + fx, y: f.y + fy });
    } else {
      r = { ...f, w: clamp(f.w + fx, R.MIN_W, Math.min(R.MAX_WH, 1 + R.SPAN - f.x)), h: clamp(f.h + fy, R.MIN_H, Math.min(R.MAX_WH, 1 + R.SPAN - f.y)) };
    }
    d.rect = r;
    Object.assign(d.el.style, { left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) });
  }
  function land(e, cancel) {
    const d = drag;
    drag = null;
    document.documentElement.classList.remove('carrying', 'panning');
    for (const el of map.querySelectorAll('.room.target')) el.classList.remove('target');
    if (d.kind === 'pan') {
      if (cancel) cam = d.cam0;
      applyCam(true);
    } else if (d.kind === 'pet') {
      d.fly.remove();
      d.el.classList.remove('ghosting');
      const over = !cancel && roomAt(e.clientX, e.clientY);
      const c = pets().find((x) => x.key === d.key);
      if (over && c) {
        const floor = over.querySelector('.rfloor').getBoundingClientRect(); // on the screen (zoomed)
        const to = over.dataset.room;
        const from = life.get(d.key);
        const fl = floors.get(to); // on the canvas
        const s = aside(to, d.key, { room: to,
          x: clamp((e.clientX + d.dx - floor.left) / floor.width, 0.05, 0.95),
          y: clamp((e.clientY + d.dy - floor.top) / floor.height, 0.22, 0.97) }, fl ? { width: fl.w, height: fl.h } : floor);
        // put down: it looks around a moment before it gets back to what it was doing
        life.set(d.key, { ...(from || { facing: 1 }), ...s, tx: s.x, ty: s.y, speed: 0, mode: 'rest', until: Date.now() + 1500, ps: from ? from.ps : undefined });
        if (!from || from.room !== to) api.board({ op: 'move', id: to === 'main' ? null : to, keep: true, items: { keys: [d.key], name: c.name } });
        if (state.ui.emotes !== false && !still()) setTimeout(() => emote(d.key, from && from.room !== to ? 'heart' : 'hop'), 120);
        if (from && from.room !== to) {
          // show it in its new room now; main's state follows in a moment
          state = { ...state, cards: state.cards.map((x) => (x.key === d.key ? { ...x, board: to === 'main' ? null : to } : x)) };
        }
      }
    } else {
      d.el.classList.remove('moving', 'sizing');
      if (!cancel && d.rect) {
        localRects.set(d.id, d.rect);
        api.world({ op: 'room', id: d.id, rect: d.rect });
      }
    }
    missed = false;
    window.renderWorld();
  }

  map.addEventListener('pointerdown', (e) => {
    swallow = false;
    if (drag || !state || !cam) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('.wpop, .ctxmenu')) return;
    if (e.button === 1) { press = { kind: 'pan', x: e.clientX, y: e.clientY, pid: e.pointerId }; return; } // middle button: look around
    if (e.button !== 0 || t.closest('.dinfo, .patme')) return;
    const pe = t.closest('.wpet[data-k]');
    const room = t.closest('.room[data-room]');
    if (pe) press = { kind: 'pet', key: pe.dataset.k };
    else if (room && t.closest('.rgrow')) press = { kind: 'grow', id: room.dataset.room };
    else if (room && t.closest('.rhead')) press = { kind: 'room', id: room.dataset.room };
    else { press = { kind: 'pan' }; if (room) raise(room.dataset.room); } // the bare floor or the map: look around
    Object.assign(press, { x: e.clientX, y: e.clientY, pid: e.pointerId });
    if (press.kind === 'room' || press.kind === 'grow') raise(press.id);
  });
  window.addEventListener('pointermove', (e) => {
    if (drag) { if (e.buttons === 0) { land(e, false); swallow = true; return; } step(e); return; }
    if (!press || e.pointerId !== press.pid) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) >= START_PX) begin(e);
  });
  window.addEventListener('pointerup', (e) => {
    press = null;
    if (!drag) return;
    land(e, false);
    swallow = true;
    setTimeout(() => { swallow = false; }, 0); // no click follows when the pointer moved between elements
  });
  window.addEventListener('click', (e) => {
    if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); return; }
    // a click on the bare floor or the map closes the card
    if (open && !e.target.closest('.wpop, .wpet, .ctxmenu')) { open = null; window.renderWorld(); }
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') { zoomKey(e); return; }
    if (drag) { land(e, true); return; }
    if (document.querySelector('.ctxmenu')) { closeMenu(); return; }
    if (open) { open = null; window.renderWorld(); return; }
    api.world({ op: 'close' });
  });
  window.addEventListener('resize', () => { if (state) window.renderWorld(); });
})();
