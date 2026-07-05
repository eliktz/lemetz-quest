# Engine Architecture Reference

Technical reference for the adventure engine (`src/engine/`). For authoring game content
see `docs/CONTENT_GUIDE.md`; for the big picture start at the root `CLAUDE.md`.

## Layering rule

`src/engine/` is a generic point-and-click engine and must never import from `src/game/`.
All game specifics flow in through one object: `GameContent` (defined in
`engine/types.ts`, assembled in `game/content.ts`, passed to `RoomScene` via scene-start
data by `TitleScene`).

## Scene graph

Four Phaser scenes, registered in `src/main.ts`:

| Scene key | File | Role |
|---|---|---|
| `Boot` | `src/game/BootScene.ts` | Loads all images/audio from `game/assets.ts`, creates placeholder textures for anything missing, loads fonts via FontFace API, then starts `Title` |
| `Title` | `src/game/TitleScene.ts` | Title art + "הרפתקה חדשה" / "המשך מאיפה שהפסקנו" (shown only if `hasSave()`); starts `Room` with `{ content, roomId, x, y }` |
| `Room` | `src/engine/RoomScene.ts` | THE game scene — one instance serves every room; room changes are `scene.restart({ roomId, x, y })` |
| `Win` | `src/game/WinScene.ts` | Victory card + credits lines + replay button (resets state → `Title`) |

The game canvas is a fixed **1280x720 design space** (`Phaser.Scale.FIT`,
`autoCenter: CENTER_BOTH`). Every coordinate in room data, input handling, and this
documentation is in that space. Backgrounds are drawn with `setDisplaySize(1280, 720)`.

## RoomScene lifecycle

`init(data)` — keeps `this.content` across restarts (only overwritten when `data.content`
is provided, i.e. on first start from Title); resolves the room def; writes
`gameState.room` / `gameState.pos` and saves.

`create()` — order matters:
1. `audio.bind(this)`, `VerbCoin.prepareTextures`, camera fade-in (350ms)
2. background image, `createActors()` (player + placements)
3. `Speech`, `VerbCoin`, `ChoicePanel`, `InventoryBar` (+ `onCombine`, `blocked` hooks), `ScriptRunner`
4. hover label, mute button, input bindings
5. room music (`audio.playMusic`), then `onEnter` script (async, not awaited)
6. `drawDebug()` when the URL has `?debug=1`

## Input pipeline (RoomScene)

