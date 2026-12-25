# Changelog

## 0.10.3

- The big Flocklet (the four-corner button in the sidebar) leaves the taskbar visible now: it fills the screen down to it.
- A full screen button in its corner, between Minimise and Close, covers the taskbar too; F11 does the same. Flocklet
  remembers which one you use.

## 0.10.2

- A trash: pick up a session, in full screen or in the normal view, and a trash pops up at the bottom middle of the
  screen. Its lid opens when you are over it; let go and the session leaves Flocklet, pinned or not. Nothing is deleted
  and nothing changes in Claude. It is back, in the same room, when you prompt it or it needs you, or when you pin it in
  Sessions.
- A session you removed no longer sends a "done" notification.
- Fix: a session on another computer that you hid while it worked came back a few seconds later.
- Fix: full screen covers exactly one display, taskbar included. It was 14 pixels too wide, which showed on the display
  beside it, and ended above the taskbar.
- It stays exact when you move it to another display (Win+Shift+arrow), or when one is plugged in, unplugged or changed.
- Minimise and Close in the top right corner of full screen. Minimise puts it on the taskbar. Close takes it off the
  screen while Flocklet runs on; the tray chick or Ctrl+Alt+A brings it back as you left it.
- In full screen, the tray chick and Ctrl+Alt+A now send it away and bring it back, like the normal view. Back or Esc
  still returns to the normal view, and so does "Leave full screen" in the tray menu.

## 0.10.1

- Other computers: Settings lists the names in your SSH settings; one click adds one. Only the names are read, no key
  is opened, and nothing connects until you click. Git servers are left out.
- A name that cannot work says why, and your text stays in the box. A computer that is off the air has "Try again".
- Turned away (wrong key, unknown or changed identity): Flocklet waits 15 minutes before it tries again, so a server
  that locks out failed logins never locks out your PC. Before, it tried every minute.
- A computer whose identity changed is reported as that, no longer as one to simply connect to once.
- A key file other users of the PC can read, a computer that is no Linux or Mac, a connection that hangs, and one that
  sends far too much are each noticed and handled.
- ssh is started by its full Windows path, only for computers your PC already knows, and without any forwarding or
  extra command your SSH settings may have for that name.
- New tests keep it within Anthropic's rules: no code that touches a Claude login, none that calls Anthropic's service.

## 0.10.0

- Other computers (Settings): type the name you give ssh, and the Claude sessions running there show up like the rest,
  with a laptop by their name: working, needs you, done, idle. A click opens one that has Remote Control on at its
  claude.ai page. Up to five computers, Linux or Mac.
- They join the room (board) of the same project here, by its folder's name; one with no room asks where it lives.
- When that computer is asleep or away its sessions rest and say "away"; Flocklet keeps trying and picks them up again.
  Settings says why when it cannot connect. Remove a computer and its sessions leave Flocklet (they keep running there).
- How: Flocklet reads Claude Code's own small status files over your own SSH, without a password prompt. Nothing is
  installed or written there, and no Claude login is read. Not from here: answering, reading the chat and lining up
  prompts, which need Flocklet's hooks.
- Remote Control on a session of this PC: a little phone by its name. A terminal session with it on opens with a click.
- "Pet world" is now simply Flocklet, full screen.
- Fix: a session that stopped waiting and ended at once kept an old finish time, so it could miss "to review".

## 0.9.1

- Pets | Cards in the pet world's bar: the same rooms as cards, the normal view's rows in a grid, without leaving
  fullscreen. Each card wears its board's style; a room inside another comes right after it ("in Alpha").
- On the cards: drag a session onto another card to move it there (Esc while carrying keeps it where it was), click
  it for its chat, right-click it for its menu. A room's menu, rename, minimise and Sessions / Settings work as on
  the map; the map's own tools (zoom, Fit, Tidy rooms, Names, Beds & desks) step aside.
- The look you pick is kept: the pet world opens in it next time.

## 0.9.0

