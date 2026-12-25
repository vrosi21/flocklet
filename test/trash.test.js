const test = require('node:test');
const assert = require('node:assert/strict');
const { trashSpot } = require('../src/trash');

const area = { x: 0, y: 0, width: 1920, height: 1152 };
const size = { width: 220, height: 150 };

test('the trash is at the bottom middle, on any display', () => {
  assert.deepEqual(trashSpot(area, size), { x: 850, y: 1002 });
  assert.deepEqual(trashSpot({ x: -1920, y: 134, width: 1920, height: 1152 }, size), { x: -1070, y: 1136 });
  assert.deepEqual(trashSpot(area, size, [{ x: 1500, y: 20, width: 400, height: 900 }]), { x: 850, y: 1002 }, 'a panel elsewhere is not in its way');
});

test('a dock at the bottom middle: the trash sits right above it', () => {
  assert.deepEqual(trashSpot(area, size, [{ x: 700, y: 1080, width: 520, height: 70 }]), { x: 850, y: 930 });
});

test('a tall panel in the middle: beside it, never under it or off the screen', () => {
  assert.deepEqual(trashSpot(area, size, [{ x: 800, y: 100, width: 400, height: 1050 }]), { x: 580, y: 1002 });
  assert.deepEqual(trashSpot(area, size, [{ x: 100, y: 100, width: 1100, height: 1050 }]), { x: 1200, y: 1002 });
});

test('no free place at all: the bottom middle after all', () => {
  assert.deepEqual(trashSpot(area, size, [{ x: 0, y: 0, width: 1920, height: 1152 }]), { x: 850, y: 1002 });
});