All pointer handling is **manual hit-testing** in scene-level handlers — hotspots/exits are
NOT Phaser interactive objects (only UI elements are: inventory slots, choice rows, the
chest, and the corner mute/reveal buttons, which all call `event.stopPropagation()` so the
scene handler doesn't also fire).

**Single-tap model (the important part):** actions run on **`pointerup`**, not down —
this is what makes touch work (a tap that starts as a scroll/drag can be discarded) and
what lets "tap outside to cancel" swallow its own tap. `onPointerDown` only records the
press (`downInfo`) and arms the legacy hold timer; `onPointerUp` decides what happens.

`pointerup` decision ladder (`onPointerUp`), after discarding drags (moved > `TAP_SLOP_PX`
= 16px between down and up):
1. verb coin open → `coin.onUp` (release-on-button selects; used by the hold gesture too)
2. script running → ignore (the `pointerdown` already did `speech.skip()`)
3. carried inventory item → `useSelectedItem(target)`
4. nothing under the tap → walk (`clampToPolygon` into the walk area)
5. target is exit → `clickExit` (double-click within 350ms = instant transition)
6. target is hotspot/actor → **open the verb coin** (`openCoinOn`, sticky two-step mode)

`onPointerDown` ladder: script running → `speech.skip()` (+ `choicePanel.pulse()` if a
menu is open, so an interrupted dialog doesn't read as frozen); coin open → `coin.onDown`
(a tap outside the buttons cancels and is fully consumed — never leaks a walk); right
button → `onRightClick` (deselect carried item, else quick `look`); on a hotspot/actor,
arm `holdTimer` (`HOLD_MS = 300`) for the legacy hold-drag gesture.

The coin always shows all three verbs, so **progress no longer hides behind a verb** —
`defaultVerb` now only chooses which button gets the shiny highlight (a learning aid),
not which verb a quick click silently runs. Default verb: actors → `talk`; hotspots →
`defaultVerb` override, else `use` if defined, else `talk` if defined, else `look`.

Hit-test priority (`hitTest`): **actors → hotspots → exits**, first match wins; hotspots
iterate in array order (put small overlapping hotspots BEFORE big ones, e.g.
`jar_in_nest` before `nest` in `balconyOpen.ts`). Beware: a hotspot polygon that overlaps
an exit polygon silently eats the exit's clicks (this bit us once with the bedroom TV).

Interruption model: `interactionSeq` counter. `approachTarget` snapshots it before the
walk and aborts (returns false) if any newer interaction bumped it. Free walks and
`ScriptHost.walk` for the player also bump it.

## The verb coin (`engine/verbcoin.ts`)

A 4-verb **diamond** around the click point: 👁 look at (0,-104), ✋ use at (-116,0), 💬 talk
at (+116,0), 🚶 walk at (0,+104). Gold circles are a generated texture (`coin-btn`, radius
**48** — sized for kid fingers per Apple's touch-target guidance), emoji icons, Hebrew
labels **always visible** below each button (touch has no hover). The **walk** verb just
moves the player to the tapped point (no interaction) — added so a large hotspot can't trap
you from walking there. The target's name shows above the coin (the hover-label substitute),
and `defaultVerb` gets a pulsing tint highlight (walk is never a default). Coin center
clamped to x∈[176,1104], y∈[200,520] so no button/label lands off-screen or under the iPad
home indicator.

Two modes in one gesture:
- **Sticky** (default, the single-tap path): a tap opens the coin; tap a verb to run it,
  tap anywhere else to cancel. Cancels are consumed by `onDown` so they never leak a walk.
  Forgotten coins auto-close after `AUTO_CLOSE_MS` (6s) so a kid's stray tap self-recovers.
- **Held** (legacy authentic): opened by the hold timer while the button is still down;
  drag to a verb and release. Releasing off-button once flips to sticky instead of cancelling.

`open(x, y, held, titleHe?, defaultVerb?)` returns `Promise<Verb | null>`; RoomScene routes
the verb through `performVerb` (walk to target → face → run script or fallback line).
`center` exposes the live coin position for the E2E driver (`state().coinAt`).

## iPad / touch support

`main.ts` switches to `Phaser.CANVAS` on iOS (Safari 17+ drops WebGL contexts when the tab
backgrounds), sets `input.activePointers: 3` (a resting second finger must not eat taps),
and installs: gesture/double-tap `preventDefault` for pinch-zoom on the letterbox bars, an
AudioContext-resume shim (visibility/focus/pointerup — works around the iOS 17.5 audio-
interrupted bug), and `scale.refresh()` on `visualViewport` resize + orientation change.
`index.html` supplies the viewport/`touch-action`/`overscroll-behavior`/callout CSS, the
Add-to-Home-Screen meta tags, and a portrait "rotate your iPad" overlay. Because the whole
game is one-tap, the desktop and iPad input paths are identical — the reveal-hotspots ✨
button replaces mouse hover for discovery.

## Script system (`engine/script.ts` + `types.ts`)

Content is data: every interaction/cutscene is a `ScriptStep[]`. `ScriptRunner.run` sets
`running = true` (blocks free interaction; inventory checks `blocked()`), executes steps
sequentially, each step awaited.

Step reference (see `ScriptStep` in `types.ts`):

| Step | Effect |
|---|---|
| `{ say: [actorId, text] }` | Speech line above the actor (or `voices` anchor / screen center for off-screen speakers). Awaits duration or click-skip |
| `{ walk: [actorId, x, y] }` | Awaited walk (no clamping — give valid coords) |
| `{ face: [actorId, dir] }` / `{ moveActor }` / `{ hideActor }` / `{ showActor }` | Actor control; show/hide persists via `shown:<actorId>` flag |
| `{ give: itemId }` / `{ remove: itemId }` | Inventory ± (give plays `sfx_pickup`, flashes the bar) |
| `{ setFlag: [name, bool] }` | Set + autosave |
| `{ ifFlag: name, then, else? }` / `{ ifItem: id, then, else? }` | Branching (nestable — this is how hint tiers work) |
| `{ playSfx: key }` / `{ playMusic: key }` | Audio |
| `{ wait: ms }` | Delay |
| `{ shake: [ms, intensity] }` | Camera shake (machine sneeze: intensity 0.004–0.018) |
| `{ hideHotspot: id }` / `{ showHotspot: id }` | Persists via `hidden:<roomId>:<hotspotId>` flag |
| `{ goto: [roomId, x, y] }` | Room transition. **MUST be the last step** — the scene restarts and later steps run against a dead scene |
| `{ choice: DialogChoice[] }` | Dialog menu loop (below) |
| `{ win: true }` | Start the `Win` scene |

Dialog choices: `runChoiceLoop` re-shows the menu after a picked choice unless
`endsDialog !== false`. Choice visibility: `onceFlag` (hidden after use — set
automatically on pick), `visibleIfFlag`/`visibleIfValue`. An empty visible list ends the
dialog.

Fallback lines: interactions without a script get a random Hebrew quip from
`content.defaults[look|use|talk|useItem|combine]`.

## Actors (`engine/actor.ts`)

Sprite with feet-anchored origin (0.5, 1). Textures per pose: `standFront`, `standSide`,
`walkA`/`walkB` (optional; walk cycle alternates them every 160ms; NPCs without walk
frames reuse `standSide`). `facesRight` declares which way the ART faces (generated side
sprites face LEFT, so Yonatan has `facesRight: false`); `face()`/`faceToward()` flip
accordingly. Walking speed 260 px/s (constant, not depth-scaled — acceptable at this room
size). Talking = a subtle scaleY pulse, driven by `Speech`.

Depth scaling: per-room `depthScale { yTop, scaleTop, yBottom, scaleBottom }` —
linear interpolation on the actor's feet Y, applied every frame of movement; display
height = `ActorDef.height * scale` regardless of texture pixel size (so differently-sized
crops line up). Render depth = `10 + y/10` (y-sort).

## Speech & Hebrew text (`engine/speech.ts`, `engine/text.ts`)

One line on screen at a time (new `say` skips the previous). Duration
`1100 + 55 * line.length` ms; any click while a script runs skips. Speech text: bold
30px Fredoka, per-actor `speechColor`, 7px dark stroke + shadow, centered above
`actor.headY`, clamped on-screen. Off-screen speakers (Savta on the phone, the washing
machine) use `RoomDef.voices[actorId]` anchors.

**RTL rules — do not regress** (researched; the alternatives are buggy):
- No Phaser `rtl: true` (forces originX=1, hidden DOM canvases, wrap bugs). No Phaser
  `wordWrap` for Hebrew. No character-by-character reveal (breaks bidi).
- `he(text)` wraps every line in RLM (U+200F) marks so neutral punctuation (!?.")
  renders on the correct side under any base direction. ALL display text goes through
  `he()` (the helpers in `text.ts` do it automatically).
- Line breaking is manual: explicit `\n` in dialog strings, plus `wrapHe` (word-based,
  34 chars for speech) as a safety net.
- Fonts must be loaded (FontFace API in BootScene, including a Hebrew warm-up string)
  BEFORE any Text object is created, or Phaser caches fallback-font metrics.

## State & persistence (`engine/state.ts`)

`gameState` singleton: flat `flags: Record<string, boolean>`, `inventory: string[]`,
`room`, `pos`. Mutations through the methods (`setFlag`/`addItem`/`removeItem`) autosave
to localStorage key `lemetz-quest-save-v1`; `room`/`pos` are plain fields persisted
explicitly on room entry (`RoomScene.init`) — mid-room position is not continuously
saved (by design; a resume drops you at the room's entry point at worst).
`hasSave()` probes without touching the live instance. "New game" (`TitleScene.startNew`)
resets. Special flag namespaces written by the engine: `shown:<actorId>`,
`hidden:<roomId>:<hotspotId>`.

`load()` applies the stored JSON with no schema migration — **renaming or removing an
item/flag id is save-breaking** for players mid-game. When content ids change, either
keep the old id as an alias, bump `SAVE_KEY`, or accept that existing saves need "New
Game".

## Inventory (`engine/inventory.ts`)

Chest toggle button at (1210, 656); `I` key also toggles. Panel is right-aligned:
`width = n*84 + 24`, `x0 = 1140 - width`, slot icon centers at
`(x0 + 24 + i*84 + 30, 656)` — the E2E driver relies on this math. Click item → attach
to cursor (icon follows pointer at depth 1500); click a hotspot/actor → `useItem` script;
click another item → `combine` (checked on both items' `ItemDef.combine`, either
direction). Right-click cancels the selection. After `give`, the bar flashes open and
auto-closes after 2.6s if nothing is selected. All interaction is ignored while a script
runs (`blocked` hook).

## Audio (`engine/audio.ts`)

Thin wrapper over Phaser sound: looping music at volume 0.35 (`playMusic` no-ops if the
same key is already playing — so room transitions don't restart the track), `sfx()`
guarded by cache existence. Mute persisted in localStorage (`lemetz-quest-muted`);
🔊 button top-left. Browser autoplay: audio actually starts after the first user gesture
(the title-screen click), which Phaser handles automatically.

## Depth layer table

| Depth | What |
|---|---|
| 0 | Room background |
| 10 + y/10 | Actors (y-sorted) |
| 1100 | Inventory bar + chest button |
| 1200 | Speech text |
| 1300 | Verb coin |
| 1400 | Dialog choice panel |
| 1500 | Hover label, carried-item icon, mute button |
| 2000 | `?debug=1` overlay |

## Debug mode

Append `?debug=1`: draws the walk area (green), hotspots (yellow), exits (red), shows the
room id, and logs click coordinates to the console — the tool for geometry calibration
(workflow in `docs/CONTENT_GUIDE.md`).

## Known limitations (accepted for this scope)

- Straight-line walking, no pathfinding — keep walk polygons convex-ish; obstacle rooms
  would need a waypoint or a navmesh (deliberately not added; see research verdict in
  design history).
- Walk speed is not depth-scaled.
- One speech line at a time; no voice acting.
- `goto` mid-script abandons the rest of the script (by design — keep it last).
- Room-state variants are separate room defs (e.g. `balcony` / `balcony_open` with an
  `onEnter` redirect on `drum_open`), not dynamic background swaps.