- Beds: every pet has a bed as well as a desk. An idle or asleep session's pet walks to its bed and sleeps under a
  blanket in its colour; anything else gets it up and back to its desk.
- Beds & desks (a toolbar button): drag anyone's bed or desk where you like. The pets step back while you do, and
  each piece says whose it is (the full name on hover). A room's menu puts its desks and beds back in rows.
- Rooms in rooms: drop a room onto another to put it inside (Shift: just move it), or use the room's menu (Put it
  inside / Take it out, onto the map). A room holds its own sessions and other rooms, up to three deep. Drag a room
  out of its parent to another room, to another place in the row, or onto the map.
- The rooms inside a room: Side by side, Stacked, Grid or Free. In Free you move and resize them by hand, and the
  room's own floor (its hall) too.
- New sessions: one with no room yet gets a "New" tag, and Main's room says how many are new. Click it to say where
  it lives, or drag it there (even within Main). A session you placed once goes back to that room.
- Deleting a room puts the rooms inside it where it was.

## 0.8.5

- Fix: deleting a pet world environment asked inside the tab strip, where the question and its Delete button were
  cut off. It asks in a card under the tabs now (Keep / Delete; Esc or a click outside keeps it).
- The pet world's bar fits any window: when it is short of room the buttons drop their words first (their tooltips
  stay), then the title its name. Tabs that still do not fit scroll with the wheel, keep their place, and the open
  tab is brought into sight. The "Pet world" title no longer wraps and gets cut.
- Fix: the bar's drop-downs (add a room, the delete question) could open under the "no rooms yet" card or a pet's
  card, so their rows could not be clicked. They are on top now.
- Fix: a button's tooltip no longer comes back over the card it just opened.
- Fix: a waiting session's question in the pet world took the world title's large bold style (two things shared a
  class name).
- Menus taller than the window (a session's or a room's, with many boards) scroll instead of running off the bottom.

## 0.8.4

- Only the sidebar out (Main minimised, or the panels hidden): no grip (there is no panel to move it beside) and no
  resize edges; main ignores edge drags then too.
- Fix, in that state: the eye said "Show the panels again" but did nothing after Main's own minimise; it brings Main
  back now. Sessions and Settings opened a drawer you could not see; they bring Main back with it.
- Settings > Size offers only what the view can do: the pet dock sizes itself (no Reset width or Automatic height),
  the minimised bar has no height to reset (its "Automatic height" switched the list instead).

## 0.8.3

- Fix: the pet world could open behind the window you were in, so Flocklet looked minimised. Main hid before the
  world was on screen, Windows handed the focus to the app behind it, and then refused it to the world. Main now
  stays up until the world is shown (on top for a moment, so it comes in above everything), and hides after. A world
  that has not drawn in 4 s is shown anyway; one closed while it loads never hides Main.
- Fix: quitting or updating with the pet world open logged an error (`Object has been destroyed`).

## 0.8.2

