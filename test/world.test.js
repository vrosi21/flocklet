'use strict';
const test = require('node:test');
const assert = require('node:assert');
const World = require('../src/world.js');

test('normalize: names on by default, rooms only for boards that exist, clamped', () => {
  assert.deepStrictEqual(World.normalize(undefined), { names: true, rooms: {} });
  const w = World.normalize({ names: false, rooms: { main: { x: 0.9, y: -1, w: 0.3, h: 2 }, gone: { x: 0, y: 0, w: 0.2, h: 0.2 }, b1: { x: 0.1, y: 0.1, w: 0.01, h: 0.3 } } }, ['b1']);
  assert.strictEqual(w.names, false);
  assert.deepStrictEqual(Object.keys(w.rooms).sort(), ['b1', 'main']);
  assert.ok(Math.abs(w.rooms.main.x - 0.7) < 1e-9 && w.rooms.main.y === 0 && w.rooms.main.h === 1, 'pulled onto the screen');
  assert.strictEqual(w.rooms.b1.w, World.MIN_W, 'never smaller than the minimum');
});

test('place: saved rooms stay, new rooms fill free grid cells without overlapping', () => {
  const world = World.normalize({ rooms: { b1: { x: 0.5, y: 0.5, w: 0.3, h: 0.3 } } }, ['b1', 'b2']);
  const r = World.place(world, ['main', 'b1', 'b2']);
  assert.deepStrictEqual(r.b1, world.rooms.b1);
  const ids = Object.keys(r);
  assert.deepStrictEqual(ids.sort(), ['b1', 'b2', 'main']);
  for (const a of ids) for (const b of ids) {
    if (a >= b) continue;
    const A = r[a], B = r[b];
    const apart = A.x + A.w <= B.x || B.x + B.w <= A.x || A.y + A.h <= B.y || B.y + B.h <= A.y;
    assert.ok(apart, `${a} and ${b} do not overlap`);
  }
  for (const v of Object.values(r)) assert.ok(v.x >= 0 && v.y >= 0 && v.x + v.w <= 1 + 1e-9 && v.y + v.h <= 1 + 1e-9, 'on the screen');
});

test('place: one room fills most of the screen', () => {
  const r = World.place(World.normalize({}), ['main']);
  assert.ok(r.main.w > 0.9 && r.main.h > 0.9);
});
