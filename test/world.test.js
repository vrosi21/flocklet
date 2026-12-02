'use strict';
const test = require('node:test');
const assert = require('node:assert');
const World = require('../renderer/rooms.js');

test('normalize: names on by default, rooms only for boards that exist, clamped to the canvas', () => {
  assert.deepStrictEqual(World.normalize(undefined), { names: true, rooms: {}, cam: { x: 0, y: 0, z: 1 } });
  const w = World.normalize({ names: false, rooms: { main: { x: 0.9, y: -1, w: 0.3, h: 9 }, gone: { x: 0, y: 0, w: 0.2, h: 0.2 }, b1: { x: 99, y: -99, w: 0.01, h: 0.3 } } }, ['b1']);
  assert.strictEqual(w.names, false);
  assert.deepStrictEqual(Object.keys(w.rooms).sort(), ['b1', 'main']);
  assert.deepStrictEqual(w.rooms.main, { x: 0.9, y: -1, w: 0.3, h: World.MAX_WH }, 'off the first screen is fine now');
  assert.strictEqual(w.rooms.b1.w, World.MIN_W, 'never smaller than the minimum');
  assert.ok(Math.abs(w.rooms.b1.x - (1 + World.SPAN - World.MIN_W)) < 1e-9 && w.rooms.b1.y === -World.SPAN, 'but within the canvas');
});

test('camera: zoom keeps the point under the pointer, fit shows every room', () => {
  assert.deepStrictEqual(World.clampCam({ z: 99 }), { x: 0, y: 0, z: World.Z_MAX });
  const c = World.zoomAt({ x: 0, y: 0, z: 1 }, 2, 0.25, 0.5);
  assert.deepStrictEqual(c, { x: -0.25, y: -0.5, z: 2 });
  assert.ok(Math.abs((0.25 - c.x) / c.z - 0.25) < 1e-9, 'the same spot stays under the pointer');
  assert.deepStrictEqual(World.fit({}), { x: 0, y: 0, z: 1 });
  const rooms = { a: { x: -1, y: 0, w: 0.5, h: 0.5 }, b: { x: 1.5, y: 0.5, w: 0.5, h: 0.5 } };
  const f = World.fit(rooms);
  assert.ok(f.z < 1 && f.z > 0.3, 'zoomed out to take both in');
  for (const r of Object.values(rooms)) {
    const sx0 = f.x + r.x * f.z;
    const sx1 = f.x + (r.x + r.w) * f.z;
    const sy0 = f.y + r.y * f.z;
    const sy1 = f.y + (r.y + r.h) * f.z;
    assert.ok(sx0 >= 0 && sx1 <= 1 && sy0 >= 0 && sy1 <= 1, 'on the screen');
  }
  assert.strictEqual(World.fit({ a: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 } }).z, 1, 'a small room is not blown up');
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
