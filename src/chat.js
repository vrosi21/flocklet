// A session's chat, read from the end of its transcript: Claude Code's own JSONL file on your PC
// (~/.claude/projects/<folder>/<session id>.jsonl). Only what you and Claude wrote: your prompts, Claude's replies,
// and which tools ran in between (names only). Subagents, thinking and tool output are left out.
// Read on request for the chat you open; never logged, never sent anywhere.
const fs = require('fs');

const TAIL_BYTES = 4 * 1024 * 1024; // transcripts grow to many MB: the end is what you want
const MAX_ENTRIES = 120;
const MAX_TEXT = 20000;

const REMINDER_RE = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
const NOISE_RE = /^<(command-|local-command-|bash-|task-notification|user-prompt-submit-hook)/; // slash commands, shell echoes
const clip = (t) => (t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT)}…` : t);
const clean = (t) => (typeof t === 'string' ? t.replace(REMINDER_RE, '').trim() : '');

function userText(content) {
  if (typeof content === 'string') return clean(content);
  if (!Array.isArray(content)) return '';
  if (content.some((p) => p && p.type === 'tool_result')) return ''; // a tool's output, not you
  return clean(content.filter((p) => p && p.type === 'text').map((p) => p.text).join('\n\n'));
}

// Parsed transcript records, in order -> [{ who: 'you' | 'claude', text, at } | { who: 'tools', tools: [names], at }]
function entriesOf(records) {
  const out = [];
  let lastMsg = null; // Claude's reply arrives one block per record, sharing the message id
  for (const r of records) {
    if (!r || typeof r !== 'object' || r.isSidechain || r.isMeta || !r.message) continue;
    const at = Date.parse(r.timestamp) || 0;
    if (r.type === 'user') {
      const text = userText(r.message.content);
      if (!text || NOISE_RE.test(text)) continue;
      out.push({ who: 'you', text: clip(text), at });
      lastMsg = null;
    } else if (r.type === 'assistant' && Array.isArray(r.message.content)) {
      for (const p of r.message.content) {
        const prev = out[out.length - 1];
        if (p && p.type === 'text' && clean(p.text)) {
          if (prev && prev.who === 'claude' && lastMsg && lastMsg === r.message.id) prev.text = clip(`${prev.text}\n\n${clean(p.text)}`);
          else out.push({ who: 'claude', text: clip(clean(p.text)), at });
          lastMsg = r.message.id || null;
        } else if (p && p.type === 'tool_use' && typeof p.name === 'string') {
          if (prev && prev.who === 'tools') { prev.tools.push(p.name); prev.at = at; } else out.push({ who: 'tools', tools: [p.name], at });
          lastMsg = null;
        }
      }
    }
  }
  return out.slice(-MAX_ENTRIES);
}

// The end of a transcript file -> { entries, cut } (cut: older messages are not shown), or null when it cannot be read.
function readChat(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    const lines = buf.toString('utf8').split('\n');
    if (size > len) lines.shift(); // cut in the middle
    const records = [];
    for (const line of lines) {
      if (!line.includes('"message"')) continue;
      try { records.push(JSON.parse(line)); } catch { /* a line still being written */ }
    }
    const entries = entriesOf(records);
    return { entries, cut: size > len || entries.length >= MAX_ENTRIES };
  } catch {
    return null; // missing or locked
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* already closed */ }
  }
}

module.exports = { readChat, entriesOf, MAX_ENTRIES };
