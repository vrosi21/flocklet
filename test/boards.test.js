const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/boards');

const card = (key, extra = {}) => ({ key, hostId: key, cwd: 'C:/p/one', groupId: null, parentHostId: null, ...extra });
const cfgWith = (boards = []) => ({ boards: B.normalizeBoards(boards), sessionBoard: {}, hiddenByAll: [], view: null });

test('placement: your move first, then the parent, then the group, then the project; the rest stays on Main', () => {
  const cfg = cfgWith([{ id: 'b_00000001', projects: ['c:/p/two'] }, { id: 'b_00000002', groups: ['g_x'] }]);
  cfg.sessionBoard = { moved: 'b_00000002', back: 'main' };
  const cards = [
    card('plain'),
    card('proj', { cwd: 'C:/p/two' }),
    card('grp', { groupId: 'g_x', cwd: 'C:/p/two' }),
    card('moved'),
    card('kid', { parentHostId: 'moved' }),
    card('back', { cwd: 'C:/p/two' }),
    card('wt', { cwd: 'C:/p/two/.claude/worktrees/x' }),
  ];
  const at = Object.fromEntries(B.place(cards, cfg).map((c) => [c.key, c.board]));
  assert.deepEqual(at, { plain: null, proj: 'b_00000001', grp: 'b_00000002', moved: 'b_00000002', kid: 'b_00000002', back: null, wt: 'b_00000001' });
});

test('moving a project moves the rule and clears single moves; a card moves on its own', () => {
  const cfg = cfgWith([{ id: 'b_00000001', projects: ['c:/p/one'] }]);
  B.addBoard(cfg, { id: 'b_00000002', name: '  Two  ', pos: { x: 10.4, y: 20 }, items: { keys: ['a', 'b'], project: 'c:/p/one' } });
  assert.deepEqual(cfg.boards.map((b) => [b.id, b.name, b.projects]), [['b_00000001', 'Board', []], ['b_00000002', 'Two', ['c:/p/one']]]);
  assert.deepEqual(cfg.boards[1].pos, { x: 10, y: 20 });
  B.moveTo(cfg, { keys: ['a'] }, null);
  assert.deepEqual(cfg.sessionBoard, { a: 'main' });
  B.moveTo(cfg, { keys: ['a', 'b'], project: 'c:/p/one' }, 'b_00000001');
  assert.deepEqual(cfg.sessionBoard, {}, 'cards follow the project again');
  assert.deepEqual(cfg.boards[0].projects, ['c:/p/one']);
  B.moveTo(cfg, { keys: ['x'] }, 'b_99999999');
  assert.deepEqual(cfg.sessionBoard, { x: 'main' }, 'an unknown board means Main');
});

test('removing a board sends its sessions back to Main', () => {
  const cfg = cfgWith([{ id: 'b_00000001', inside: true }]);
  cfg.sessionBoard = { a: 'b_00000001', b: 'main' };
  cfg.view = 'b_00000001';
  B.removeBoard(cfg, 'b_00000001');
  assert.deepEqual([cfg.boards.length, cfg.sessionBoard, cfg.view], [0, { b: 'main' }, null]);
});

test('magnet: near an edge it sticks, with its offset along that edge; far away it floats', () => {
  const main = { x: 100, y: 100, width: 300, height: 400 };
  assert.deepEqual(B.snapTo({ x: 410, y: 150, width: 200, height: 100 }, main), { side: 'right', along: 50 });
  assert.deepEqual(B.snapTo({ x: 120, y: 505, width: 200, height: 100 }, main), { side: 'bottom', along: 20 });
  assert.deepEqual(B.snapTo({ x: -95, y: 100, width: 200, height: 100 }, main), { side: 'left', along: 0 });
  assert.equal(B.snapTo({ x: 600, y: 150, width: 200, height: 100 }, main), null);
  const moved = { x: 0, y: 0, width: 300, height: 450 };
  assert.deepEqual(B.stuckPos(moved, { width: 200, height: 100 }, { side: 'right', along: 50 }), { x: 300, y: 50 });
  assert.deepEqual(B.stuckPos(moved, { width: 200, height: 100 }, { side: 'bottom', along: 20 }), { x: 20, y: 450 });
  assert.deepEqual(B.stuckPos(moved, { width: 200, height: 100 }, { side: 'top', along: 0 }), { x: 0, y: -100 });
});

