# Content layer rules (src/game/)

Full authoring guide: `docs/CONTENT_GUIDE.md` (patterns, flag registry, geometry
workflow). Story bible: `design/GAME_DESIGN.md`. Quick rules:

- Content is DATA: rooms/dialog/puzzles are `ScriptStep[]` structures. If you need a new
  step type, that's an engine change (see `src/engine/CLAUDE.md`), not an inline hack.
- `{ goto }` only as a script's last step.
- All text is Hebrew, no nikud, family-funny; pre-break lines with `\n` at ~34 chars;
  keep speech ≤ 2 rows. Character voices and signature lines: `design/GAME_DESIGN.md`.
- Flags: snake_case facts (`took_flashlight`, `saw_footprints`). Gate every one-time
  cutscene/pickup with a flag and give repeat clicks a joke. Register new flags in the
  table in `docs/CONTENT_GUIDE.md`.
- Hotspots: watch hit-test order (smaller overlapping hotspots first), never overlap an
  exit polygon, set `defaultVerb: 'look'` to highlight the eye when looking is the move, and give
  every hotspot at least a funny `look`.
- Every new puzzle step needs: a visible clue, a Panda hint branch in that room's talk
  menu (latest-step-first `ifItem`/`ifFlag` ladder), a fair-failure line for the
  almost-right attempt, and E2E coverage (`docs/TESTING.md` checklist).
- Geometry lives in 1280x720 coords calibrated to the actual background PNG — verify
  with `?debug=1` after any change; exit spawn points need comfortable margin inside the
  target room's walk polygon.
- `testapi.ts` is the E2E surface — if you rename state fields it exposes, update
  `docs/TESTING.md`.
