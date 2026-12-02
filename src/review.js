'use strict';
// To review: a finished turn stays "done" until you pet its pet, so you can see what you still have to look at, even
// after a restart (Claude's own store then says idle, and these marks remember). A new turn (you answered in Claude)
// clears it too. Petted, it rests (idle) until its next turn finishes.
// review / petted: session key -> when its turn finished (not petted yet / the one you petted). Pure; main.js saves.

const KEEP_MS = 60 * 864e5; // marks older than this are dropped
const KEY_RE = /^[A-Za-z0-9_-]{1,80}$/;

function clean(src, now = Date.now()) {
  const out = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  for (const [key, at] of Object.entries(src)) if (KEY_RE.test(key) && Number.isFinite(at) && at > 0 && now - at < KEEP_MS) out[key] = at;
  return out;
}

// Marks the cards (state, since, review, group) and updates the maps; true when the maps changed.
function mark(cards, review, petted) {
  let dirty = false;
  for (const c of cards) {
    const k = c.key;
    if (c.state === 'done' && c.since) {
      if ((petted[k] || 0) >= c.since) { c.state = 'idle'; continue; } // petted: it rests
      if (review[k] !== c.since) { review[k] = c.since; dirty = true; }
      c.review = true;
    } else if (c.state === 'idle' && review[k]) { // after a restart: still yours to review
      Object.assign(c, { state: 'done', since: review[k], review: true, group: 'active' });
    } else if (c.state === 'working' || c.state === 'waiting') {
      if (k in review) { delete review[k]; dirty = true; }
      if (k in petted) { delete petted[k]; dirty = true; }
    }
  }
  return dirty;
}

// You petted it: its turn counts as reviewed.
function pet(key, review, petted, since, now = Date.now()) {
  petted[key] = review[key] || since || now;
  delete review[key];
}

module.exports = { clean, mark, pet, KEY_RE, KEEP_MS };
