'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/review.js');

test('a finished turn is marked to review, and stays done after a restart', () => {
  const review = {}, petted = {};
  const cards = [{ key: 'a', state: 'done', since: 100, group: 'active' }];
  assert.strictEqual(R.mark(cards, review, petted), true);
  assert.strictEqual(cards[0].review, true);
  assert.deepStrictEqual(review, { a: 100 });
  assert.strictEqual(R.mark([{ key: 'a', state: 'done', since: 100 }], review, petted), false, 'nothing new');
  // restart: Claude's store knows nothing, the card comes back idle (and off the deck)
  const after = [{ key: 'a', state: 'idle', since: 0, group: 'idle' }];
  R.mark(after, review, petted);
  assert.deepStrictEqual(after[0], { key: 'a', state: 'done', since: 100, review: true, group: 'active' });
});

test('petting it: it rests until its next turn finishes', () => {
  const review = { a: 100 }, petted = {};
  R.pet('a', review, petted, 100);
  assert.deepStrictEqual([review, petted], [{}, { a: 100 }]);
  const same = [{ key: 'a', state: 'done', since: 100 }];
  R.mark(same, review, petted);
  assert.strictEqual(same[0].state, 'idle');
  assert.ok(!same[0].review);
  const next = [{ key: 'a', state: 'done', since: 200 }];
  R.mark(next, review, petted);
  assert.strictEqual(next[0].review, true, 'a new finished turn: to review again');
});

test('a new turn clears the marks; old or odd marks are dropped', () => {
  const review = { a: 100 }, petted = { a: 50 };
  assert.strictEqual(R.mark([{ key: 'a', state: 'working', since: 300 }], review, petted), true);
  assert.deepStrictEqual([review, petted], [{}, {}]);
  const now = Date.now();
  assert.deepStrictEqual(R.clean({ ok: now - 1000, old: now - R.KEEP_MS - 1, 'bad key!': now, nan: 'x' }, now), { ok: now - 1000 });
  assert.deepStrictEqual(R.clean(null), {});
});
