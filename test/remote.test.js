const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Remote = require('../src/remote');
const Boards = require('../src/boards');
const Grouping = require('../renderer/grouping');
const { SessionStore } = require('../src/store');

const WEB = 'session_01ABCDEFGHJKLMNPQRSTUVWX';
const entry = (over = {}) => ({ sessionId: '11111111-aaaa', name: 'game-art', cwd: '/home/me/Projects/game', status: 'idle', statusUpdatedAt: 5000, bridgeSessionId: WEB, ...over });
function setup() {
  let t = 1_000_000;
  const store = new SessionStore({ now: () => t });
  const card = (id = '11111111-aaaa') => store.snapshot().cards.find((c) => c.id === id);
  return { store, card, tick: (ms) => { t += ms; } };
}

test('a computer is a name you give ssh, never an option or a command', () => {
  assert.deepEqual(Remote.cleanHosts(['laptop', 'me@10.0.0.4', 'laptop', '-oProxyCommand=calc', 'a b', 'x;rm', '', 5, null]), ['laptop', 'me@10.0.0.4']);
  assert.equal(Remote.cleanHosts(['a', 'b', 'c', 'd', 'e', 'f']).length, Remote.MAX_HOSTS);
  assert.deepEqual(Remote.cleanHosts('laptop'), []);
});

test('only a real Remote Control id becomes a claude.ai address', () => {
  assert.equal(Remote.webUrl(WEB), `https://claude.ai/code/${WEB}`);
  for (const bad of ['session_../../x', 'local_abc', 'session_', null, `${WEB}?x=1`]) assert.equal(Remote.webUrl(bad), null);
});

test('the reader takes whole rounds only, in any pieces, past login messages and half-written files', () => {
  const rounds = [];
  const read = Remote.reader((l) => rounds.push(l));
  const text = `Welcome!\n@flocklet file\n{"sessionId":"no-round-yet"}\n@flocklet begin\n@flocklet file\n${JSON.stringify({ ...entry(), messagingSocketPath: '/secret' }, null, 2)}\n`
    + `@flocklet file\n{"sessionId":"2222\n@flocklet file\n{"sessionId":"bad id!"}\n@flocklet end\r\n@flocklet begin\n@flocklet end\n`;
  for (let i = 0; i < text.length; i += 7) read(text.slice(i, i + 7));
  assert.deepEqual(rounds, [[entry()], []], 'one good session, then none; nothing but what Flocklet shows');
});

test('why it did not connect, in words you can act on', () => {
  assert.equal(Remote.whyFailed('me@laptop: Permission denied (publickey).'), 'key');
  assert.equal(Remote.whyFailed('Host key verification failed.'), 'hostkey');
  assert.equal(Remote.whyFailed('ssh: Could not resolve hostname laptop: No such host is known.'), 'name');
  assert.equal(Remote.whyFailed('ssh: connect to host laptop port 22: Connection timed out'), 'away');
  assert.equal(Remote.whyFailed(' ENOENT'), 'nossh');
  for (const k of ['key', 'hostkey', 'name', 'nossh', 'away']) assert.ok(Remote.WHY[k]);
});

function fakeSsh() {
  const kids = [];
  const run = () => {
    const c = new EventEmitter();
    for (const k of ['stdout', 'stderr']) { c[k] = new EventEmitter(); c[k].setEncoding = () => {}; }
    c.stdin = new EventEmitter();
    c.stdin.end = (s) => { c.script = s; };
    c.kill = () => { c.killed = true; };
    kids.push(c);
    return c;
  };
  return { kids, run };
}
const round = (...list) => `@flocklet begin\n${list.map((e) => `@flocklet file\n${JSON.stringify(e)}\n`).join('')}@flocklet end\n`;