test('hide all, bring back the hidden ones, show all', () => {
  const cfg = cfgWith([{ id: 'b_00000001' }, { id: 'b_00000002', visible: false }, { id: 'b_00000003', inside: true }]);
  cfg.view = 'b_00000003';
  B.hideAll(cfg);
  assert.deepEqual([cfg.boards.map((b) => b.visible), cfg.view, cfg.hiddenByAll], [[false, false, true], null, ['b_00000001', 'b_00000003']]);
  B.restoreHidden(cfg);
  assert.deepEqual([cfg.boards.map((b) => b.visible), cfg.view], [[true, false, true], 'b_00000003'], 'only what hide-all hid comes back');
  B.showAll(cfg);
  assert.deepEqual(cfg.boards.map((b) => b.visible), [true, true, true]);
});

test('saved boards are checked: bad ids, names and sides are dropped or fixed', () => {
  const list = B.normalizeBoards([{ id: 'nope' }, { id: 'b_0000000a', name: '', width: 9999, stuck: { side: 'up', along: 1 } }]);
  assert.deepEqual(list.map((b) => [b.id, b.name, b.width, b.stuck, b.visible, b.inside]), [['b_0000000a', 'Board', 640, null, true, false]]);
  assert.deepEqual(B.normalizeSessionBoard({ a: 'b_0000000a', b: 'b_gone', 'bad key!': 'main', c: 'main' }, list), { a: 'b_0000000a', c: 'main' });
});

test('boards stick to Main or to each other; side by side they join, stacked they stay apart', () => {
  const main = { id: 'main', rect: { x: 1000, y: 0, width: 400, height: 500 } };
  const other = { id: 'b_00000002', rect: { x: 600, y: 0, width: 340, height: 120 } };
  assert.deepEqual(B.snapBest({ x: 942, y: 10, width: 50, height: 60 }, [main, other]), { to: 'b_00000002', side: 'right', along: 0 },
    'touching both: the nearer edge wins (and it lines up with its top)');
  assert.deepEqual(B.snapBest({ x: 600, y: 125, width: 340, height: 120 }, [main, other]), { to: 'b_00000002', side: 'bottom', along: 0 });
  assert.equal(B.snapBest({ x: 0, y: 900, width: 10, height: 10 }, [main, other]), null);
  const cfg = cfgWith([
    { id: 'b_00000001', stuck: { to: 'b_00000002', side: 'right', along: 0 } },
    { id: 'b_00000002' },
    { id: 'b_00000003', stuck: { to: 'b_00000002', side: 'bottom', along: 0 } },
    { id: 'b_00000004', stuck: { side: 'left', along: 3 } },
  ]);
  assert.deepEqual(cfg.boards[3].stuck, { to: 'main', side: 'left', along: 3 }, 'old saves stick to Main');
  const j = B.joins(cfg.boards);
  assert.equal(j.b_00000001.left, true);
  assert.equal(j.b_00000002.right, true);
  assert.equal(j.b_00000002.bottom, true);
  assert.equal(j.b_00000003.top, true);
  assert.equal(j.b_00000004, undefined, 'stuck to Main: no join');
  assert.deepEqual([...B.stuckChain(cfg.boards, 'b_00000001')].sort(), ['b_00000001', 'b_00000002'], 'its chain');
  B.removeBoard(cfg, 'b_00000002');
  assert.deepEqual(cfg.boards.map((b) => b.stuck && b.stuck.to), [null, null, 'main'], 'what was stuck to it floats free');
});

test('board names stay unique; a board stuck to one that is gone floats free', () => {
  const cfg = cfgWith([{ id: 'b_00000001', name: 'Content' }]);
  B.addBoard(cfg, { id: 'b_00000002', name: 'content' });
  B.addBoard(cfg, { id: 'b_00000003', name: 'Content' });
  assert.deepEqual(cfg.boards.map((b) => b.name), ['Content', 'content 2', 'Content 3']);
  assert.equal(B.normalizeBoards([{ id: 'b_00000001', stuck: { to: 'b_0000dead', side: 'left', along: 0 } }])[0].stuck, null);
});

test('a board holds something when it has a rule or a session on it', () => {
  const cfg = cfgWith([{ id: 'b_00000001', projects: ['c:/p/two'] }, { id: 'b_00000002' }, { id: 'b_00000003' }]);
  cfg.sessionBoard = { a: 'b_00000002' };
  const placed = B.place([card('a'), card('b')], cfg);
  assert.deepEqual([...B.withContent(cfg.boards, placed)].sort(), ['b_00000001', 'b_00000002']);
  B.moveTo(cfg, { keys: ['a'] }, null);
  assert.deepEqual([...B.withContent(cfg.boards, B.place([card('a'), card('b')], cfg))], ['b_00000001'], 'its last session moved away: empty');
});

