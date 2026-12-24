'use strict';
// Talk (the fullscreen Flocklet): one session messaging another (SendMessage, send_message) or starting one (start_session,
// hand_off_to_session). Only who -> whom is kept, never what was said: the message text is never read or stored.

const SEND_RE = /(^|__)(SendMessage|send_message)$/;
const START_RE = /(^|__)(start_session|hand_off_to_session)$/;
const ID_RE = /^local_[A-Za-z0-9-]{1,80}$/;
const FIELDS = ['to', 'session_id', 'sessionId', 'target', 'recipient']; // where a target can be named

// Before a send: who it goes to ({ id } for a session id, { name } for a session's name), or null.
function sendTarget(tool, input) {
  if (!SEND_RE.test(String(tool || '')) || !input || typeof input !== 'object') return null;
  for (const f of FIELDS) {
    const v = input[f];
    if (typeof v !== 'string') continue;
    const s = v.trim();
    if (ID_RE.test(s)) return { id: s };
    if (f === 'to' && s && s !== '*' && s.length <= 80) return { name: s.toLowerCase() };
  }
  return null;
}

// After a start: the new session's id, from the tool's reply.
function startTarget(tool, replyText) {
  if (!START_RE.test(String(tool || ''))) return null;
  const m = /\blocal_[A-Za-z0-9-]{4,80}/.exec(String(replyText || ''));
  return m ? { id: m[0] } : null;
}

module.exports = { sendTarget, startTarget };
