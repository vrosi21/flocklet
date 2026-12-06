'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../renderer/life.js');

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const pet = (o = {}) => ({ room: 'main', x: 0.5, y: 0.8, tx: 0.5, ty: 0.8, speed: 0, mode: 'rest', until: 0, facing: 1, ...o });
const ctx = (o = {}) => ({ desk: { x: 0.3, y: 0.2 }, lounge: 0.45, w: 600, h: 500, others: [], ...o });

test('desks: one per pet, in rows along the back, on the floor, no two in one place', () => {
  const d = L.desks(7, 600, 500);
  assert.strictEqual(d.length, 7);
  for (const p of d) assert.ok(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 0.9);
  const keys = new Set(d.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`));
  assert.strictEqual(keys.size, 7);
  assert.ok(d[0].y < d[6].y, 'a second row behind the first');
  assert.deepStrictEqual(L.desks(0, 600, 500), []);
  assert.ok(L.lounge(d, 500) > Math.max(...d.map((p) => p.y)), 'pets wander in front of the desks');
});

test('step: walks at its speed, faces where it goes, lands exactly', () => {
  const p = pet({ x: 0.5, tx: 0.1, speed: 60, mode: 'walk' });
  assert.strictEqual(L.step(p, 1, 600, 500), false);
  assert.ok(Math.abs((0.5 - p.x) * 600 - 60) < 1e-6, '60 px in a second');
  assert.strictEqual(p.facing, -1);
  for (let i = 0; i < 10; i++) L.step(p, 1, 600, 500);
  assert.strictEqual(p.x, 0.1);
});

test('working: walks to its desk and stays there', () => {
  const p = pet();
  L.think(p, 'working', 0, ctx());
  assert.strictEqual(p.mode, 'walk');
  assert.deepStrictEqual([p.tx, p.ty], [0.3, 0.2]);
  while (!L.step(p, 0.1, 600, 500));
  L.arrive(p, 1000);
  assert.strictEqual(p.mode, 'desk');
  L.think(p, 'working', 2000, ctx());
  assert.strictEqual(p.mode, 'desk', 'keeps typing');
});

test('a desk near the back wall: the pet stands right at it (behind it), and walks over to pace', () => {
  const p = pet();
  L.think(p, 'working', 0, ctx({ desk: { x: 0.4, y: 0.08 } }));
  assert.deepStrictEqual([p.tx, p.ty], [0.4, 0.08]);
  const q = pet({ x: 0.5, y: 0.9 });
  L.think(q, 'thinking', 0, ctx(), () => 0.5);
  assert.strictEqual(q.speed, L.WALK, 'far from its desk: walks, not paces');
});

test('waiting steps toward you once; error and asleep stay put', () => {
  const p = pet({ y: 0.5, ty: 0.5, ps: 'working' });
  L.think(p, 'waiting', 0, ctx());
  assert.strictEqual(p.mode, 'walk');
  assert.ok(p.ty > 0.5);
  const q = pet({ ps: 'idle', mode: 'walk', tx: 0.1 });
  L.think(q, 'error', 0, ctx());
  assert.strictEqual(q.mode, 'rest');
  assert.strictEqual(q.tx, q.x);
  assert.strictEqual(q.until, Infinity);
});

test('done celebrates once (not when first seen), idle wanders after resting', () => {
  const p = pet({ ps: 'working' });
  assert.strictEqual(L.think(p, 'done', 0, ctx()), 'celebrate');
  assert.strictEqual(L.think(p, 'done', 100, ctx()), null);
  assert.strictEqual(L.think(pet(), 'done', 0, ctx()), null, 'already done when the world opened');
  const q = pet({ ps: 'idle', until: 50 });
  L.think(q, 'idle', 100, ctx(), seq(0.1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5));
  assert.strictEqual(q.mode, 'walk');
  assert.ok(q.ty >= 0.45, 'in the lounge, in front of the desks');
});

test('talk: walks up beside the other pet, chats, then goes back to its desk', () => {
  const p = pet({ ps: 'working', mode: 'desk', x: 0.3, y: 0.2 });
  const q = { x: 0.7, y: 0.6 };
  const s = L.talkSpot(p, q, 600, 500);
  assert.ok(s.x < q.x && Math.abs((q.x - s.x) * 600 - 44) < 1e-6, 'a little to its own side');
  assert.ok(Math.abs((s.y - q.y) * 500 - 82) < 1e-6, 'in front of it, so their names do not overlap');
  L.startTalk(p, s, 0, 1, 'other');
  assert.strictEqual(L.think(p, 'working', 100, ctx()), null);
  assert.strictEqual(p.mode, 'walk', 'the desk does not pull it back mid-talk');
  while (!L.step(p, 0.1, 600, 500));
  L.arrive(p, 5000);
  assert.strictEqual(p.talk.phase, 'chat');
  assert.strictEqual(p.facing, 1, 'faces the other pet');
  L.think(p, 'working', 5000 + L.TALK_MS - 1, ctx());
  assert.strictEqual(p.mode, 'rest', 'still chatting');
  L.think(p, 'working', 5000 + L.TALK_MS, ctx());
  assert.strictEqual(p.talk, null);
  assert.deepStrictEqual([p.mode, p.tx, p.ty], ['walk', 0.3, 0.2], 'back to its desk');
});

test('talk to another room: to the door that faces it', () => {
  assert.deepStrictEqual(L.doorSpot(pet({ y: 0.5 }), 400, 50), { x: 0.95, y: 0.5 });
  assert.deepStrictEqual(L.doorSpot(pet({ x: 0.5 }), 20, -300), { x: 0.5, y: 0.06 });
});

test('thinking paces left and right in front of its desk', () => {
  const p = pet({ ps: 'working', mode: 'desk', x: 0.3, y: 0.2 });
  L.think(p, 'thinking', 0, ctx(), () => 0.5);
  const first = p.tx;
  while (!L.step(p, 0.1, 600, 500));
  L.arrive(p, 0, () => 0);
  L.think(p, 'thinking', 10000, ctx(), () => 0.5);
  assert.ok((first - 0.3) * (p.tx - 0.3) < 0, 'the other side');
  assert.strictEqual(p.speed, L.PACE);
});

test('beds: one per pet, along the front, apart', () => {
  const b = L.beds(5, 600, 500);
  assert.strictEqual(b.length, 5);
  for (const p of b) assert.ok(p.y > 0.8 && p.x > 0 && p.x < 1);
  assert.strictEqual(new Set(b.map((p) => p.x.toFixed(3))).size, 5);
  assert.deepStrictEqual(L.beds(0, 600, 500), []);
});

test('idle: to its bed, and sleeps there; already asleep when you come in: just there', () => {
  const bed = { x: 0.8, y: 0.9 };
  const p = pet({ ps: 'working', mode: 'desk' });
  L.think(p, 'idle', 1000, ctx({ bed }));
  assert.deepStrictEqual([p.mode, p.tx, p.ty, p.toBed], ['walk', 0.8, 0.9, true], 'off to bed');
  for (let i = 0; i < 40 && !L.step(p, 0.5, 600, 500); i++);
  L.arrive(p, 2000);
  assert.strictEqual(p.mode, 'bed');
  L.think(p, 'idle', 9e9, ctx({ bed }));
  assert.strictEqual(p.mode, 'bed', 'it stays in bed, however long');
  L.think(p, 'asleep', 9e9, ctx({ bed }));
  assert.strictEqual(p.mode, 'bed', 'asleep too');
  L.think(p, 'working', 9e9, ctx({ bed }));
  assert.deepStrictEqual([p.mode, p.tx, p.ty], ['walk', 0.3, 0.2], 'work: up, to its desk');
  const q = pet();
  L.think(q, 'asleep', 0, ctx({ bed }));
  assert.deepStrictEqual([q.mode, q.x, q.y], ['bed', 0.8, 0.9], 'asleep before you came in: in bed');
  const moved = { x: 0.2, y: 0.9 };
  L.think(q, 'asleep', 10, ctx({ bed: moved }));
  assert.deepStrictEqual([q.mode, q.tx, q.toBed], ['walk', 0.2, true], 'its bed moved: it walks over');
  const r = pet({ ps: 'error' });
  L.think(r, 'error', 0, ctx({ bed }));
  assert.notStrictEqual(r.mode, 'walk', 'an error keeps it where it is');
});
