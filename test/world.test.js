'use strict';
const test = require('node:test');
const assert = require('node:assert');
const World = require('../renderer/rooms.js');

const CAM1 = { x: 0, y: 0, z: 1 };
test('normalize: names on by default, rooms only for boards that exist, clamped to the canvas', () => {
  assert.deepStrictEqual(World.normalize(undefined), { names: true, env: 'all',
    envs: [{ id: 'all', name: 'All rooms', all: true, ids: [], rooms: {}, min: [], cam: CAM1 }] });
  // a world saved before environments: its rooms and camera go to "All rooms"
  const w = World.normalize({ names: false, cam: { z: 2 }, rooms: { main: { x: 0.9, y: -1, w: 0.3, h: 9 }, gone: { x: 0, y: 0, w: 0.2, h: 0.2 }, b1: { x: 99, y: -99, w: 0.01, h: 0.3 } } }, ['b1']);
  assert.strictEqual(w.names, false);
  const rooms = w.envs[0].rooms;
  assert.strictEqual(w.envs[0].cam.z, 2);
  assert.deepStrictEqual(Object.keys(rooms).sort(), ['b1', 'main']);
  assert.deepStrictEqual(rooms.main, { x: 0.9, y: -1, w: 0.3, h: World.MAX_WH }, 'off the first screen is fine now');
  assert.strictEqual(rooms.b1.w, World.MIN_W, 'never smaller than the minimum');
  assert.ok(Math.abs(rooms.b1.x - (1 + World.SPAN - World.MIN_W)) < 1e-9 && rooms.b1.y === -World.SPAN, 'but within the canvas');
});

test('environments: All rooms first, others keep only rooms that exist, one id each', () => {
  const w = World.normalize({ env: 'e2', envs: [
    { id: 'e2', name: '  Work  ', ids: ['b1', 'gone', 'b1'], min: ['b1', 'main'], rooms: { b1: { x: 0, y: 0, w: 0.5, h: 0.5 } } },
    { id: 'e2', name: 'twin' }, { id: 'bad id!', name: 'x' }, { all: true, name: 'Everything', cam: { z: 0.5 } }] }, ['b1']);
  assert.deepStrictEqual(w.envs.map((e) => [e.id, e.name, e.all]), [['all', 'Everything', true], ['e2', 'Work', false]]);
  assert.deepStrictEqual(w.envs[1].ids, ['b1']);
  assert.deepStrictEqual(w.envs[1].min, ['b1', 'main'], 'min is checked against its rooms when shown');
  assert.strictEqual(w.env, 'e2');
  const v = World.view(w, ['main', 'b1']);
  assert.deepStrictEqual(v.ids, ['b1']);
  assert.deepStrictEqual(v.min, ['b1'], 'Main is not in Work');
  assert.deepStrictEqual(v.envs.map((e) => e.ids), [['main', 'b1'], ['b1']]);
  assert.strictEqual(World.normalize({ env: 'nope' }).env, 'all');
});

test('environment ops: new, add, arrange, minimise, remove, delete; a room is the same, its place is per environment', () => {
  const ids = ['main', 'b1', 'b2'];
  let w = World.normalize({}, ['b1', 'b2']);
  w = World.apply(w, { op: 'room', room: 'b1', rect: { x: 0.1, y: 0.1, w: 0.3, h: 0.3 } }, ids);
  assert.deepStrictEqual(Object.keys(w.envs[0].rooms).sort(), ids.slice().sort(), 'arranging one pins them all');
  w = World.apply(w, { op: 'envNew' }, ids, 1000);
  assert.strictEqual(w.env, w.envs[1].id);
  assert.strictEqual(w.envs[1].name, 'Environment 1');
  assert.deepStrictEqual(World.view(w, ids).ids, [], 'a new environment starts empty');
  w = World.apply(w, { op: 'envAdd', room: 'b2' }, ids);
  w = World.apply(w, { op: 'envAdd', room: 'b1' }, ids);
  assert.strictEqual(World.apply(w, { op: 'envAdd', room: 'b1' }, ids), null, 'already there');
  assert.strictEqual(World.apply(w, { op: 'envAdd', room: 'gone' }, ids), null, 'no such room');
  assert.deepStrictEqual(World.view(w, ids).ids, ['b1', 'b2'], 'in the world order');
  w = World.apply(w, { op: 'room', room: 'b1', rect: { x: 2, y: 0, w: 0.5, h: 0.5 } }, ids);
  assert.strictEqual(w.envs[1].rooms.b1.x, 2);
  assert.strictEqual(w.envs[0].rooms.b1.x, 0.1, 'All rooms keeps its own place');
  w = World.apply(w, { op: 'min', room: 'b2' }, ids);
  assert.deepStrictEqual(World.view(w, ids).min, ['b2']);
  assert.deepStrictEqual(w.envs[0].min, [], 'minimised here only');
  w = World.apply(w, { op: 'cam', env: 'all', cam: { z: 0.5 } }, ids);
  assert.strictEqual(w.envs[0].cam.z, 0.5, 'a late camera save goes to the environment it was for');
  assert.strictEqual(w.envs[1].cam.z, 1);
  w = World.apply(w, { op: 'envRename', name: ' Deep work ' }, ids);
  assert.strictEqual(w.envs[1].name, 'Deep work');
  assert.strictEqual(World.apply(w, { op: 'envRemove', env: 'all', room: 'b1' }, ids), null, 'All rooms keeps every room');
  w = World.apply(w, { op: 'envRemove', room: 'b2' }, ids);
  assert.deepStrictEqual([w.envs[1].ids, w.envs[1].min, Object.keys(w.envs[1].rooms)], [['b1'], [], ['b1']]);
  assert.strictEqual(World.apply(w, { op: 'envDelete', env: 'all' }, ids), null);
  w = World.apply(w, { op: 'envDelete' }, ids);
  assert.deepStrictEqual([w.env, w.envs.length], ['all', 1]);
  assert.strictEqual(World.apply(w, { op: 'min', env: 'nope', room: 'b1' }, ids), null);
  w = World.apply(w, { op: 'tidy' }, ids);
  assert.deepStrictEqual([w.envs[0].rooms, w.envs[0].cam], [{}, CAM1]);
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
  const world = World.normalize({ rooms: { b1: { x: 0.5, y: 0.5, w: 0.3, h: 0.3 } } }, ['b1', 'b2']).envs[0];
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
  const r = World.place(World.normalize({}).envs[0], ['main']);
  assert.ok(r.main.w > 0.9 && r.main.h > 0.9);
});