test('magnet: edges line up when you drop it nearly in line; gaps; never off the screen; pushed out of the way', () => {
  const m = { x: 100, y: 100, width: 300, height: 400 };
  assert.deepEqual(B.snapTo({ x: 402, y: 112, width: 200, height: 100 }, m), { side: 'right', along: 0 }, 'tops lined up');
  assert.deepEqual(B.snapTo({ x: 402, y: 392, width: 200, height: 100 }, m), { side: 'right', along: 300 }, 'bottoms lined up');
  assert.deepEqual(B.snapTo({ x: 190, y: 505, width: 200, height: 100 }, m), { side: 'bottom', along: 100 }, 'right edges lined up');
  assert.deepEqual(B.snapTo({ x: 402, y: 200, width: 200, height: 100 }, m), { side: 'right', along: 100 }, 'far from any edge: as dropped');
  assert.deepEqual(B.stuckPos(m, { width: 200, height: 100 }, { side: 'right', along: 0 }, 6), { x: 406, y: 100 });
  const screen = { x: 0, y: 0, width: 1000, height: 800 };
  const right = { x: 700, y: 100, width: 300, height: 300 };
  assert.deepEqual(B.placeStuck(right, { width: 200, height: 100 }, { side: 'right', along: 0 }, 6, screen), { x: 494, y: 100, width: 200, height: 100 },
    'no room on the right: it goes to the left');
  assert.deepEqual(B.placeStuck(m, { width: 200, height: 100 }, { side: 'right', along: 0 }, 6, screen), { x: 406, y: 100, width: 200, height: 100 });
  assert.deepEqual(B.pushOut({ x: 380, y: 120, width: 100, height: 80 }, m, 6, screen), { x: 406, y: 120 }, 'pushed right, the shortest way');
  assert.deepEqual(B.pushOut({ x: 900, y: 0, width: 50, height: 50 }, m, 6, screen), null, 'not in the way: stays');
  assert.deepEqual(B.pushOut({ x: 110, y: 120, width: 100, height: 80 }, { x: 0, y: 100, width: 1000, height: 400 }, 6, screen), { x: 110, y: 14 },
    'no room beside it: up instead');
});

test('magnet: a board about as near as Main wins (you stack on it); a side that is taken is skipped', () => {
  const main = { id: 'main', rect: { x: 100, y: 100, width: 300, height: 400 } };
  const above = { id: 'b_00000002', rect: { x: 406, y: 100, width: 200, height: 150 } };
  assert.deepEqual(B.snapBest({ x: 420, y: 268, width: 120, height: 80 }, [main, above]), { to: 'b_00000002', side: 'bottom', along: 0 },
    '20 px from Main, 18 px below the board: stacks under the board');
  const screen = { x: 0, y: 0, width: 1000, height: 900 };
  const atEdge = { x: 700, y: 100, width: 300, height: 300 };
  const taken = [{ x: 494, y: 100, width: 200, height: 150 }];
  assert.deepEqual(B.placeStuck(atEdge, { width: 200, height: 100 }, { side: 'right', along: 0 }, 6, screen, taken), { x: 700, y: 406, width: 200, height: 100 },
    'no room on the right, the left is taken: below');
});

test('unplaced: no move of yours, no rule, no moved parent', () => {
  const boards = [{ id: 'b_00000001', projects: ['c:\\work'], groups: ['g1'] }];
  const cards = [
    { key: 'a', cwd: 'C:\\work' }, // its project's rule
    { key: 'b', cwd: 'C:\\play', groupId: 'g1' }, // its group's rule
    { key: 'c', cwd: 'C:\\play' }, // you moved it (to Main: that counts)
    { key: 'd', cwd: 'C:\\play', hostId: 'hd' }, // nothing says where
    { key: 'e', cwd: 'C:\\play', parentHostId: 'hc', hostId: 'he' }, // its parent: not moved either
    { key: 'f', cwd: 'C:\\play', hostId: 'hc' },
    { key: 'g', cwd: 'C:\\play', parentHostId: 'hm' }, // its parent was moved
    { key: 'm', cwd: 'C:\\play', hostId: 'hm' },
  ];
  const out = B.unplaced(cards, { boards, sessionBoard: { c: 'main', m: 'b_00000001' } });
  assert.deepStrictEqual([...out].sort(), ['d', 'e', 'f']);
});
