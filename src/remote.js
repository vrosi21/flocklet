// Claude sessions on your other computers (Settings → Other computers), read over your own SSH. Claude Code keeps the
// same ~/.claude/sessions/<pid>.json there as here (registry.js): one per running session, with its name, busy / idle /
// waiting and, under Remote Control, its claude.ai id. One connection per computer stays open; a small shell loop there
// prints those files. Nothing is installed or written there, and no Claude login is read or used on either side.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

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

// Text from another computer: one plain line, without control characters or ones that turn the writing direction.
const str = (v, n) => (typeof v === 'string' && v ? v.slice(0, n).replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ') : null);
// Only what Flocklet shows. The rest of the file (sockets, process details) is dropped here.
function toEntry(d) {
  if (!d || typeof d.sessionId !== 'string' || !/^[A-Za-z0-9-]{8,80}$/.test(d.sessionId)) return null;
  return {
    sessionId: d.sessionId, name: str(d.name, 200), cwd: str(d.cwd, 400), status: str(d.status, 20),
    statusUpdatedAt: Number.isFinite(d.statusUpdatedAt) ? d.statusUpdatedAt : 0,
    bridgeSessionId: WEB_ID_RE.test(d.bridgeSessionId) ? d.bridgeSessionId : null,
  };
}

// The loop's output, in whatever pieces it arrives: onList(entries) once per whole round. false: far more than session
// files can be, stop listening (whatever is wrong over there must not fill this PC's memory or your panel).
const MAX_ROUND = 2e6;
const MAX_FILES = 100;
function reader(onList) {
  let buf = '';
  let files = null; // null: outside a round (a login message, a half round)
  let size = 0; // since the last whole round
  return (chunk) => {
    size += chunk.length;
    if (size > MAX_ROUND) { buf = ''; files = null; return false; }
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, '');
      buf = buf.slice(nl + 1);
      if (line === '@flocklet begin') files = [];
      else if (!files) continue;
      else if (line === '@flocklet file') { if (files.length >= MAX_FILES) return false; files.push(''); }
      else if (line === '@flocklet end') {
        const out = [];
        for (const f of files) { try { const e = toEntry(JSON.parse(f)); if (e) out.push(e); } catch { /* mid-write: next round */ } }
        files = null;
        size = buf.length;
        onList(out);
      } else if (files.length) files[files.length - 1] += `${line}\n`;
    }
    return true;
  };
}

// Why it did not connect, from ssh's own words, as something you can act on.
const WHY = {
  key: 'It did not accept your SSH key. Flocklet can only use a computer you reach without typing a password.',
  keyfile: 'Other users of this PC can read your SSH key file, so ssh will not use it. Connect once yourself with ssh: it names the file to fix.',
  hostkey: 'Your PC does not know this computer yet. Connect to it once yourself with ssh, then it works here.',
  changed: 'Its identity is not the one your PC remembers, so Flocklet stays away. Find out why (a new installation?) before you trust it.',
  name: 'Not found under this name. Use the name you type after "ssh"; if that is right, check your network or VPN.',
  nossh: 'The SSH client is missing on this PC (Windows Settings → Optional features → OpenSSH Client).',
  odd: 'It answers, but not with Claude sessions. This works with Linux and Mac computers.',
  away: 'Not reachable: asleep, off, or on another network. Flocklet keeps trying.',
};
function whyFailed(text) {
  const t = String(text || '');
  if (/identification has changed/i.test(t)) return 'changed';
  if (/host key verification failed|host key is known/i.test(t)) return 'hostkey';
  if (/unprotected private key|bad permissions/i.test(t)) return 'keyfile';
  if (/permission denied|too many authentication failures/i.test(t)) return 'key';
  if (/could not resolve|name or service not known|no such host/i.test(t)) return 'name';
  if (/ENOENT/.test(t)) return 'nossh';
  if (/not recognized|not found|flocklet: odd/i.test(t)) return 'odd';
  return 'away';
}

