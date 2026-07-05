# Engine layer rules (src/engine/)

Full reference: `docs/ARCHITECTURE.md`. Quick invariants when editing here:

- **No imports from `src/game/`** — everything game-specific arrives via the
  `GameContent` object (`types.ts`). If a change needs game knowledge, it belongs in
  `src/game/` as data, or in `types.ts` as a new declarative capability.
- New gameplay capabilities = new `ScriptStep` variants: add to the union in `types.ts`,
  the `ScriptHost` interface in `script.ts` if a scene service is needed, the interpreter
  branch in `ScriptRunner.runStep`, and the implementation in `RoomScene`. Keep steps
  declarative and serializable (plain JSON-able objects, no functions).
- Async convention: anything time-consuming (walks, speech, waits) returns a Promise the
  runner awaits. UI that waits for the player (coin, choices) resolves a stored promise.
- Respect the depth-layer table (ARCHITECTURE.md): bg 0 · actors 10+y/10 · inventory 1100
  · speech 1200 · coin 1300 · choices 1400 · hover/cursor-item 1500 · debug 2000.
- Interactive UI game objects must call `event.stopPropagation()` in their pointerdown
  handlers or the scene-level handler will also act (walk/skip).
- Any interruptible player action must respect the `interactionSeq` token pattern in
  `RoomScene` (snapshot before await, compare after).
- Hebrew text: only through the helpers in `text.ts` (`he`, `wrapHe`, `makeSpeechText`,
  `makeUiText`). The RTL constraints are researched and non-negotiable — see
  ARCHITECTURE.md before touching text rendering.
- State mutations go through `gameState` (autosaves). Engine-owned flag namespaces:
  `shown:<actorId>`, `hidden:<roomId>:<hotspotId>` — keep the prefixes stable, saves in
  the wild depend on them.
