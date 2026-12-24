// Anthropic's rules for tools like this one (code.claude.com/docs/en/legal-and-compliance, anthropic.com/legal/consumer-terms):
// never touch a Claude login, never use the service by itself, no Claude in the name. These tests keep it so.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const files = ['src', 'renderer'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true })
  .filter((f) => /\.(js|html)$/.test(f)).map((f) => path.join(d, f).replace(/\\/g, '/')));
const text = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
const where = (re) => files.filter((f) => re.test(text[f]));

test('no code knows where a Claude login is, or what one looks like', () => {
  assert.ok(files.length > 15);
  assert.deepEqual(where(/\.credentials|oauth|(access|refresh|session)_?token|sk-ant|safeStorage|\bcookies?\b|sessionKey|keychain|Login Data/i), []);
});

test('no code calls Anthropic: a claude.ai page only opens in your browser, on your click', () => {
  assert.deepEqual(where(/(api|console|platform)\.(anthropic|claude)\.com/i), []);
  assert.deepEqual(where(/https?:\/\/[a-z.]*claude\.(ai|com)/i), ['src/remote.js']);
  assert.deepEqual(where(/\bfetch\(|XMLHttpRequest|new WebSocket|EventSource|require\(['"](node:)?(https|http2|tls|net)['"]\)|net\.request|\bhttp\.(get|request)\(/), []);
  assert.deepEqual(where(/webUrl\(/), ['src/main.js']); // openSession: ui:jump and a clicked notification
});

test('its name is its own', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const n of [pkg.name, pkg.productName, pkg.build && pkg.build.productName]) assert.doesNotMatch(n || '', /claude|anthropic/i);
});
