# Flocklet

A floating flock of pets for your **Claude Code desktop** sessions. Each session is a little character
that shows what its agent is doing, so you can keep working elsewhere and still see who needs you.

- **See every session at a glance**: working, thinking, waiting for you, done, error. Grouped by project
  (like Claude's sidebar), with parent and child sessions nested.
- **Answer from the panel**: permission requests (Allow / Always / Deny) and multiple-choice questions,
  without switching windows. One click jumps into the session in Claude.
- **Three views**: the full panel with a dockable sidebar, a minimised stats bar, or a **pet dock** (a slim
  taskbar of pets with speech bubbles: `?` question, `!` permission, `✓` done).
- **Notifications** when a session finishes or needs you; per-session mute.
- **Make it yours**: ready-made styles or your own palette + look, light/dark following Windows, pets and
  colours per session; resize, fold groups, pin sessions.
- **Drag to arrange**: pick up a card, a pet or a group and drop it where you want it. The card folds into
  its pet while you carry it, and a parent takes its children along. Busy pets do a little emote now and then.
- **Trash**: while you carry a session, a trash pops up at the bottom middle of the screen. Drop it there and it leaves
  Flocklet; in Claude nothing changes. It is back when you prompt it or it needs you.
- **Boards**: drag a group or a session out of the panel and it becomes a board of its own, with its own name and
  style. Drop it near the panel and it sticks there and moves with it; drop it anywhere else and it floats free.
  In the sidebar, tabs switch the main card between Main and its boards (+ makes a new one), and toggles show or
  hide boards in their own windows. Drop a session on a tab or toggle to move it there. Boards get an icon, can be
  pet docks too, and join side by side or stack when you drop them next to each other.
- **Big Flocklet**: the four-corner button in the sidebar opens a Flocklet where every board is a room and your
  sessions are pets at their desks: they type while working, pace while thinking, step up and jump when they need
  you, and their subagents trail along. When one session messages another, its pet walks over to chat (or sends a
  letter to another room). Drag pets between rooms to move sessions; place rooms anywhere, pan and zoom; each room
  wears its board's style. Environments are tabs with the rooms you pick, each with its own layout; minimise rooms
  to a name bar. Sessions, Settings and each room's style are there too. It fills the screen down to
  the taskbar; the button in its corner or F11 covers the taskbar too. Esc takes you back; Close keeps it running in
  the background, and the tray chick or Ctrl+Alt+A brings it back.
- **Your other computers**: pick one from your SSH settings, and the Claude sessions running there show up
  too, in the room of the same project. Click one that has Remote Control on to open it on claude.ai. Sessions on this
  PC that you can go on with from your phone carry a little phone.
- **To review**: a session that finished stays done, with a little hand, until you pet it (even after a restart),
  so you can see what you still have to look at.
- **Line up prompts, or send one now**: give a session its next prompts. Next ones go in by themselves, one each time
  a turn ends; Waiting ones stay until you send them. Send now reaches a working session at its next step.
- **Read the chat**: a session's whole chat in a pop-up, kept current while it works (or click a done card's reply).
- **Right-click a session** to open, pin, hide, mute, rename (only in Flocklet) or move it. The sidebar's eye hides
  every panel but itself.
- **A one-minute tour** on first start (reopen it from the tray or Settings).

## Install

Download `Flocklet-Setup-x.y.z.exe` from [Releases](https://github.com/vrosi21/flocklet/releases) and run it.
Flocklet installs for your user (no admin), starts with Windows (switch it off in Settings or the tray
menu) and tells you when an update is ready.

Windows may show a SmartScreen warning the first time, because the installer is not code-signed yet:
**More info → Run anyway**.

Requires Windows 10/11 and the Claude desktop app with Claude Code.

## How it works and what it touches

Everything stays on your computers.

- On start, Flocklet adds HTTP hooks to `~/.claude/settings.json` (a backup is made first) that send
  session events to `127.0.0.1:4777` with a random token; on quit it removes them again.
- It reads Claude's local session files to list your sessions and their parent/child links, and a session's
  transcript when you open its chat.
- Flocklet never reads your Claude login and never contacts Anthropic; its only network traffic is the
  GitHub update check, and SSH to other computers if you add them.
- For a computer you add in Settings, it runs `ssh <name>` with your own SSH setup (keys only, it never asks for a
  password) and reads Claude Code's session files there (`~/.claude/sessions`): names, folders and status. It writes
  and installs nothing there. It connects only to a computer your PC already knows, without any forwarding, and tries
  rarely after it was turned away. To offer you a list it reads the names in `~/.ssh/config`, never your keys.
- Answers you give in the panel go back only to the waiting Claude Code session.
- Prompts you line up stay in Flocklet's settings on your computer. When that session's turn ends, Flocklet's hook
  hands the next one to it (Claude shows it as a Stop hook message); a message you send now goes in after its next
  tool step, as hook context. Flocklet never types into Claude: sending to a session that is not working copies the
  prompt for you to paste.
- If Claude Code is set to skip these hooks (your organisation's policy, or `disableAllHooks` in your settings),
  Flocklet says so in the panel and keeps showing your session list. It never changes or works around that.

Flocklet is an independent project. It is not made by, affiliated with or endorsed by Anthropic.
"Claude" is a trademark of Anthropic.

## Build from source

```bash
npm install
npm test
npm start          # run from source (or double-click Flocklet.vbs)
npm run dist       # build the installer into dist/
```

## Releasing

```bash
# 1. write what changed into RELEASE_NOTES.md (and CHANGELOG.md)
npm version patch     # or minor; makes the commit and the tag
git push --follow-tags
```

The **Release** workflow tests, builds the installer and publishes it to GitHub Releases. Installed copies
check every 6 hours (and on start) and show an "Update ready · Restart now / Later" dialog.
