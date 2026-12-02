'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../src/talk.js');

test('a send: the target only, by id or by name; never the text', () => {
  assert.deepStrictEqual(T.sendTarget('SendMessage', { to: 'local_abc-123', message: 'secret plan' }), { id: 'local_abc-123' });
  assert.deepStrictEqual(T.sendTarget('SendMessage', { to: 'Prismo Secretary', message: 'x' }), { name: 'prismo secretary' });
  assert.deepStrictEqual(T.sendTarget('mcp__ccd_session_mgmt__send_message', { session_id: 'local_9f', message: 'x' }), { id: 'local_9f' });
  assert.strictEqual(T.sendTarget('SendMessage', { to: '*' }), null, 'a broadcast has no one to walk to');
  assert.strictEqual(T.sendTarget('Bash', { to: 'local_abc' }), null);
  assert.strictEqual(T.sendTarget('SendMessage', null), null);
  const r = T.sendTarget('SendMessage', { to: 'local_abc', message: 'secret plan' });
  assert.ok(!JSON.stringify(r).includes('secret'));
});

test('a start: the new session from the reply', () => {
  assert.deepStrictEqual(T.startTarget('mcp__ccd_session__start_session', 'Started "Fix CI" (local_7a1b2c3d).'), { id: 'local_7a1b2c3d' });
  assert.deepStrictEqual(T.startTarget('mcp__ccd_session__hand_off_to_session', '{"session":"local_ffff0000"}'), { id: 'local_ffff0000' });
  assert.strictEqual(T.startTarget('mcp__ccd_session__start_session', 'Offered: waiting for the user'), null);
  assert.strictEqual(T.startTarget('Read', 'local_7a1b2c3d'), null);
});
