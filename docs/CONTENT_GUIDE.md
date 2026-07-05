# Content Authoring Guide

How to add or change rooms, hotspots, items, dialog, and puzzles. Everything here is
data-only work under `src/game/` — if you find yourself editing `src/engine/`, check
`docs/ARCHITECTURE.md` first; the engine probably already supports what you need.

## Where things live

| File | Contents |
|---|---|
| `src/game/content.ts` | `GameContent` assembly: actors (speech colors, sprite poses, `facesRight`), items (icons, look lines, combines), default fallback quips, start room/pos |
| `src/game/rooms/bedroom.ts` | Room 1 + intro cutscene + finale cutscene + Panda hint hub |
| `src/game/rooms/kitchen.ts` | Room 2 + Savta phone call |
| `src/game/rooms/balcony.ts` | Room 3 (machine sealed) + redirect to `balcony_open` when `drum_open` |
| `src/game/rooms/balconyOpen.ts` | Room 3b (drum open, the Lemetz, the trade) |
| `src/game/rooms/helpers.ts` | `rect(x, y, w, h)` → polygon |
| `src/game/assets.ts` | texture/audio key → file path manifest (BootScene loads all of it) |
| `design/GAME_DESIGN.md` | Story bible: premise, cast, canonical puzzle chain, tone reference lines |

## Adding a hotspot

```ts
{
  id: 'unique_in_room',
  nameHe: 'שם שמופיע ליד הסמן',
  polygon: rect(x, y, w, h),        // 1280x720 coords; read them off the bg image
  walkTo: [px, py],                  // where the player stands (inside the walk area!)
  faceDir: 'left',                   // optional facing on arrival
  defaultVerb: 'look',               // optional; only sets which coin button is highlighted
  look: [ ...steps ], use: [ ...steps ], talk: [ ...steps ],
  useItem: { some_item_id: [ ...steps ] },
}
```

Rules:
- **Progress can live under any verb** — a tap always opens the coin with all three verbs
  visible, so a puzzle step gated on `look` (kitchen footprints → `saw_footprints`) is
  reachable regardless. Still set `defaultVerb: 'look'` there so the coin highlights the
  right button as a hint for the kid.
- Hotspots are hit-tested in array order — put smaller overlapping hotspots first.
- Never let a hotspot polygon overlap an exit polygon (hotspots win and eat the exit).
- Make one-time pickups idempotent with an `ifFlag` guard + a joke for repeat clicks
  (see `toybox` in `bedroom.ts` for the pattern).

## Adding an item

Add to `content.ts` `items` (id, `nameHe`, `icon` texture key, `look` script, optional
`combine: { otherItemId: [...steps] }` — combines are checked in both directions, define
each pair once). Add the icon to `assets.ts` + generate it (see `docs/ART_PIPELINE.md`,
kind `icon`). Give it in a script with `{ give: 'item_id' }`.

Combine scripts conventionally `remove` the consumed inputs, `give` the result, and let
Yonatan + Panda comment — see `flashlight.combine.batteries` or
`red_sock.combine.colored_sock` (both inputs consumed). Tool-like items survive their
combine: `red_crayon.combine.white_sock` removes only the sock; the crayon stays.

## Adding a room

