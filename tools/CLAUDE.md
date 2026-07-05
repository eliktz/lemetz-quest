# Art tooling rules (tools/)

Full pipeline doc: `docs/ART_PIPELINE.md`. Quick rules:

- `art_manifest.json` is the single source of truth (prompts, seeds, resolutions, crop
  boxes). `generate_art.py` skips entries whose outputs exist — delete output PNGs under
  `public/assets/img/` to re-crop, delete `tools/raw/<id>.png` too to re-generate.
- Backends: zimage (HF ZeroGPU — best style, tiny anonymous quota) with pollinations
  fallback (free, caps at 1024px wide, ignores sheet layout instructions). `--backend
  auto` handles the fallback. Provenance per asset: `tools/provenance.json`.
- Crop boxes in `manual_boxes` are in RAW-image pixels — check the raw's actual size
  first (pollinations returns 1024x576 for 16:9 regardless of the requested size).
- Chroma keying is border-sampled FLOOD FILL — do not "simplify" it to a flat threshold;
  that eats painted characters (documented failure).
- Background prompts must keep the `style_prefix` and end with the walkable-floor /
  no-characters / no-text clause; after regenerating a background, the room's polygons
  must be recalibrated (`?debug=1`).
- New character sheets: expect a 2x2 layout from pollinations, read `manual_boxes` off
  the raw, and check side-pose facing (usually LEFT → `facesRight: false` in
  `content.ts`).
- Do not delete "unused" outputs (`panda_walk_a/panda_sit/lemetz_jar.png`) — they are
  intentional spare crops; removing them re-triggers their sheets. `raw/items_sheet.png`
  and `raw/bg_bedroom_test.png` are harmless orphans from abandoned experiments.
