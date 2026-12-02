// Pet world: a fullscreen mode in its own window (?view=world). Every board is a room, plus Main's; a board's
// sessions are pets in its room, with their names above them (the toolbar hides them). Click a pet: its chat.
// Its arrow or right-click: its card. Drag a pet to another room and its session moves to that board, so the
// normal view shows the same change. Drag a room by its name to move it, by its corner to resize it; main.js
// keeps each room's place (fractions of the map, so any screen size works). Esc or Back: the normal view.
// The pets live (life.js decides where each goes): to their desks to work, pacing while they think, a step toward
// you when they need you; subagents trail their pet as little ones.
// Loaded after app.js and uses its globals (state, api, VIEW, h, pet, icon, kbd, P, T, petColor, card, emote,
// sessionMenu, closeMenu, bubbleOf, bubbleSig, seenBubbles, dockWord, WAIT_LABEL, boardSquare).
(function () {
  if (VIEW !== 'world') return;
  const START_PX = 6; // a press that moves less than this is a click
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  const MIN_W = 0.12, MIN_H = 0.16; // as src/world.js

  const bar = h('div', { class: 'wtools' });
  const map = h('div', { class: 'wmap' });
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

  const rooms = (ui) => [{ id: 'main', name: 'Main', board: null }, ...(ui.boards || []).map((b) => ({ id: b.id, name: b.name, board: b }))];
  const pets = () => state.cards.filter((c) => c.group === 'active');
  const roomOf = (c, ids) => (c.board && ids.has(c.board) ? c.board : 'main');
  const rectOf = (id) => localRects.get(id) || (state.ui.world && state.ui.world.rooms[id]) || { x: 0.02, y: 0.02, w: 0.3, h: 0.3 };
  const accentOf = (b) => {
    const pal = b && b.theme && T.PALETTES.find((p) => p.id === b.theme.palette);
    return pal ? pal.swatch.accent : null;
  };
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
      kids > 0 && h('span', { class: 'wkids', 'aria-hidden': 'true' },
        Array.from({ length: Math.min(3, kids) }, (_, i) => h('span', { class: 'wkid', style: `--i:${i}` }, pet(c.pet, 'working'))),
        kids > 3 && h('span', { class: 'wkidn' }, `+${kids - 3}`))),
    h('span', { class: `dbar ${c.limited ? 'limited' : c.state}` }));
  }
  // its classes from what it does: walking (and which way), pacing, at its desk, its pet state
  const looks = (p) => `s-${p.ps || 'idle'}${p.mode === 'walk' ? ' walking' : ''}${p.mode === 'walk' && p.speed < L.WALK ? ' pace' : ''}${p.facing < 0 ? ' left' : ''}${p.mode === 'desk' ? ' atdesk' : ''}`;

  function roomEl(r, mine, names, box) {
    const rect = rectOf(r.id);
    const acc = accentOf(r.board);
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
      style: `left:${pct(rect.x)};top:${pct(rect.y)};width:${pct(rect.w)};height:${pct(rect.h)};z-index:${1 + zOrder.indexOf(r.id)}${acc ? `;--room:${acc}` : ''}` },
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
      h('span', { class: 'whint' }, 'Click a pet: its chat · drag a pet to another room: it moves there · drag a room by its name, or its corner'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'wtbtn', title: 'Put every room back on a tidy grid', onclick: () => api.world({ op: 'tidy' }) }, icon('layers'), 'Tidy rooms'),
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
    map.replaceChildren(...list.map((r) => roomEl(r, all.filter((c) => roomOf(c, ids) === r.id), names, box)), ...[popEl(all)].filter(Boolean));
    if (focusKey) { const el = map.querySelector(`.wpet[data-k="${CSS.escape(focusKey)}"]`); if (el) el.focus(); }
    elOf.clear();
    deskEls.clear();
    for (const el of map.querySelectorAll('.wpet[data-k]')) elOf.set(el.dataset.k, el);
    for (const el of map.querySelectorAll('.wdesk[data-desk]')) {
      el.innerHTML = L.DESK_SVG; // constant markup only
      deskEls.set(el.dataset.desk, el);
    }
    placePop();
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
      if (L.step(p, dt, f.w, f.h)) L.arrive(p, now); else moving = true;
      paint(key, p);
    }
    if (moving) raf = requestAnimationFrame(frame); else last = 0;
  }
  function tick() {
    if (!state || drag) return;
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
      if (p.mode === 'walk') walk = true;
      paint(c.key, p);
    }
    if (walk && !raf) raf = requestAnimationFrame(frame);
  }
  setInterval(tick, 400);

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
    if (p.kind === 'pet') {
      const el = map.querySelector(`.wpet[data-k="${CSS.escape(p.key)}"]`);
      if (!el) return;
      open = null;
      map.querySelector('.wpop')?.remove();
      const r = el.getBoundingClientRect();
      const fly = el.cloneNode(true);
      fly.classList.add('flying');
      fly.classList.remove('on');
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
    if (d.kind === 'pet') {
      d.fly.style.left = `${e.clientX + d.dx}px`;
      d.fly.style.top = `${e.clientY + d.dy}px`;
      const over = roomAt(e.clientX, e.clientY);
      for (const el of map.querySelectorAll('.room.target')) if (el !== over) el.classList.remove('target');
      if (over) over.classList.add('target');
      return;
    }
    const fx = (e.clientX - d.x) / d.box.width;
    const fy = (e.clientY - d.y) / d.box.height;
    const f = d.from;
    let r;
    if (d.kind === 'room') {
      r = { ...f, x: clamp(f.x + fx, 0, 1 - f.w), y: clamp(f.y + fy, 0, 1 - f.h) };
    } else {
      r = { ...f, w: clamp(f.w + fx, MIN_W, 1 - f.x), h: clamp(f.h + fy, MIN_H, 1 - f.y) };
    }
    d.rect = r;
    Object.assign(d.el.style, { left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) });
  }
  function land(e, cancel) {
    const d = drag;
    drag = null;
    document.documentElement.classList.remove('carrying');
    for (const el of map.querySelectorAll('.room.target')) el.classList.remove('target');
    if (d.kind === 'pet') {
      d.fly.remove();
      d.el.classList.remove('ghosting');
      const over = !cancel && roomAt(e.clientX, e.clientY);
      const c = pets().find((x) => x.key === d.key);
      if (over && c) {
        const floor = over.querySelector('.rfloor').getBoundingClientRect();
        const to = over.dataset.room;
        const from = life.get(d.key);
        const s = aside(to, d.key, { room: to,
          x: clamp((e.clientX + d.dx - floor.left) / floor.width, 0.05, 0.95),
          y: clamp((e.clientY + d.dy - floor.top) / floor.height, 0.22, 0.97) }, floor);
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
    if (e.button !== 0 || drag || !state) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('.wpop, .dinfo, .patme, .ctxmenu')) return;
    const pe = t.closest('.wpet[data-k]');
    const room = t.closest('.room[data-room]');
    if (pe) press = { kind: 'pet', key: pe.dataset.k };
    else if (room && t.closest('.rgrow')) press = { kind: 'grow', id: room.dataset.room };
    else if (room && t.closest('.rhead')) press = { kind: 'room', id: room.dataset.room };
    else { press = null; if (room) raise(room.dataset.room); return; }
    Object.assign(press, { x: e.clientX, y: e.clientY, pid: e.pointerId });
    if (press.kind !== 'pet') raise(press.id);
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
    if (e.key !== 'Escape') return;
    if (drag) { land(e, true); return; }
    if (document.querySelector('.ctxmenu')) { closeMenu(); return; }
    if (open) { open = null; window.renderWorld(); return; }
    api.world({ op: 'close' });
  });
  window.addEventListener('resize', () => { if (state) window.renderWorld(); });
})();
