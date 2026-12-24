// Claude sessions on your other computers (Settings → Other computers), read over your own SSH. Claude Code keeps the
// same ~/.claude/sessions/<pid>.json there as here (registry.js): one per running session, with its name, busy / idle /
// waiting and, under Remote Control, its claude.ai id. One connection per computer stays open; a small shell loop there
// prints those files. Nothing is installed or written there, and no Claude login is read or used on either side.
const { spawn } = require('child_process');

const MAX_HOSTS = 5;
// What you would type after "ssh": a name from your SSH settings, or user@address. Never something ssh takes as an option.
const HOST_RE = /^[A-Za-z0-9_][A-Za-z0-9_.@-]{0,99}$/;
const WEB_ID_RE = /^session_[A-Za-z0-9]{8,64}$/;
const webUrl = (id) => (WEB_ID_RE.test(id) ? `https://claude.ai/code/${id}` : null);
const cleanHosts = (v) => (Array.isArray(v) ? [...new Set(v.filter((h) => typeof h === 'string' && HOST_RE.test(h)))].slice(0, MAX_HOSTS) : []);

// Goes in through stdin (sh -s), so it needs no quoting for whatever shell you use there. Only sessions whose process
// is alive. Printing fails once the connection is gone: then it ends itself.
const SCRIPT = `while :; do
  echo "@flocklet begin" || exit 0
  if cd "$HOME/.claude/sessions" 2>/dev/null; then
    for f in *.json; do
      p=\${f%.json}
      case "$p" in *[!0-9]*|"") continue ;; esac
      kill -0 "$p" 2>/dev/null || continue
      echo "@flocklet file" || exit 0
      cat "$f" 2>/dev/null
      echo
    done
  fi
  echo "@flocklet end" || exit 0
  sleep 4
done
`;

const str = (v, n) => (typeof v === 'string' && v ? v.slice(0, n) : null);
// Only what Flocklet shows. The rest of the file (sockets, process details) is dropped here.
function toEntry(d) {
  if (!d || typeof d.sessionId !== 'string' || !/^[A-Za-z0-9-]{8,80}$/.test(d.sessionId)) return null;
  return {
    sessionId: d.sessionId, name: str(d.name, 200), cwd: str(d.cwd, 400), status: str(d.status, 20),
    statusUpdatedAt: Number.isFinite(d.statusUpdatedAt) ? d.statusUpdatedAt : 0,
    bridgeSessionId: WEB_ID_RE.test(d.bridgeSessionId) ? d.bridgeSessionId : null,
  };
}

// The loop's output, in whatever pieces it arrives: onList(entries) once per whole round.
const MAX_BUFFER = 4e6;
function reader(onList) {
  let buf = '';
  let files = null; // null: outside a round (a login message, a half round)
  return (chunk) => {
    buf += chunk;
    if (buf.length > MAX_BUFFER) { buf = ''; files = null; return; }
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, '');
      buf = buf.slice(nl + 1);
      if (line === '@flocklet begin') files = [];
      else if (!files) continue;
      else if (line === '@flocklet file') files.push('');
      else if (line === '@flocklet end') {
        const out = [];
        for (const f of files) { try { const e = toEntry(JSON.parse(f)); if (e) out.push(e); } catch { /* mid-write: next round */ } }
        files = null;
        onList(out);
      } else if (files.length) files[files.length - 1] += `${line}\n`;
    }
  };
}

// Why it did not connect, from ssh's own words, as something you can act on.
const WHY = {
  key: 'It did not accept your SSH key. Flocklet can only use a computer you reach without typing a password.',
  hostkey: 'Your PC does not know this computer yet. Connect to it once yourself with ssh, then it works here.',
  name: 'No computer by this name. Use the name you type after "ssh".',
  nossh: 'The SSH client is missing on this PC (Windows Settings → Optional features → OpenSSH Client).',
  away: 'Not reachable: asleep, off, or on another network. Flocklet keeps trying.',
};
function whyFailed(text) {
  const t = String(text || '');
  if (/host key verification failed|identification has changed/i.test(t)) return 'hostkey';
  if (/permission denied|too many authentication failures/i.test(t)) return 'key';
  if (/could not resolve|name or service not known|no such host/i.test(t)) return 'name';
  if (/ENOENT/.test(t)) return 'nossh';
  return 'away';
}

const SSH_ARGS = ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2',
  '-o', 'ClearAllForwardings=yes', '-o', 'ForwardAgent=no'];
const runSsh = (host, cmd = ['ssh']) => spawn(cmd[0], [...cmd.slice(1), ...SSH_ARGS, host, 'sh', '-s'], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

// Watches one computer until you call what it returns. onList(entries) when its sessions change, onList(null) when it
// is out of reach; onState({ state: 'connecting' | 'on' | 'off', why }).
const RETRY_MS = [10e3, 30e3, 60e3];
function watchHost(host, { onList, onState = () => {}, run = runSsh, retryMs = RETRY_MS }) {
  let child = null;
  let timer = null;
  let tries = 0;
  let stopped = false;
  const connect = () => {
    let said = '';
    let last = null;
    let over = false;
    const ended = (extra = '') => {
      if (over || stopped) return;
      over = true;
      child = null;
      onList(null);
      onState({ state: 'off', why: whyFailed(said + extra) });
      timer = setTimeout(connect, retryMs[Math.min(tries, retryMs.length - 1)]);
      tries += 1;
    };
    if (!tries) onState({ state: 'connecting', why: null });
    try { child = run(host); } catch (e) { ended(` ${e.code || e.message}`); return; }
    const read = reader((list) => {
      if (over || stopped) return;
      tries = 0;
      const sig = JSON.stringify(list);
      if (sig === last) return;
      if (last === null) onState({ state: 'on', why: null });
      last = sig;
      onList(list);
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', read);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { said = (said + d).slice(-4000); });
    child.stdin.on('error', () => { /* it closed first: 'close' says so */ });
    child.on('error', (e) => ended(` ${e.code || ''}`));
    child.on('close', () => ended());
    child.stdin.end(SCRIPT);
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    if (child) try { child.kill(); } catch { /* already gone */ }
  };
}

module.exports = { HOST_RE, WEB_ID_RE, MAX_HOSTS, SCRIPT, WHY, webUrl, cleanHosts, toEntry, reader, whyFailed, runSsh, watchHost };