test('one connection: sessions when they change, out of reach when it drops, then it tries again', async () => {
  const { kids, run } = fakeSsh();
  const got = [];
  const states = [];
  const stop = Remote.watchHost('laptop', { run, retryMs: [5], onList: (l) => got.push(l && l.length), onState: (s) => states.push(`${s.state}${s.why ? `:${s.why}` : ''}`) });
  assert.equal(kids[0].script, Remote.SCRIPT);
  kids[0].stdout.emit('data', round(entry()));
  kids[0].stdout.emit('data', round(entry())); // the same again: nothing new to say
  kids[0].stdout.emit('data', round(entry(), entry({ sessionId: '22222222-bbbb' })));
  kids[0].stderr.emit('data', 'Connection timed out');
  kids[0].emit('error', Object.assign(new Error('x'), { code: 'X' }));
  kids[0].emit('close', 255); // both events: one retry only
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(kids.length, 2);
  kids[1].stdout.emit('data', round(entry()));
  assert.deepEqual(got, [1, 2, null, 1]);
  assert.deepEqual(states, ['connecting', 'on', 'off:away', 'on']);
  stop();
  assert.ok(kids[1].killed);
  kids[1].emit('close', 0);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(kids.length, 2, 'removed: no more tries');
  assert.deepEqual(got, [1, 2, null, 1]);
});

const SH = ['C:/Program Files/Git/bin/sh.exe', '/bin/sh'].find((p) => fs.existsSync(p));
test('the script runs in a real shell: living sessions only, and it ends when nobody listens', { skip: !SH }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'flocklet-remote-'));
  const dir = path.join(home, '.claude', 'sessions');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '999999999.json'), JSON.stringify(entry({ sessionId: 'dead-dead-dead' })));
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify(entry({ sessionId: 'notes-notes' })));
  // one round: the sleep between rounds ends it; the shell's own pid stands for a living session
  const once = Remote.SCRIPT.replace('sleep 4', 'exit 0');
  const script = `cp "$HOME/.claude/live" "$HOME/.claude/sessions/$$.json"\n${once}`;
  fs.writeFileSync(path.join(home, '.claude', 'live'), JSON.stringify(entry()));
  const r = spawnSync(SH, ['-s'], { input: script, env: { ...process.env, HOME: home.replace(/\\/g, '/') }, encoding: 'utf8', timeout: 20000 });
  const rounds = [];
  Remote.reader((l) => rounds.push(l))(r.stdout);
  fs.rmSync(home, { recursive: true, force: true });
  assert.deepEqual(rounds, [[entry()]], r.stderr);
});

test('a session on another computer is a card by itself; a click goes to claude.ai', () => {
  const { store, card } = setup();
  store.applyRemote('laptop', [entry()]);
  const c = card();
  assert.deepEqual([c.name, c.group, c.state, c.remote, c.web, c.canJump, c.hostId, c.terminal, c.remoteControl], ['game-art', 'active', 'idle', 'laptop', true, true, WEB, false, true]);
  assert.equal(c.key, '11111111-aaaa', 'its key does not follow its Remote Control id');
  store.applyRemote('laptop', [entry({ bridgeSessionId: null })]);
  assert.equal(card().canJump, false, 'no Remote Control: nothing to open');
  store.applyRegistry([]);
  store.applyDesktop([]);
  assert.ok(card(), "this PC's own lists do not touch it");
  assert.equal(store.transcriptOf('11111111-aaaa', 'p', (...a) => a.join('/')), null);
  assert.deepEqual(store.contextTargets('p', (...a) => a.join('/')), []);
});