1. Design it in `design/GAME_DESIGN.md` terms first (what puzzle beat lives here?).
2. Add a background entry to `tools/art_manifest.json` (kind `background`, seed, prompt
   ending with "wide flat empty floor area across the bottom for characters to walk, no
   people, no characters, no text") and generate it.
3. Add the texture to `src/game/assets.ts`.
4. Create `src/game/rooms/<room>.ts` exporting a `RoomDef`; register it in `content.ts`
   `rooms`.
5. Calibrate geometry (below).
6. Wire exits both ways (see Exits) and put NPC placements + a Panda hint tier in.

### Geometry calibration workflow

The generated background never matches your guessed polygons. Calibrate against the real
image:

1. Look at the 1280x720 PNG (`public/assets/img/bg_<room>.png`) and estimate: floor
   polygon (walkArea), hotspot boxes, exit strips, NPC spots.
2. Run the game with `?debug=1` — walk area (green), hotspots (yellow), exits (red) are
   drawn, and every click logs its game coordinates to the browser console.
3. Iterate until: the player never walks over furniture, every visible prop of interest
   has a hotspot, exits sit on doors/screen edges.

`depthScale`: `yTop` = farthest walkable row (scale ~0.62–0.74), `yBottom` = 700
(scale 1.0). Eyeball the actor size against door/furniture heights.

### Exits

```ts
{
  id: 'to_kitchen', nameHe: 'למטבח',
  polygon: rect(1235, 400, 45, 290),   // door or screen-edge strip
  walkTo: [1215, 650],                  // must be INSIDE the walk area
  goto: ['kitchen', 175, 645],          // spawn point must be inside the TARGET's walk area
  enabledIfFlag: 'some_flag',           // optional gate
  lockedScript: [ ...steps ],           // plays instead of leaving when gated
}
```

Hover shows "⬅ <nameHe>". Double-click = instant transition (skips the walk).
Spawn points: keep a comfortable margin inside the target walk polygon (a borderline
point once made spawning flaky — that's why the kitchen spawn is (175, 645)).

### Room-state variants

For a room that visibly changes state (balcony's sealed vs open drum): make TWO room
defs sharing geometry, switch with `{ goto }`, and add an `onEnter` redirect on the state
flag in the base room so re-entry lands in the right variant:

```ts
onEnter: [{ ifFlag: 'drum_open', then: [{ goto: ['balcony_open', 1100, 620] }], else: [ ...normal onEnter ] }]
```

## Cutscenes, onEnter, and once-only logic

`onEnter` runs on EVERY entry — gate one-time cutscenes with a flag:

```ts
onEnter: [{ ifFlag: 'intro_done', then: [], else: [ ...cutscene, { setFlag: ['intro_done', true] } ] }]
```

The bedroom's `onEnter` chains the intro AND the finale (`[...introScript, ...finaleScript]`),
each self-gated. `{ goto }` must always be a script's final step.

## Dialog & the Panda hint system

Talk menus are `{ choice: [...] }` steps. Conventions:
- `endsDialog: false` on informational choices → menu re-opens after the lines.
- `onceFlag` on one-time jokes (auto-hides after picking).
- `visibleIfFlag` for choices that unlock (e.g. the trade offer after `lemetz_want`).
- Last choice is always a polite exit line.

**Panda is the hint system.** Every room places Panda with a talk menu containing a
hint-request choice (first choice in most rooms). The hint script is a nested `ifItem`/`ifFlag` ladder ordered
LATEST-PUZZLE-STEP-FIRST, so the player always gets a hint for exactly where they are
(read `pandaTalk` in `bedroom.ts` — it's the canonical example). When you add a puzzle
step, add a hint branch for it in that room's Panda menu. Tone: tier 1 nudge with a joke,
tier 2 near-spoiler with theatrical exasperation ("גם דוב היה מבין את זה. ואני, תזכורת, דוב").

## Flag registry

Engine-written namespaces: `shown:<actorId>`, `hidden:<roomId>:<hotspotId>`.

Story flags in play (keep names snake_case, past-tense fact style):

| Flag | Set where | Gates |
|---|---|---|
| `intro_done` | bedroom intro | kitchen exit |
| `took_flashlight`, `took_batteries`, `took_crayon`, `took_white_sock` | pickups | repeat-click jokes |
| `got_sock` | flashlight under bed | crayon/footprints hints |
| `balcony_visited` | balcony `onEnter` | once-only entry lines |
| `saw_drawing`, `saw_sign`, `looked_under_bed` | looks (`saw_sign` also machine USE) | currently unread — reserved for future hints |
| `saw_footprints` | kitchen footprints LOOK | balcony door |
| `talked_savta` | phone call | hint tiers |
| `tried_wrong_pair` | machine rejection | crayon hint tier |
| `drum_open` | machine sneeze | balcony→balcony_open redirect |
| `met_lemetz` | balcony_open `onEnter` | its own once-only cutscene |
| `lemetz_want` | "מה תרצה" choice | trade choice visibility + Panda hint tier |
| `lemetz_confessed` | accuse choice | currently unread |
| `traded` | the trade | bedroom finale |
| `finale_done` | finale cutscene | win idempotence |
| `asked_*`, `accused_lemetz` | choice onceFlags | menu hygiene |

## Writing Hebrew dialog

- Modern, simple, funny for a family playing together; no nikud. Lines land for a
  5-year-old AND the reading parent (double-layer jokes are the LucasArts way).
- Keep lines ≤ 2 rendered rows: break manually with `\n` at ~34 chars.
- Pure Hebrew renders perfectly; avoid mixing Latin/digits into a line (if unavoidable,
  see the RTL section in `docs/ARCHITECTURE.md`).
- Every actor speaks in their `speechColor` (Yonatan white, Panda gold `#ffd76e`, Lemetz
  lilac `#d8b4fe`, Savta pink, the machine — staccato robotic diction, gray-blue).
- Character voice cheat-sheet + 10 signature lines: `design/GAME_DESIGN.md`.

## Definition of done for content changes

1. `npm run typecheck` passes.
2. Full playthrough still completes — run the E2E driver (`docs/TESTING.md`) or play it.
3. New puzzle steps have: visible clue, Panda hint branch, fair-failure response if the
   player tries the almost-right thing, and repeat-click idempotence.
4. New geometry checked with `?debug=1`.
