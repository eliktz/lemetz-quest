# Testing & E2E Playtesting

There is no unit-test suite; the quality gates are `npm run typecheck` and a scripted
full playthrough in a real browser. The full puzzle chain has been verified end-to-end
this way (17 checkpoints, intro → Win scene).

## The in-game test API — `window.__t`

Installed unconditionally by `src/game/testapi.ts` (from `main.ts`). Drives REAL DOM
mouse events on the canvas in 1280x720 game coordinates:

| Call | Does |
|---|---|
| `__t.click(gx, gy, button=0)` | move + mousedown + mouseup (button 2 = right click) |
| `__t.hold(gx, gy, ms=450)` | press, wait, release → legacy hold-drag coin open |
| `__t.touchTap(gx, gy)` | dispatch real `TouchEvent`s (needs a touch-capable tab, e.g. device emulation) — for verifying the iPad path |
| `__t.move(gx, gy)` | hover (updates hotspot label/cursor) |
| `__t.state()` | `{ scenes, room, flags, inventory, player: [x,y], scriptRunning, speaking, invOpen, invSelected, coinOpen, coinAt: [x,y]\|null, choicesOpen }` |
| `__t.texts()` | all visible Text objects `{ scene, depth, text, x, y }` — **recurses into Containers** (dialog-choice rows live in one) and strips RLM marks |
| `__t.reset()` | clear save + reload |

**Single-tap interaction (current model):** a click on a hotspot/actor no longer runs a
verb directly — it **opens the verb coin**. To drive an interaction: click the target,
wait for `state().coinOpen`, then click the verb button at `coinAt` + offset. The coin is
a 4-verb diamond: look `[0,-104]`, use `[-116,0]`, talk `[116,0]`, walk `[0,104]` (walk
just moves the player to the tapped point). The `act(x, y, verb)` helper in
`tools/e2e_driver.js` does exactly this. Exits and item-on-target stay single-click.

`window.__game` is the Phaser.Game instance for ad-hoc inspection.

## Hard-won gotchas (violate these and the driver silently no-ops)

1. **Phaser listens for MouseEvents, not PointerEvents.** Synthetic `PointerEvent`
   dispatch reaches the canvas but Phaser ignores it. `__t` already does the right thing.
2. **Input is processed on Phaser's next animation frame** — never assert state
   synchronously after a click; poll.
3. **Dialog-choice rows are Container children** — locate them via `__t.texts()`
   (depth ≥ 1400) and click at `(row.x - 60, row.y)`; or compute row positions:
   with n choices, panel top = `720 - (n*56 + 28)`, row i center y = `top + 28 + i*56`,
   rows are right-aligned at x=1240 (row height grew to 56 for touch).
4. **Inventory slot math** (see ARCHITECTURE.md): slot i center =
   `(1140 - (n*84+24) + 24 + i*84 + 30, 656)`; chest button at `(1210, 656)`.
   After a pickup the bar AUTO-OPENS and closes 2.6s later — never blind-toggle; check
   `state().invOpen` first.
5. **Walks take real time** (260 px/s) and scripts start only after arrival — a "settled"
   wait must treat {script running OR speaking OR player position changing} as busy.
6. Speech can be skipped by clicking anywhere while `scriptRunning` — a driver can
   fast-forward cutscenes with clicks at a neutral point like (640, 120), but only click
   when `scriptRunning` is true or you'll issue a stray walk.

## Ready-made driver

`tools/e2e_driver.js` is the complete, working playthrough driver — paste it into the
browser console (or eval via automation) on a fresh title screen and poll
`window.__e2elog`. Update its coordinates when room geometry changes.

## Canonical driver pattern

```js
const t = window.__t;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const settled = async (timeout = 40000) => {         // wait for idle, skipping dialog
  const start = Date.now(); let last = null, since = Date.now();
  while (Date.now() - start < timeout) {
    const s = t.state();
    if (s.scriptRunning || s.speaking) { t.click(640, 120); since = Date.now(); await sleep(300); continue; }
    const pos = s.player?.join(',') ?? '';
    if (pos !== last) { last = pos; since = Date.now(); }
    if (Date.now() - since > 700) return true;
    await sleep(150);
  }
  return false;
};
```

Select-then-use an item: ensure `invOpen` → click the item's slot → verify
`state().invSelected` → click the world target → `settled()`.

Pick a dialog choice: poll `state().choicesOpen` (give the WALK to the NPC time first —
this raced once), then find the row via `texts()` and click it.

## The canonical playthrough (assertion checklist)

Clicking through this sequence from "הרפתקה חדשה" must reach the Win scene. Coordinates
are current geometry — re-derive from room defs if geometry changed.

| # | Action | Assert |
|---|---|---|
| 1 | Title → click (640,560) | scenes includes `Room`; after settle: `intro_done` |
| 2 | Toybox (650,450) → coin → use | inventory + `flashlight` |
| 3 | TV (1100,400) → coin → use | + `batteries` |
| 4 | Combine flashlight+batteries | + `flashlight_working` (both inputs gone) |
| 5 | Use flashlight_working on under-bed (180,520) | + `red_sock`, + `fur_tuft` |
| 6 | Drawing in window (560,300) → coin → use | + `red_crayon` |
| 7 | Exit right edge (1255,550) — single click | `room === 'kitchen'` |
| 8 | Footprints (700,640) → coin → **look** | `saw_footprints` |
| 9 | Phone (770,250) → coin → use | `talked_savta` |
| 10 | Balcony door (1130,400) — single click | `room === 'balcony'` |
| 11 | Basket (490,450) → coin → use | + `white_sock` |
| 12 | Combine crayon+white_sock | + `colored_sock` |
| 13 | Combine red_sock+colored_sock | + `sock_pair` |
| 14 | Use sock_pair on machine (250,500) | sneeze cutscene → `room === 'balcony_open'` |
| 15 | Lemetz (470,590) → coin → talk → choice "מה תרצה בתמורה" | `lemetz_want` |
| 16 | Choice "להציע לו את הזוג" | `traded`; auto-goto bedroom; finale plays |
| 17 | (finale auto-runs) | scenes includes `Win`; inventory has `choco_jar` |

Also verify once per session: verb coin (tap a hotspot → 3 buttons → eye returns a look
line), tap-outside-cancels-without-walking, the ✨ reveal button labels every hotspot,
save/continue (reload mid-game → "המשך" resumes the same room), and the `drum_open`
redirect (kitchen → balcony door lands in `balcony_open` after step 14). For the iPad
path, emulate a touch device and repeat a few steps with `__t.touchTap`.

## Browser automation environment

Best available harness in this environment: the superpowers-chrome plugin
(`use_browser` MCP tool) — `navigate` to http://localhost:5199, then `eval` snippets
against `window.__t`. Its `eval` does NOT await promises (fire async work, poll a
`window.__x` result variable in later evals) and top-level `const` collides across evals
(wrap everything in an IIFE). The claude-in-chrome extension tools are richer (GIF
recording) but require the extension to be connected.