- Send a message to a working session mid-turn: Send now in its prompt box (Ctrl+Shift+Enter), or Send on a prompt
  you lined up. It waits under Sending until the session's next tool step, when Flocklet's PostToolUse hook hands
  over everything sent now, in order, as `hookSpecificOutput.additionalContext` (Claude Code's documented way for a
  hook to add context; never at a subagent's step). If the turn ends first, the Stop hook hands them over before any
  other prompt. A session that is not working gets it copied with its chat opened, kept as waiting until you paste
  it. `queue.js`: `now` items, `takeNow`, `nowContext`. A working session's menu says Send a message.
- Fix: a New room made in the pet world also switched Main's card to it and opened its name field there, hidden;
  that field kept the focus, so Main's card stopped redrawing until you clicked it (since 0.7.2). The world names
  its new room in its own bar, and Main's card stays as it was (`ui:board` knows the world window).
- Fix: a prompt you just added could show only after you left the box, when another update came in between.
- The chat pop-up reads the session as it is now, even when its window has not redrawn yet.

## 0.8.1

- Read a session's chat in a pop-up: "Read the chat" in its right-click menu, or click a done card's last reply.
  Your prompts, Claude's replies in full (code blocks as blocks) and the tools it used in between, by name.
  `src/chat.js` reads only the end of the transcript Claude Code keeps on your PC (the last 4 MB, 120 messages;
  tool output, thinking, subagents and system reminders left out); `ui:chat` (invoke) finds it from the hooks'
  `transcript_path` or the way Claude Code names it (`store.transcriptOf`). Never logged. It keeps up while open (new
  activity, and every 3 s while the session works) and stays where you are when you scroll up. Esc, the x or a click
  beside it closes it; in the pet world Esc closes only the chat and the wheel scrolls it, not the map. A dock is too
  small: it opens the chat in Claude instead.

## 0.8.0

- Your own name for a session, only in Flocklet: Rename in its right-click menu (the menu's name turns into a box;
  Enter or a click outside keeps it, Esc does not, empty goes back to Claude's). Claude keeps its name: its session
  files stay read-only. `cfg.names[key]`, applied before boards and grouping, so every view, toast and search shows
  it; `claudeName` keeps Claude's (the menu shows it, search finds it, "Back to Claude's name" undoes it).
- Prompts you line up for a session (right-click, Line up prompts; or the line on its card). Next: one goes in each
  time its turn ends. Waiting: until you send it. Edit, earlier / later, hold / automatic, delete; Ctrl+Enter adds.
  `src/queue.js` (pure, `cfg.queue`, up to 20 per session, 4000 characters each). On a main-agent `Stop`, Flocklet's
  hook answers `{ decision: "block", reason }` with the next automatic prompt (Claude Code's documented way for a
  hook to keep a turn going; Claude shows it as a Stop hook message), and the card stays working (no done toast).
  Send on a working session puts it first; on one that is not working, it is copied and its chat opens for you to
  paste (Claude Code has no way in from outside), and once you send it there it drops out by itself
  (`UserPromptSubmit`). The text never goes to the debug log. The box is part of the card, so the deck, boards, the
  dock's details and the pet world all have it.
- Typing in a text box (not only a one-line field) holds re-renders, as typing already did.
- Dev copy: a queued prompt's Send never touches your clipboard (logged instead).

## 0.7.2

- Pet world environments: tabs in its toolbar. "All rooms" (first, always every room) and your own, which start
  empty: pick their rooms on the empty card or with "Add room"; a room's x takes it out of that one only. A room is
  the same board in each; its place, size, being minimised and the camera are each environment's own
  (`renderer/rooms.js`: `cfg.world = { names, env, envs: [{ id, name, all, ids, rooms, min, cam }] }`, a world saved
  before moves into All rooms; `view` and `apply` handle every `ui:world` op but open / close, each naming its
  environment). Ctrl+1..9 switches, double-click or the pencil renames, x deletes (asks; rooms stay). Another tab
  shows how many need you there. Up to 12.
- Minimise a room (its button or double-click its name): a name bar with its pets small (click one: its chat; drop a
  pet on it to move it there).
- The normal view's options in the pet world: Sessions and Settings in a card at its side (search, groups, pin,
  mute, pet and colour; every setting; a style picked there is Main's, `paneOf` knows the world window); a room's
  menu (right-click or its ⋯): rename in its bar, minimise, style tiles, light / dark, same style as Main, icon, and
  Windows' board menu; "New room" makes a board, named in its bar and added to the environment you are in; a pet's
  "Pet and colour" opens under its card. Toolbar labels fold away on narrower screens.
- Fix: "Pet and colour" from a session's right-click menu closed at once (the same click reached the listener that
  closes pet menus); it opens after the click now.

## 0.7.1

- Pet world talk: a session that messages another (`SendMessage`, `send_message`) or starts one (`start_session`,
  `hand_off_to_session`) shows it. `src/talk.js` (pure) reads only the target from the hook's tool input (or the new
  session's `local_` id from the reply); the store keeps `{ id, sid, to, kind, at }` for 45 s, never the text, and
  `talksNow` resolves it to a card key (snapshot `talks`). Same room: its pet walks up in front of the other, a
  speech bubble (dots, never the words), the other turns and answers, then it walks back. Another room: to the door
  facing it, and a letter flies over. Reduced motion: no walking, no letter.
- Pet world canvas: rooms go anywhere (within 4 screens of the first, up to 3 screens big); drag the bare floor or
  the map, or the middle button anywhere, to look around; the wheel zooms at the pointer (pinch too); the toolbar
  has zoom out, 100 %, zoom in and Fit (every room in view); keys + - 0 F. The view is saved (`cfg.world.cam`) and comes back next
  time; Tidy rooms also resets it. `src/world.js` moved to `renderer/rooms.js` (UMD, shared with the page:
  `clampCam`, `zoomAt`, `fit`).
- Each room wears its board's style: palette, light or dark, the look's title font and floor pattern
  (`data-palette / data-look / data-mode` on the room; derived tokens worked out again there).
- Dev copy tests: `test:op` `fakeTalk { from, to, kind }`.

## 0.7.0

- Pet world: a fullscreen mode in its own window (`?view=world`, not on top, so a pet's chat opens in front of it),
  from the sidebar's four-corner button; Esc, Back or the tray shortcut return, and Main and the boards that were
  showing come back (`revealWindow` waits while it is open). A room per board plus Main's (`src/world.js`: rects as
  fractions of the map, auto grid; the first room you arrange pins them all; "Tidy rooms" clears them). Pets only,
  names above (`cfg.world.names`). Click a pet: its chat; its arrow or right-click: its card. Drag a pet to another
  room: its session moves to that board (`board move` with `keep: true`, so an emptied board stays a room). Drag a
  room by its name to move it, by its corner to resize it.
- Pets live there (`renderer/life.js`, pure): a desk per pet on each room's back wall; working sits behind it and
  types (its lid glows), thinking paces in front, waiting steps toward you and jumps, done twirls then strolls,
  idle wanders, asleep / out of usage / stopped stay put. Walking waddles and faces its way; depth by y. Subagents
  trail their pet as little ones (up to 3, then +n). Reduced motion: no walking.
- To review: a finished turn stays "done" until you pet its pet (its green hand on the card, dock pet or world pet,
  or "Pet it" in its menu), even after a restart (`src/review.js`: `cfg.review` / `cfg.petted`, kept 60 days). A
  hand strokes its head, it beams, hearts, then it rests (idle). A new turn clears it too.
- Dev copy tests: `fakeState` takes `subagents` and `activity`.

## 0.6.8

- A board tab you are on minimises the main card when clicked (`mainHidden`), like Home; clicked again, the card comes
  back on that tab. Tabs are `on` only while the card is out.
- Fix: a minimised main card still counted as seen (`lookedAt`), so its tab never showed news; Home shows news while
  minimised too.

## 0.6.7

- Board buttons in the sidebar (tabs and window toggles) get a red trash in the corner on hover (`.rdel`). It asks
  first: Flocklet's own box beside the button (`askDeleteBoard`), or Windows' dialog in a window too small for it
  (`op: 'askDelete'` → `askDelete` in main). The right-click "Delete board…" asks too.
- A side sidebar is never longer than the cards beside it: the panel stretches to the sidebar's length
  (`.shell.side-left/right > .panel`, not the dock or the minimised bar).
- Fix: the page reported a list's box height as its content (`scrollHeight`), so a stretched panel kept the window
  from shrinking back; `listContent` measures where the last child ends.
- Dev copy tests: `test:op` `size` sets the panel's height / width.

## 0.6.6

- Magnet on what you see (`insetsOf`, `shown`): stuck panels 6 px apart (windows overlap their clear margins),
  side-joined boards touch, stacked boards 6 px (their 3 px joined margins). Drops within 16 px of lining up line up
  (`alignAlong`); a board within 10 px of being as near as Main wins (`snapBest`, you stack on it).
- `placeStuck`: own side if it fits on the screen, else the first free other side (skips what other boards cover),
  else pulled onto the screen; it keeps its own side for later.
- `cfg.mainHidden`: minimise the main card (header button, the dock's minimise, Home while on it); the window is
  just the sidebar, boards stay and can stick to it. When Main grows back, free boards in its way move aside
  (`pushOut`).
- Pet dock: a click on a pet hops it and opens its chat (`hopToChat`; double-click is gone). Its details card opens from
  the arrow shown on hover (`.dinfo`) or the right-click menu ("Details", also in Windows' own menu via `fx`
  `details:<key>`). A pet with no chat to open shows its details on click.
- Cursors per action: chat (pointer + speech bubble) on cards, dock pets and session rows that open a chat; details
  (pointer + card) on the arrow; paw on what you pick up; text / default inside a card's answer box.
- Dev copy tests: `test:op` `moveMain`; with `FLOCKLET_FAKE` a jump is only logged (fake sessions have no chat).

## 0.6.5

- News on sidebar tabs and window toggles for boards you are not looking at (`news()`): amber = waiting, red =
  stopped, green with a count = finished since you last looked (`lookedAt`, set for what is in front of you: Main's
  card view and visible board windows). The tab or toggle the chime came from pulses (`pings`, 2.7 s); a visible
  board window pulses its own panel (`panelPing`).
- Fix: every window ran `detectTransitions` and chimed; only Main chimes now.
- The pet dock keeps the sidebar (and the side card): `railSide()` is always the rail; tabs switch what the dock
  shows. A side sidebar's window is at least as tall as the measured sidebar.
- Fix: a sidebar above / below wider than a narrow deck made the grid widen every column and push the deck off
  the window. The rail no longer takes width in the grid (`min-width: 0`), the last column takes any extra
  (`minmax(0, 1fr)`), and main makes the window at least as wide as the sidebar's buttons.
- Updates: the installer always shows (`quitAndInstall(false, true)`); silent installs failed soon after boot
  (2026-11-23, 2026-11-25) and Flocklet just looked gone.
- Dev copy tests: `test:op` `fakeState` changes a fake session's state.

## 0.6.4

- A board emptied by a move (`ui:board` move / new, a drop on a board or Main) is removed: `Boards.withContent`
  before and after the move; a visible board window plays a short shrink (`fx` 'vanish') first. Main never goes; an
  empty board made with + stays until something empties it.

## 0.6.3

- Crash fix: notifications were released on 'close' (they leave the screen but stay clickable in the notification
  center), so a later click called into a freed object (0xc000041d, twice on 2026-11-24). Now kept until Flocklet
  closes them (oldest closed past 30), all closed at quit, leftovers cleared at start
  (`ToastNotificationManager.History.Clear`). Local crash dumps (`crashReporter`, no upload), crashed processes and
  main-process errors go to the log.
- Sidebar: never hides (`railMin` gone). Eye button = `cfg.panelsHidden` (hides Main's card, the side card and every
  board window; the window becomes just the sidebar, sized from its measured length; same boards come back).
  Minimise-to-tray moved here and hides every board too. Top / bottom sidebar spans the deck and the side card.
- Side card: left or right only; its top strip is a drag region.
- Boards: icons (`ICONS`), own pet dock (`b.dock`), magnet to other boards (`stuck.to`, `snapBest`, followers move
  along); side by side they join (no margin, square corners, `joins`) and take the target's type; stacked ones keep a
  3 px gap. A board window let go over Main folds into a tab (`fx` 'into-main'). Dragging all of a board out moves the
  board instead of making an empty twin. Names unique; group/project boards no longer get folder names ("Board N",
  name field opens).
- Sessions: right-click menu in the window's style (native menu in small windows), pin on every card.
- Names: `cfg.projectNames` (pencil on project headers), dock project names off by default (`dockGroupNames`),
  session names under pets on (`dockNames`).
- Themed tooltips (native ones only where a themed one would not fit). Dock spacing: a label never widens its group.

## 0.6.2

- `src/hookPolicy.js`: a read-only check of whether Claude Code will run Flocklet's hooks. It reads the managed
  policy (HKLM / HKCU `SOFTWARE\Policies\ClaudeCode` "Settings", `C:\Program Files\ClaudeCode\managed-settings.json`
  and `managed-settings.d\*.json`) and `~/.claude/settings.json`. Hooks count as off when `allowManagedHooksOnly`,
  `disableAllHooks` or `strictPluginOnlyCustomization: ["hooks"]` is set, or when an `allowedHttpHookUrls` list does
  not cover `http://127.0.0.1:<port>/hook` (a localhost pattern counts as covering it). The panel banner and tray
  then say why. Checked at start, on Reconnect and every 10 minutes. Server-managed policy is not visible on disk.

## 0.6.1

- Sessions + Settings are one card beside the deck (tabs), docked on its own side by its dots (`cfg.drawerSide`;
  `shellExtras` / `shellRect` take the card's side; the shell is a 5 x 5 CSS grid with the deck in the middle).
  The separate Settings window from 0.6.0 is removed (`settingsOpen` / `settingsPos` dropped from the config).
- Sidebar in parts: the main card's tabs (Main, boards that live on it, + new board), toggles for boards in their
  own windows (with the all-boards menu), Settings. Tabs and toggles are drop targets (`[data-drop]`): drop a
  session to move it, on + for a new board. Drag a tab out of the window = its own window at that point; a toggle
  onto the tabs = on the main card; a board window let go over Main = on the main card; "Move into Main" button.
- Scroll bars always visible (rounded thumb on a faint track, accent while dragged).
- Fix: `--quit` with no running copy started one; now it only closes a running copy.

## 0.6.0

- Boards (`src/boards.js`): workspaces made by dragging a project, group or session out of a window. Projects and
  groups move as rules (their new sessions follow); single sessions are placed one by one
  (`cfg.sessionBoard`, beats the rules); a child follows its parent. Board windows (`index.html?board=<id>`) with
  their own name, style, width and height; a board can also live inside Main (`cfg.view`).
- Drag between windows: the page keeps the pointer and reports its screen position (`ui:carry`); main moves a
  click-through carry window with the pet and lights up the window under it. Drop on a board or Main = move there,
  on the desktop = new board.
- Magnet: a board released near Main sticks to that side (`stuck: {side, along}`) and follows Main's window,
  hides with it.
- Sidebar: a button per board (show / hide, right-click menu), all-boards menu (hide all, bring back the ones you
  hid, show all). Main's header shows the board on its card with "Back to Main" and pop out.
- Theme per board (`board.theme`, null = same as Main); Main, the sidebar and Settings follow the board you view.
- Settings moved out of the drawer into its own window (`cfg.settingsOpen`, `cfg.settingsPos`); hover previews are
  relayed to the panel it styles. The drawer is Sessions only.
- The sidebar is a drag region (moves Main). Scroll bars restyled (slim, no track, brighter on hover, accent while
  dragged).
- Dev only: `FLOCKLET_FAKE=<json>` feeds fake sessions to every window of the dev copy (tests).

## 0.5.0

- Drag to reorder (`renderer/carry.js`): cards inside their section, projects / groups among each other,
  in the panel and the pet dock. A parent moves with its children (ghost parents too); children move among
  their siblings. The carried card folds into its pet (dangling, swings with speed), a nest marks the drop
  spot, siblings slide (FLIP), landing squish + dust, unfold. Escape returns it. Order is saved per section
  (`cfg.order`, `cfg.folderOrder`, custom groups reorder `cfg.groups`); unplaced sessions come first in the
  automatic order. Settings → All settings → Order → "Back to automatic order".
- Pet emotes for working / thinking / done pets (hop, heart, note, twirl, stretch, sparkle), about one per pet
  every 40 s, at most two at once; off with "Busy pets do little emotes" (`cfg.emotes`). Paw cursors over pets.
- Pet dock redesign: state bar under each pet, group labels above (only with more than one group), open-panel
  and hide buttons at the end.
- Settings: Simple / All settings. Simple has style presets, curated Shuffle (weighted toward good pairs, with
  locks for colours / font / light-dark), Undo (20 steps), the last 5 styles, Mood / Edges / Glass / Size
  sliders; hovering a style previews it on the real panel.
- Zoom: 90 / 100 / 125 / 150 % for the whole app (window maths in `src/panelSize.js`).
- Edges: Soft float is the default (no border, rounder, soft shadow; 16 px bottom margin so the shadow is not
  cut). Glass setting Off / Light / Medium / Strong (90 / 78 / 64 %) with a gradient rim, sheen and bottom glow.
- Usage meters and `src/usage.js` removed. A StopFailure that looks like a usage limit marks the card
  "Out of usage" and its pet sleeps.
- Debug log setting (off by default, on in the dev copy): event names and timings, never prompts, commands,
  file contents or the token. With it on, a failed update install records the installer's exit code.
- Dev copy beside the installed one: own data folder (`Flocklet Dev`), port 4778, watch-only hooks;
  `npm run dev:bg` runs it invisible for tests. Hooks are scoped per port, so quitting one copy never removes
  the other's hooks.

## 0.4.2

- Fix: "Restart now" shortly after Windows started could quit Flocklet without installing (the silent
  installer failed while security drivers were still loading). The first update check now waits until the PC
  has been up 3 minutes; a "Restart now" that did not install is noticed on the next start, and the retry runs
  the installer visibly.

## 0.4.1

- Fix: a plan or question rejected in Claude (no PostToolUse is sent for a rejection) kept its card
  "waiting" until the turn ended. A new main-thread tool call now clears it; subagent tool calls do not.

## 0.4.0

- First-run tour (own window, 7 pages): sessions, answering from the panel (demo card), style, pets, the
  three views (pictures of the real panel / minimised bar / pet dock), notifications. Reopen: tray menu or
  Settings → Tour. After an update it shows only pages newer than the last tour you finished.
- Style presets: Neutral, Campfire, Marshmallow, Terminal, Arcade, Workshop (palette + look pairs).
- New palette Graphite. New installs start on Neutral (Graphite + Studio) with light/dark following Windows;
  the light/dark choices are now Auto (follows Windows), Light, Dark and Palette's own. Saved themes are kept.

## 0.3.2

- Process name: Task Manager shows "Flocklet" (the exe's description was the long package description).

## 0.3.1

- Old usage reading: the panel and minimised bar say how to refresh it (right-click the Claude tray icon).

## 0.3.0

- Usage meters read Claude desktop's local usage file only. Flocklet no longer reads, refreshes or
  sends your Claude Code login, and never contacts Anthropic — the only network traffic is the
  GitHub update check.
- The Claude Code sign-in prompt is gone (nothing needs it). Reset times are no longer shown:
  the local usage file does not carry them.

## 0.2.2

- Minimised bar: usage refresh button; as tall as the sidebar beside it.
- Update ready: dialog above the panel, Windows notification, tray "Restart to update".

## 0.2.1

- Fix: a copy run from source no longer acts like the installed app (update check, start with Windows).
- The update dialog shows release notes (`RELEASE_NOTES.md`).

## 0.2.0 — first public release

- Installer (per-user, no admin), starts with Windows, in-app "Update ready" dialog.
- Panel: sessions grouped by project with parent/child trees, folding, pins, resizable.
- Answer permissions and questions from the panel; jump into any session.
- Live 5-hour and weekly usage with reset times.
- Sidebar (Sessions, Settings) dockable on any side; minimises on its own.
- Minimised stats bar that snaps to show every session.
- Pet dock: a taskbar of pets with speech bubbles, groups and names.
- Pets and colours per session, palettes and looks.
- Windows notifications with the Flocklet name and icon.
