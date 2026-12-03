'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../src/queue.js');

const add = (q, key, text, hold = false) => Q.apply(q, { op: 'add', key, text, hold });

test('normalize keeps only well-formed queues', () => {
  assert.deepStrictEqual(Q.normalize(null), {});
  assert.deepStrictEqual(Q.normalize([]), {});
  const q = Q.normalize({
    local_a: [{ id: 'q_0000000a', text: '  fix it  ', hold: 1 }, { id: 'bad', text: 'x' }, { id: 'q_0000000b', text: '   ' }],
    'bad key!': [{ id: 'q_0000000c', text: 'x' }],
    local_b: 'nope',
  });
  assert.deepStrictEqual(q, { local_a: [{ id: 'q_0000000a', text: 'fix it', hold: false }] });
});

test('add, edit, hold, move, front, del', () => {
  let q = add({}, 'local_a', 'one');
  q = add(q, 'local_a', 'two');
  q = add(q, 'local_a', 'later', true);
  const [one, two, later] = q.local_a;
  assert.deepStrictEqual(q.local_a.map((i) => [i.text, i.hold]), [['one', false], ['two', false], ['later', true]]);
  assert.strictEqual(add(q, 'local_a', '   '), null, 'empty text is not added');
  assert.strictEqual(add(q, 'no key!', 'x'), null);

  q = Q.apply(q, { op: 'edit', key: 'local_a', id: two.id, text: 'two, better' });
  assert.strictEqual(q.local_a[1].text, 'two, better');
  assert.strictEqual(Q.apply(q, { op: 'edit', key: 'local_a', id: two.id, text: 'two, better' }), null, 'same text: no change');

  q = Q.apply(q, { op: 'move', key: 'local_a', id: two.id, by: -1 });
  assert.deepStrictEqual(q.local_a.map((i) => i.id), [two.id, one.id, later.id]);
  assert.strictEqual(Q.apply(q, { op: 'move', key: 'local_a', id: one.id, by: 1 }), null, 'never moves into the other list');

  q = Q.apply(q, { op: 'hold', key: 'local_a', id: two.id, on: true });
  assert.deepStrictEqual(q.local_a.map((i) => [i.id, i.hold]), [[one.id, false], [later.id, true], [two.id, true]]);

  q = Q.apply(q, { op: 'front', key: 'local_a', id: later.id });
  assert.deepStrictEqual(q.local_a.map((i) => [i.id, i.hold]), [[later.id, false], [one.id, false], [two.id, true]]);

  q = Q.apply(q, { op: 'del', key: 'local_a', id: one.id });
  q = Q.apply(q, { op: 'del', key: 'local_a', id: later.id });
  q = Q.apply(q, { op: 'del', key: 'local_a', id: two.id });
  assert.deepStrictEqual(q, {}, 'an empty list goes away');
});

test('takeNext hands over the first auto prompt and skips waiting ones', () => {
  let q = add({}, 'local_a', 'held', true);
  assert.strictEqual(Q.takeNext(q, ['local_a']), null, 'only waiting prompts: nothing to hand over');
  q = add(q, 'local_a', 'go 1');
  q = add(q, 'local_a', 'go 2');
  const a = Q.takeNext(q, ['sess-1', 'local_a']);
  assert.strictEqual(a.item.text, 'go 1');
  assert.strictEqual(a.key, 'local_a');
  assert.strictEqual(a.left, 1);
  const b = Q.takeNext(a.q, ['local_a']);
  assert.strictEqual(b.item.text, 'go 2');
  assert.strictEqual(b.left, 0);
  assert.deepStrictEqual(b.q.local_a.map((i) => i.text), ['held']);
  assert.strictEqual(Q.takeNext(b.q, ['local_a']), null);
  assert.ok(Q.reasonFor('go 1').endsWith('\n\ngo 1'));
});

test('dropSent removes a prompt you pasted into Claude yourself', () => {
  let q = add({}, 'local_a', 'fix the\nlogin  bug', true);
  q = add(q, 'local_a', 'other');
  const next = Q.dropSent(q, ['local_a'], 'fix the login bug');
  assert.deepStrictEqual(next.local_a.map((i) => i.text), ['other']);
  assert.strictEqual(Q.dropSent(q, ['local_a'], 'something else'), null);
  assert.strictEqual(Q.dropSent(q, ['local_a'], ''), null);
});

test('limits: text length and items per session', () => {
  const long = 'x'.repeat(Q.MAX_TEXT + 50);
  assert.strictEqual(add({}, 'local_a', long).local_a[0].text.length, Q.MAX_TEXT);
  let q = {};
  for (let i = 0; i < Q.MAX_ITEMS; i++) q = add(q, 'local_a', `p${i}`);
  assert.strictEqual(add(q, 'local_a', 'one too many'), null);
});
