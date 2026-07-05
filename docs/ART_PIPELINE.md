# Art Pipeline

All backgrounds, sprites, and icons are AI-generated and fully regenerable. The pipeline
is `tools/generate_art.py` driven by `tools/art_manifest.json`. Raw generations are kept
in `tools/raw/` (git-friendly source of truth for re-cropping without re-generating);
processed outputs land in `public/assets/img/`; backend provenance per asset is recorded
in `tools/provenance.json`.

> **Backend reality check (July 2026):** the legacy anonymous
> `image.pollinations.ai` endpoint now serves ONLY the `sana` model — `model=flux`
> requests still return images (sana-rendered) but style drifts from the original
> set, and the `image=` (img2img) parameter is **silently ignored**. Paid/keyed
> models moved to `gen.pollinations.ai` (free key at https://enter.pollinations.ai,
> env `POLLINATIONS_KEY`). For photo→style conversion see
> [Photo stylization](#photo-stylization-toolsstylize_photopy) below.

## Commands

```bash
python3 tools/generate_art.py                       # generate everything missing
python3 tools/generate_art.py --only bg_bedroom     # specific entries (comma-separated)
python3 tools/generate_art.py --backend pollinations # force a backend (auto|zimage|pollinations)
```

- An entry is **skipped when all its outputs exist** — to regenerate, delete the output
  PNG(s) under `public/assets/img/`; to also re-generate the raw image (new composition),
  delete `tools/raw/<id>.png` too. Deleting only the output re-runs cropping on the
  existing raw (fast, deterministic).
- Requires: `python3` with `pillow` and `gradio_client` (both present on this machine),
  internet access.

## Backends

| Backend | What | Quirks |
|---|---|---|
| `zimage` | Z-Image-Turbo HuggingFace space (`Tongyi-MAI/Z-Image-Turbo`) via `gradio_client`, anonymous | Best painterly MI3 look; honors sprite-sheet row layouts and lime-green backgrounds. **ZeroGPU anonymous quota is tiny** — ~2 images of 16:9 art, then "quota exceeded" for a long regeneration window. Full requested resolutions supported |
| `pollinations` | `https://image.pollinations.ai/prompt/<urlencoded>?width=&height=&seed=&model=flux&nologo=true` — free, no auth | Reliable and fast (~40s/image). **Caps width at 1024** (a 1536x864 request returns 1024x576 — crop boxes must use ACTUAL raw pixel coords). **Ignores layout instructions** in sprite-sheet prompts (draws 2x2 instead of 4-in-a-row) and takes creative liberties ("lime green" → olive). Returns JPEG (script normalizes to PNG) |
| `auto` (default) | Tries zimage once per entry, falls back to pollinations on quota errors | What produced the current asset set (backgrounds/sheets/icons = pollinations; Yonatan sheet = zimage from the first quota window). Provenance is written only when a raw is generated — `provenance.json`'s yonatan entry was added by hand |

## Manifest schema (`tools/art_manifest.json`)

```jsonc
{
  "style_prefix": "…prepended to every prompt (the CMI painted-style incantation)…",
  "entries": [
    { "id": "bg_bedroom", "kind": "background", "seed": 42,
      "resolution": "1536x864 ( 16:9 )", "out": "bg_bedroom.png", "prompt": "…" },
    { "id": "panda_sheet", "kind": "sheet", "seed": 11, "resolution": "1536x864 ( 16:9 )",
      "crops": ["panda_front.png", "…"],
      "manual_boxes": { "panda_front.png": [50, 5, 445, 300] },   // raw-pixel coords!
      "prompt": "…" },
    { "id": "icon_crayon", "kind": "icon", "seed": 209, "resolution": "512x512",
      "crops": ["icon_crayon.png"], "prompt": "…single object centered…lime green background…" }
  ]
}
```

Kinds and their post-processing (`process()` in the script):
- **background** — resize raw to exactly 1280x720 (LANCZOS), save as `out`.
- **sheet** — chroma-key (flood fill, below) then crop. Cropping strategies in priority
  order: `manual_boxes` (name → `[x0,y0,x1,y1]` in RAW pixels, then alpha-tightened) →
  `grid` (`[cols, rows]` equal cells, alpha-tightened) → connected-component detection
  (fallback; merges x-overlapping boxes, sorts left-to-right).
- **icon** — whole image keyed (threshold 55) and alpha-tightened to a single object.

Fixed seeds make zimage reproducible; pollinations is approximately reproducible per seed.

**Spare crops — do not "clean up":** some sheet outputs are intentionally unreferenced
extra poses cropped for free (`panda_walk_a.png`, `panda_sit.png`, `lemetz_jar.png` are
in the manifest `crops` but not in `src/game/assets.ts`). Deleting them makes the next
pipeline run consider their sheets incomplete and re-crop (or, if raws are gone,
re-generate). `tools/raw/` also holds two orphan experiments no manifest entry produces
(`items_sheet.png` — the abandoned 3x3 icon grid; `bg_bedroom_test.png` — the first
zimage style test); they're safe to ignore.

## Chroma keying — why flood fill

`chroma_key()` samples the background color from the image BORDER (median), then
flood-fills inward from all border pixels, removing only pixels that are color-close
(sum-abs distance < 3×34) AND connected to the border. Flat thresholding is NOT used for
sheets because painted characters contain background-adjacent colors (a flat threshold
ate the Lemetz's purple body and the panda's shaded fur). Side effect: soft contact
shadows near feet partially survive — reads as natural grounding, keep it.

## Practical recipes

**Regenerate one background with a new look:** delete `public/assets/img/bg_x.png` AND
`tools/raw/bg_x.png`, tweak prompt/seed in the manifest, run `--only bg_x`. Then
**recalibrate that room's polygons** (`docs/CONTENT_GUIDE.md` → geometry calibration) —
new art means new geometry, always.

**Re-crop a sheet (art fine, crop wrong):** delete only the output PNGs, adjust
`manual_boxes`, run `--only <sheet>`. Read the box coords off `tools/raw/<id>.png` at its
ACTUAL size (check with PIL — pollinations raws are 1024x576).

**Add a new character:** add a `sheet` entry prompting "THE SAME character shown in
exactly N poses in a row … flat solid lime green background, no text, evenly spaced,
characters not touching". Expect pollinations to produce a 2x2 grid anyway → look at the
raw, write `manual_boxes`. Then register textures in `game/assets.ts` and an `ActorDef`
in `content.ts`. **Check which way the side pose faces** — generated art usually faces
LEFT regardless of the prompt → `facesRight: false`.

**Add an item icon:** `icon` entry (512x512, "single object centered, large in frame,
flat solid lime green background, no shadow, no text"), key in `assets.ts`, `icon` field
on the `ItemDef`.

## Style consistency notes

- The `style_prefix` (CMI painted style, warm saturated, painterly brushstrokes) is the
  glue — always keep it on new entries.
- Backgrounds must end with: "wide flat empty floor area across the bottom for characters
  to walk, no people, no characters, no text" — walkable floor is a gameplay requirement.
- Current set provenance: everything except the Yonatan sheet is pollinations FLUX;
  Yonatan is zimage. The slight cel-vs-painterly mismatch on Yonatan is accepted (main
  character pops). If zimage quota is available and you regenerate Yonatan, re-check
  `manual_boxes`-vs-grid and `facesRight`.

## Photo stylization (`tools/stylize_photo.py`)

Turn real photos (family members, rooms of the house) into game-style art while keeping
likeness and composition — image-to-image editing, NOT txt2img:

```bash
python3 tools/stylize_photo.py photo.jpg --kind character            # person -> CMI character
python3 tools/stylize_photo.py salon.jpg --kind location             # room -> painted background
python3 tools/stylize_photo.py photo.jpg --kind character --backend qwen --seed 7
```

Outputs → `tools/stylized/<name>.png`; the script prints the integration recipe
(character → pose sheet → manifest `sheet` entry; location → 1280x720 bg + polygon
calibration). Privacy note: photos are uploaded to the chosen cloud backend.

| Backend | What | Needs |
|---|---|---|
| `kontext` (default first) | HF space `black-forest-labs/FLUX.1-Kontext-Dev` — best likeness preservation | Anonymous ZeroGPU quota is ~1-2 edits/day/IP and often exhausted on shared IPs; `export HF_TOKEN=<free HF account token>` for a reliable boost |
| `qwen` | HF space `Qwen/Qwen-Image-Edit-2509` (gallery-input API; the script passes real width/height — defaults are 256!) | Same ZeroGPU quota pool |
| `pollinations` | `gen.pollinations.ai` `/v1/images/edits`, model `kontext` | Free registered key in `POLLINATIONS_KEY` |

`--backend auto` (default) tries them in that order and reports quota errors with the
retry hint. Do NOT "simplify" this to the legacy anonymous pollinations endpoint — it
ignores the input image entirely (verified; you get a plausible but unrelated picture).

## Sources & licenses (non-art assets)

Audio and font provenance (Kevin MacLeod CC-BY tracks, Kenney CC0 SFX, Fredoka/Varela
Round OFL) are documented in README.md credits; attribution for the music MUST ship with
any distribution.
