// The trash: while you carry a session it pops up at the bottom middle of the screen, and its lid opens when you are
// over it. Let go there and the session leaves Flocklet; in Claude nothing changes (main.js dropSessions).
// Fullscreen draws it in its own page (world.js). The normal view is smaller than the screen, so there it has a small
// window of its own (?view=trash), which main shows and which only does what main says.
// Loaded after app.js and uses its globals (VIEW, h, api).
(function () {
  const CAN = '<svg viewBox="0 0 48 48"><g class="tlid"><path d="M19.5 9.5V8a2.5 2.5 0 0 1 2.5-2.5h4A2.5 2.5 0 0 1 28.5 8v1.5" /><rect x="8.5" y="9.5" width="31" height="5" rx="2.5" /></g>'
    + '<path class="tbin" d="M12 19h24l-1.9 19.6a4 4 0 0 1-4 3.6H17.9a4 4 0 0 1-4-3.6z" /><path d="M20 25l.7 11M28 25l-.7 11" /></svg>'; // constant markup
  const EAT_MS = 520;

  function make() {
    const can = h('div', { class: 'tcan' });
    can.innerHTML = CAN;
    const what = h('b', null, '');
    const el = h('div', { class: 'trash', 'aria-hidden': 'true' },
      h('div', { class: 'tbox' }, can, h('div', { class: 'tword' }, what, h('span', null, 'It stays in Claude'))));
    let shut = null;
    return {
      el,
      show(n = 1) { // n: how many sessions you carry
        clearTimeout(shut);
        what.textContent = n > 1 ? `Remove ${n} from Flocklet` : 'Remove from Flocklet';
        el.classList.remove('hot', 'eat');
        el.classList.add('on');
      },
      hot(on) { el.classList.toggle('hot', on); },
      hide() { el.classList.remove('on', 'hot', 'eat'); },
      // Is this point on it (with a little room around it)?
      over(x, y) {
        const r = el.getBoundingClientRect(); // (it does not move: what is inside it does)
        return x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12;
      },
      // Over it, what you carry hangs above the open lid (it would hide the trash otherwise). feet: where it stands on it.
      hold(fly, feet) {
        const c = el.getBoundingClientRect();
        const w = can.offsetWidth;
        const top = c.bottom - el.offsetHeight - w * 0.16; // (not the circle's own rect: it is growing just now)
        fly.classList.add('overbin');
        fly.style.left = `${c.left + c.width / 2 - (feet ? 0 : fly.offsetWidth / 2)}px`;
        fly.style.top = `${top - (feet ? 0 : fly.offsetHeight * 0.7)}px`; // a row is shown at 0.4 (style.css)
      },
      // What you let go falls in (fly: its element, in this page), the lid shuts, and the trash goes.
      eat(fly) {
        el.classList.remove('hot');
        el.classList.add('eat');
        shut = setTimeout(() => el.classList.remove('on', 'eat'), EAT_MS);
        if (!fly) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fly.remove(); return; }
        const c = can.getBoundingClientRect();
        const [ox, oy] = getComputedStyle(fly).transformOrigin.split(' ').map(parseFloat);
        const dx = c.left + c.width / 2 - (fly.offsetLeft + ox);
        const dy = c.top + c.height / 2 - (fly.offsetTop + oy);
        fly.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 -14px', opacity: 1, offset: 0.35 }, { translate: `${dx}px ${dy + 6}px`, scale: 0.12, opacity: 0.2 }],
          { duration: 290, easing: 'ease-in', fill: 'forwards' }).finished.then(() => fly.remove());
      },
    };
  }
  window.FlockletTrash = { make };

  if (VIEW !== 'trash') return;
  const bin = make();
  document.body.replaceChildren(bin.el);
  api.onCarry((m) => {
    if (m.op === 'show') {
      Object.assign(document.documentElement.dataset, { palette: m.theme.palette, look: m.theme.look, mode: m.mode });
      requestAnimationFrame(() => bin.show(m.n));
    } else if (m.op === 'hot') bin.hot(m.on);
    else if (m.op === 'eat') bin.eat();
    else if (m.op === 'hide') bin.hide();
  });
})();
