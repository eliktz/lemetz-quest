# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Lemetz Quest (למץ קווסט: ליל השוקו הגדול)** — a Hebrew-language, LucasArts-style
point-and-click adventure (Curse of Monkey Island look, verb-coin interface) starring
Yonatan and his panda. Phaser 3 + TypeScript + Vite. Personal family project; the base
game (4 room defs, one complete puzzle chain, ~10–15 min) is finished and E2E-verified.

## Commands

- `npm run dev` — dev server at http://localhost:5199 (strict port)
- `npm run typecheck` — strict TS; **the main quality gate** (no unit-test suite)
- `npm run build` — tsc + vite production build
- `npm run portal` — authoring portal at http://localhost:5299 (flow map + level editor; see `docs/PORTAL.md`)
- `python3 tools/generate_art.py [--only ids] [--backend auto|zimage|pollinations]` — regenerate AI art
- `python3 tools/stylize_photo.py <photo> --kind character|location` — photo → game-style art (needs `HF_TOKEN` or `POLLINATIONS_KEY`; see `docs/ART_PIPELINE.md`)
- Playtest gate: scripted full playthrough via `window.__t` (see `docs/TESTING.md`)
- Deploy: pushes to `main` are meant to auto-deploy to https://eliktz.github.io/lemetz-quest/; if the CI workflow isn't active, `bash tools/deploy_pages.sh` publishes `dist/` to `gh-pages`

## Documentation map — read the right doc before working

| Doc | Read when |
|---|---|
| `docs/ARCHITECTURE.md` | Touching `src/engine/` — scene lifecycle, input pipeline, ScriptStep DSL reference, depth layers, RTL text rules, state model |
| `docs/CONTENT_GUIDE.md` | Adding/changing rooms, hotspots, items, dialog, puzzles, hints — includes the flag registry and the geometry-calibration workflow |
| `docs/ART_PIPELINE.md` | Generating/regenerating any image asset — backends, quotas, manifest schema, chroma keying, crop boxes |
| `docs/TESTING.md` | Verifying changes — `window.__t` API, driver patterns, the canonical 17-step playthrough checklist |
| `docs/PORTAL.md` | The authoring portal (`npm run portal`) — flow map, geometry editor, new-room wizard, and how its safe TS write-back works |
| `design/GAME_DESIGN.md` | Story bible — premise, cast, rooms, canonical puzzle chain, Hebrew tone reference |

Scoped rules also live in `src/engine/CLAUDE.md`, `src/game/CLAUDE.md`, `tools/CLAUDE.md`.

## Architecture in one paragraph

`src/engine/` is a generic, content-free adventure engine: one `RoomScene` renders every
room (restarted per room), interprets a declarative `ScriptStep[]` DSL (`say/walk/give/
ifFlag/choice/goto/win/...`), and owns walking, verb coin, inventory, speech, and dialog
UI. `src/game/` is pure data: `content.ts` + `rooms/*.ts` define actors, items, rooms,
and every line of Hebrew dialog as script steps. Global state is a flat flag map +
inventory list autosaved to localStorage. Rooms are authored in a fixed 1280x720
coordinate space against AI-generated backgrounds.

## Five rules that prevent the known footguns

1. **Hebrew/RTL**: never Phaser `rtl: true`, never `wordWrap` on Hebrew, never
   char-by-char reveal. All display text goes through `he()` (RLM-wrapping) in
   `src/engine/text.ts`; lines are pre-broken with `\n`. Fonts load before any Text is
   created. (Full rationale: `docs/ARCHITECTURE.md`.)
2. **`{ goto }` is always the LAST step of a script** — the scene restarts and any later
   steps run against a dead scene.
3. **Regenerated background ⇒ recalibrate that room's polygons** with `?debug=1`
   (walk area, hotspots, exits are drawn; clicks log coordinates). Hotspot polygons must
   never overlap exit polygons (hotspots win the hit-test and eat the exit).
4. **A tap opens the verb coin; all three verbs are always shown** (single-tap model, since
   the iPad/one-click work). Progress can't hide behind a verb anymore. `defaultVerb` only
   picks which coin button gets the shiny highlight — a learning nudge, not a gate. Actions
   run on `pointerup`; see the input pipeline in `docs/ARCHITECTURE.md`.
5. **Engine/content boundary**: `src/engine/` must not import from `src/game/`. New
   puzzles are data in `src/game/`, not engine changes.

## Environment & repo state

- Toolchain: Node ≥ 18 (developed on v24), npm 11. Art pipeline needs Python 3.11+ with
  `pillow` and `gradio_client`. `package.json`'s `allowScripts` pins
  `esbuild@<version>` — after any esbuild version bump, update that pin or vite breaks
  with a blocked postinstall (`npm approve-scripts esbuild` + `npm rebuild esbuild`).
- Git: `origin` points at https://github.com/eliktz/lemetz-quest.git but the repo has
  **no commits yet** (user hasn't asked for one) — don't assume a baseline for diffs,
  branches, or stash; offer to make the initial commit.
- Distribution: `npm run build` then `npm run preview` (or copy `dist/` to any static
  host — asset URLs are relative via `base: './'`). `dist/` may be stale relative to
  `src/`; rebuild before sharing.
- Content-id renames are save-breaking for players mid-game (localStorage
  `lemetz-quest-save-v1`, no migration) — see the state section of ARCHITECTURE.md.

## User's standing choices (do not re-litigate)

Hebrew text, MI3 verb coin, painted-cartoon art direction, family/kid-friendly tone with
Panda as an escalating in-game hint system. Music attribution (Kevin MacLeod, CC-BY) must
remain in README credits.
