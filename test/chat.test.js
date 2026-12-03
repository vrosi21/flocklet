'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../src/chat.js');

const at = '2026-12-03T10:00:00.000Z';
const user = (content, extra = {}) => ({ type: 'user', timestamp: at, message: { role: 'user', content }, ...extra });
const said = (id, content, extra = {}) => ({ type: 'assistant', timestamp: at, message: { id, role: 'assistant', content }, ...extra });

test('entriesOf: your prompts, Claude\'s replies, tool names between; nothing else', () => {
  const e = C.entriesOf([
    user('Fix the login <system-reminder>secret context</system-reminder>'),
    said('m1', [{ type: 'thinking', thinking: 'hmm' }]),
    said('m1', [{ type: 'text', text: 'Looking at it.' }]),
    said('m1', [{ type: 'tool_use', name: 'Read', input: { file_path: 'a.js' } }]),
    user([{ type: 'tool_result', content: 'file contents' }]),
    said('m2', [{ type: 'tool_use', name: 'Edit', input: {} }]),
    said('m3', [{ type: 'text', text: 'Fixed.' }]),
    said('m3', [{ type: 'text', text: 'Tests pass.' }]),
    said('s1', [{ type: 'text', text: 'subagent says' }], { isSidechain: true }),
    user('<command-name>/clear</command-name>'),
    user('meta', { isMeta: true }),
    { type: 'attachment', message: null },
  ]);
  assert.deepStrictEqual(e.map((x) => [x.who, x.text || x.tools.join()]), [
    ['you', 'Fix the login'],
    ['claude', 'Looking at it.'],
    ['tools', 'Read,Edit'],
    ['claude', 'Fixed.\n\nTests pass.'],
  ]);
  assert.ok(!JSON.stringify(e).includes('file contents'), 'tool output stays out');
  assert.ok(!JSON.stringify(e).includes('secret context'), 'system reminders stay out');
  assert.strictEqual(e[0].at, Date.parse(at));
});

test('entriesOf keeps the last ones only', () => {
  const recs = [];
  for (let i = 0; i < C.MAX_ENTRIES + 10; i++) recs.push(user(`p${i}`));
  const e = C.entriesOf(recs);
  assert.strictEqual(e.length, C.MAX_ENTRIES);
  assert.strictEqual(e[e.length - 1].text, `p${C.MAX_ENTRIES + 9}`);
});

test('readChat reads a transcript file, skips a half-written line, and is null when there is none', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'flk-')), 't.jsonl');
  fs.writeFileSync(f, [JSON.stringify(user('hi')), JSON.stringify(said('m', [{ type: 'text', text: 'hello' }])), '{"type":"assistant","message":{"con'].join('\n'));
  const r = C.readChat(f);
  assert.deepStrictEqual(r.entries.map((x) => x.text), ['hi', 'hello']);
  assert.strictEqual(r.cut, false);
  assert.strictEqual(C.readChat(path.join(os.tmpdir(), 'no-such-flocklet-file.jsonl')), null);
});
