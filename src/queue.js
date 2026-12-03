// Prompts you line up for a session, kept by card key: { [key]: [{ id, text, hold }] } in Flocklet's config.
//   auto (hold: false): handed to Claude, one per finished turn, by Flocklet's Stop hook (decision "block" with the
//     prompt as its reason: Claude Code's own way to let a hook keep a turn going; no login, no credentials).
//   waiting (hold: true): yours to edit and send when you choose.
//   now (now: true): sent while the session works; Claude reads it at its next tool step (a PostToolUse hook's
//     additionalContext), or when the turn ends if no step comes first.
// Only you write them, only Claude reads them: the text never goes to the debug log.
const crypto = require('crypto');

const MAX_TEXT = 4000;
const MAX_ITEMS = 20;
const MAX_KEYS = 200;
const KEY_RE = /^[A-Za-z0-9_-]{1,80}$/;
const ID_RE = /^q_[0-9a-f]{8}$/;

const cleanText = (t) => (typeof t === 'string' ? t.replace(/\r\n?/g, '\n').trim().slice(0, MAX_TEXT) : '');
const newId = () => `q_${crypto.randomBytes(4).toString('hex')}`;

function normalize(q) {
  const out = {};
  if (!q || typeof q !== 'object' || Array.isArray(q)) return out;
  for (const [k, list] of Object.entries(q).slice(0, MAX_KEYS)) {
    if (!KEY_RE.test(k) || !Array.isArray(list)) continue;
    const items = list
      .filter((i) => i && typeof i === 'object' && ID_RE.test(i.id) && cleanText(i.text))
      .slice(0, MAX_ITEMS)
      .map((i) => ({ id: i.id, text: cleanText(i.text), hold: i.hold === true && i.now !== true, now: i.now === true }));
    if (items.length) out[k] = items;
  }
  return out;
}

// One change from the panel. Returns the new queue, or null when nothing changed.
//   add { key, text, hold }  edit { key, id, text }  del { key, id }  hold { key, id, on }
//   move { key, id, by: -1 | 1 }  (within its own list)  front { key, id }  (first of the auto list)
//   now { key, id }  (send it while the session works: after the others being sent now)
function apply(q, op) {
  if (!op || typeof op !== 'object' || !KEY_RE.test(op.key)) return null;
  const list = (q[op.key] || []).map((i) => ({ ...i }));
  const at = list.findIndex((i) => i.id === op.id);
  switch (op.op) {
    case 'add': {
      const text = cleanText(op.text);
      if (!text || list.length >= MAX_ITEMS || (!q[op.key] && Object.keys(q).length >= MAX_KEYS)) return null;
      list.push({ id: newId(), text, hold: op.hold === true, now: false });
      break;
    }
    case 'edit': {
      const text = cleanText(op.text);
      if (at < 0 || !text || text === list[at].text) return null;
      list[at].text = text;
      break;
    }
    case 'del':
      if (at < 0) return null;
      list.splice(at, 1);
      break;
    case 'hold':
      if (at < 0 || list[at].hold === (op.on === true)) return null;
      list[at].hold = op.on === true;
      list[at].now = false;
      list.push(...list.splice(at, 1)); // last of the list it joins
      break;
    case 'move': {
      if (at < 0 || (op.by !== -1 && op.by !== 1)) return null;
      let to = at + op.by;
      while (to >= 0 && to < list.length && list[to].hold !== list[at].hold) to += op.by; // skip the other list
      if (to < 0 || to >= list.length) return null;
      [list[at], list[to]] = [list[to], list[at]];
      break;
    }
    case 'front': {
      if (at < 0) return null;
      const [it] = list.splice(at, 1);
      it.hold = false;
      list.unshift(it);
      break;
    }
    case 'now': {
      if (at < 0 || list[at].now) return null;
      const [it] = list.splice(at, 1);
      Object.assign(it, { hold: false, now: true });
      list.splice(list.filter((i) => i.now).length, 0, it);
      break;
    }
    default: return null;
  }
  const next = { ...q };
  if (list.length) next[op.key] = list; else delete next[op.key];
  return next;
}

// Messages sent now, for a working session's next tool step: all of them, in order.
function takeNow(q, keys) {
  for (const k of keys) {
    const list = q[k];
    const items = list ? list.filter((i) => i.now) : [];
    if (!items.length) continue;
    const rest = list.filter((i) => !i.now);
    const next = { ...q };
    if (rest.length) next[k] = rest; else delete next[k];
    return { q: next, items, key: k };
  }
  return null;
}

// The next auto prompt for a session that just finished a turn (a session can be known by more than one key).
// Messages sent now that no tool step picked up go first, together.
function takeNext(q, keys) {
  const now = takeNow(q, keys);
  if (now) {
    const left = (now.q[now.key] || []).filter((i) => !i.hold).length;
    return { q: now.q, item: { text: now.items.map((i) => i.text).join('\n\n') }, key: now.key, left };
  }
  for (const k of keys) {
    const list = q[k];
    const at = list ? list.findIndex((i) => !i.hold) : -1;
    if (at < 0) continue;
    const item = list[at];
    const rest = list.filter((_, n) => n !== at);
    const next = { ...q };
    if (rest.length) next[k] = rest; else delete next[k];
    return { q: next, item, key: k, left: rest.filter((i) => !i.hold).length };
  }
  return null;
}

// What Claude reads at its next tool step when you send while it works.
const nowContext = (texts) => {
  const many = texts.length > 1;
  return `The user sent ${many ? 'these messages' : 'this message'} from Flocklet while you were working. `
    + `Read ${many ? 'them' : 'it'} now and take ${many ? 'them' : 'it'} into account in what you do next:\n\n${texts.join('\n\n---\n\n')}`;
};

// What Claude reads when Flocklet keeps its turn going.
const reasonFor = (text) => `The user queued this as their next prompt; Flocklet hands it over now that your turn has ended:\n\n${text}`;

// You pasted a queued prompt into Claude yourself (Send on a session that is not working): it is sent, drop it.
function dropSent(q, keys, prompt) {
  const p = cleanText(prompt).replace(/\s+/g, ' ');
  if (!p) return null;
  for (const k of keys) {
    const list = q[k];
    const at = list ? list.findIndex((i) => i.text.replace(/\s+/g, ' ') === p) : -1;
    if (at < 0) continue;
    const rest = list.filter((_, n) => n !== at);
    const next = { ...q };
    if (rest.length) next[k] = rest; else delete next[k];
    return next;
  }
  return null;
}

module.exports = { normalize, apply, takeNow, takeNext, nowContext, reasonFor, dropSent, MAX_TEXT, MAX_ITEMS };