// Windows' own ssh by its full path, else the one on your PATH: never an ssh.exe that lies in the current folder.
function findSsh({ platform = process.platform, env = process.env, exists = fs.existsSync } = {}) {
  if (platform !== 'win32') return 'ssh';
  const dirs = [path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH'), ...String(env.PATH || env.Path || '').split(';')];
  return dirs.filter((d) => /^[A-Za-z]:[\\/]/.test(d)).map((d) => path.win32.join(d, 'ssh.exe')).find((f) => exists(f)) || null;
}
// No prompts, only a computer your PC already knows, and nothing but this one command: no forwarding, no agent, and
// no local or remote command your SSH settings may have for this name.
const SSH_ARGS = ['-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15',
  '-o', 'ServerAliveCountMax=2', '-o', 'ClearAllForwardings=yes', '-o', 'ForwardAgent=no', '-o', 'ForwardX11=no',
  '-o', 'PermitLocalCommand=no', '-o', 'RemoteCommand=none'];
function runSsh(host, cmd = [findSsh()]) {
  if (!HOST_RE.test(host)) throw new Error('not a name'); // (cleanHosts sees to it; this is the last door)
  if (!cmd[0]) throw Object.assign(new Error('no ssh'), { code: 'ENOENT' });
  return spawn(cmd[0], [...cmd.slice(1), ...SSH_ARGS, host, 'sh', '-s'], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
}

// The computers in your SSH settings (~/.ssh/config and the files it includes), so that adding one is a click. Only
// their names are read, only for Settings; no key is opened and nothing connects. Git servers are left out.
const GIT_RE = /(^|[.@])(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org|dev\.azure\.com)$/i;
const MAX_NAMES = 12;
async function sshNames(file = path.join(os.homedir(), '.ssh', 'config')) {
  const names = new Set();
  const seen = new Set();
  const read = async (f) => {
    if (seen.has(f) || seen.size >= 20) return;
    seen.add(f);
    let text = '';
    try {
      const st = await fs.promises.stat(f);
      if (!st.isFile() || st.size > 256e3) return;
      text = await fs.promises.readFile(f, 'utf8');
    } catch { return; }
    let block = { hosts: [], git: false };
    const close = () => { if (!block.git) block.hosts.forEach((n) => names.add(n)); block = { hosts: [], git: false }; };
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z]+)(?:\s*=\s*|\s+)(.+?)\s*$/);
      if (!m) continue;
      const key = m[1].toLowerCase();
      const vals = (m[2].match(/"[^"]*"|\S+/g) || []).map((v) => v.replace(/^"|"$/g, ''));
      if (key === 'host') { close(); block.hosts = vals.filter((v) => HOST_RE.test(v) && !GIT_RE.test(v)); }
      else if (key === 'match') close();
      else if ((key === 'user' && vals[0] === 'git') || (key === 'hostname' && GIT_RE.test(vals[0]))) block.git = true;
      else if (key === 'include') for (const v of vals) await include(v);
    }
    close();
  };
  const include = async (v) => {
    if (/^[\\/]{2}/.test(v)) return; // not onto the network for a list of names
    const full = path.resolve(path.dirname(file), v.replace(/^~(?=[\\/])/, os.homedir()));
    const last = path.basename(full);
    if (!/[*?]/.test(last)) { await read(full); return; }
    const re = new RegExp(`^${last.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
    let all = [];
    try { all = await fs.promises.readdir(path.dirname(full)); } catch { return; }
    for (const n of all.filter((x) => re.test(x)).sort()) await read(path.join(path.dirname(full), n));
  };
  await read(file);
  return [...names].slice(0, MAX_NAMES);
}

// Watches one computer until you call what it returns. onList(entries) when its sessions change, onList(null) when it
// is out of reach; onState({ state: 'connecting' | 'on' | 'off', why }).
const RETRY_MS = [10e3, 30e3, 60e3];
// It turned us away: trying again soon cannot help, and many servers lock out a PC that keeps failing to log in.
const REFUSED = ['key', 'keyfile', 'hostkey', 'changed', 'odd'];
const REFUSED_MS = 15 * 60e3;
const SILENT_MS = 45e3; // connected, yet no round for this long (they come every 4 s): hung, start over
function watchHost(host, { onList, onState = () => {}, run = runSsh, retryMs = RETRY_MS, refusedMs = REFUSED_MS, silentMs = SILENT_MS }) {
  let child = null;
  let timer = null;
  let silent = null;
  let tries = 0;
  let stopped = false;
  const connect = () => {
    let said = '';
    let last = null;
    let over = false;
    const ended = (extra = '') => {
      if (over || stopped) return;
      over = true;
      clearTimeout(silent);
      if (child) try { child.kill(); } catch { /* already gone */ }
      child = null;
      const why = whyFailed(said + extra);
      onList(null);
      onState({ state: 'off', why });
      timer = setTimeout(connect, REFUSED.includes(why) ? refusedMs : retryMs[Math.min(tries, retryMs.length - 1)]);
      tries += 1;
    };
    const waitForRound = () => { clearTimeout(silent); silent = setTimeout(ended, silentMs); };
    if (!tries) onState({ state: 'connecting', why: null });
    try { child = run(host); } catch (e) { ended(` ${e.code || e.message}`); return; }
    const read = reader((list) => {
      if (over || stopped) return;
      waitForRound();
      tries = 0;
      said = ''; // it works: what its login said ("command not found", ...) is no reason for a later drop
      const sig = JSON.stringify(list);
      if (sig === last) return;
      if (last === null) onState({ state: 'on', why: null });
      last = sig;
      onList(list);
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => { if (!over && !stopped && !read(d)) ended(' flocklet: odd'); });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { said = (said + d).slice(-4000); });
    child.stdin.on('error', () => { /* it closed first: 'close' says so */ });
    child.on('error', (e) => ended(` ${e.code || ''}`));
    child.on('close', () => ended());
    child.stdin.end(SCRIPT);
    waitForRound();
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(silent);
    if (child) try { child.kill(); } catch { /* already gone */ }
  };
}

module.exports = { HOST_RE, WEB_ID_RE, MAX_HOSTS, SCRIPT, SSH_ARGS, WHY, webUrl, cleanHosts, toEntry, reader, whyFailed, findSsh, sshNames, runSsh, watchHost };