test('it works, needs you, finishes: from its status alone', () => {
  const { store, card } = setup();
  store.applyRemote('laptop', [entry({ status: 'busy', statusUpdatedAt: 6000 })]);
  assert.equal(card().state, 'working');
  store.applyRemote('laptop', [entry({ status: 'waiting', statusUpdatedAt: 7000 })]);
  assert.equal(card().state, 'waiting');
  assert.equal(card().waiting.actionable, false, 'answered on claude.ai');
  store.applyRemote('laptop', [entry({ status: 'busy', statusUpdatedAt: 8000 })]);
  assert.equal(card().state, 'working');
  store.applyRemote('laptop', [entry({ status: 'idle', statusUpdatedAt: 9000 })]);
  assert.deepEqual([card().state, card().since], ['done', 9000]);
  store.applyRemote('laptop', [entry({ status: 'waiting', statusUpdatedAt: 10000 })]);
  store.applyRemote('laptop', [entry({ status: 'idle', statusUpdatedAt: 11000 })]);
  assert.deepEqual([card().state, card().since, card().activity], ['done', 11000, null], 'answered there, and it ended between two looks');
});

test('out of reach it rests; what it finished meanwhile shows when it is back', () => {
  const { store, card } = setup();
  store.applyRemote('laptop', [entry({ status: 'busy', statusUpdatedAt: 6000 })]);
  store.applyRemote('laptop', null);
  assert.deepEqual([card().state, card().offline, card().activity, card().remoteControl], ['idle', true, null, false]);
  store.applyRemote('laptop', [entry({ status: 'idle', statusUpdatedAt: 9000 })]);
  assert.deepEqual([card().state, card().offline], ['done', false]);
});

test('a card you closed stays closed, after a restart too, until it does something', () => {
  const a = setup();
  a.store.applyRemote('laptop', [entry()]);
  a.store.hide('11111111-aaaa');
  a.store.applyRemote('laptop', null);
  a.store.applyRemote('laptop', [entry()]);
  assert.equal(a.card().group, 'idle');
  const b = setup();
  b.store.restoreDeck(a.store.deckKeys());
  b.store.applyRemote('laptop', [entry()]);
  assert.equal(b.card().group, 'idle');
  b.store.applyRemote('laptop', [entry({ status: 'busy', statusUpdatedAt: 9000 })]);
  assert.equal(b.card().group, 'active');
  assert.deepEqual(b.store.deckKeys(), ['11111111-aaaa']);
});

test('ended there: the card stays until you close it; computer removed: all its sessions go', () => {
  const { store, card } = setup();
  store.applyRemote('laptop', [entry({ status: 'busy' }), entry({ sessionId: '22222222-bbbb' })]);
  store.applyRemote('laptop', [entry({ sessionId: '22222222-bbbb' })]);
  assert.deepEqual([card().state, card().canJump], ['idle', false]);
  store.hide('11111111-aaaa');
  assert.equal(card(), undefined);
  store.applyRemote('server', [entry({ sessionId: '33333333-cccc' })]);
  store.dropRemote('laptop');
  assert.deepEqual(store.snapshot().cards.map((c) => c.id), ['33333333-cccc']);
});

test("a session of this PC is never taken for another computer's", () => {
  const { store, card } = setup();
  store.applyRegistry([{ ...entry(), hostSessionId: 'local_abc' }]);
  store.applyRemote('laptop', [entry({ name: 'copy' })]);
  assert.deepEqual([card().name, card().remote, card().hostId, card().remoteControl, card().web], ['game-art', null, 'local_abc', true, false]);
  store.applyRegistry([{ ...entry({ bridgeSessionId: undefined }), hostSessionId: 'local_abc' }]);
  assert.equal(card().remoteControl, false, 'Remote Control turned off');
});

test("another computer's project joins the board of the same project here", () => {
  const boards = Boards.normalizeBoards([{ id: 'b_00000001', name: 'Game', projects: ['d:\\projects\\game'] }]);
  const far = { key: 'r', cwd: '/home/me/Projects/Game', remote: 'laptop' };
  const near = { key: 'l', cwd: 'C:\\other\\game', remote: null };
  assert.deepEqual(Boards.place([far, near], { boards }).map((c) => c.board), ['b_00000001', null], 'here, only the exact folder counts');
  assert.deepEqual([...Boards.unplaced([far, near], { boards })], ['l']);
  assert.equal(Grouping.arrange([far], 'folder')[0].label, 'Game · laptop');
});
