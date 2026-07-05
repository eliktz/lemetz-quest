#!/usr/bin/env python3
"""Convert real photos (people, places) into Lemetz Quest's painted CMI style.

Image-to-image editing keeps the subject's likeness/composition while repainting
it in the game's Curse-of-Monkey-Island look. Free backends, tried in order:

  1. kontext     — HF ZeroGPU space black-forest-labs/FLUX.1-Kontext-Dev
                   (best likeness preservation; anonymous quota ~1-2 edits/day/IP;
                   set HF_TOKEN for a free-account boost)
  2. qwen        — HF ZeroGPU space Qwen/Qwen-Image-Edit-2509 (same quota pool)
  3. pollinations— gen.pollinations.ai kontext model (needs a FREE key from
                   https://enter.pollinations.ai in env POLLINATIONS_KEY;
                   the LEGACY anonymous image.pollinations.ai endpoint silently
                   IGNORES input images — never use it for this)

Usage:
  python3 tools/stylize_photo.py photo.jpg --kind character
  python3 tools/stylize_photo.py livingroom.jpg --kind location --out bg_living_raw
  python3 tools/stylize_photo.py photo.jpg --kind character --backend qwen --seed 7

Outputs land in tools/stylized/<name>.png. Integration recipes are printed on
success (and live in docs/ART_PIPELINE.md).
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "stylized"
MANIFEST = ROOT / "art_manifest.json"

KONTEXT_SPACE = "black-forest-labs/FLUX.1-Kontext-Dev"
QWEN_SPACE = "Qwen/Qwen-Image-Edit-2509"
POLLINATIONS_EDIT_URL = "https://gen.pollinations.ai/v1/images/edits"


def log(msg: str) -> None:
    print(f"[stylize] {msg}", flush=True)


def style_prefix() -> str:
    try:
        return json.loads(MANIFEST.read_text())["style_prefix"]
    except Exception:
        return (
            "hand-painted cartoon in the style of classic LucasArts adventure games, "
            "The Curse of Monkey Island look, painterly brushstrokes, warm saturated colors"
        )


def build_prompt(kind: str, extra: str) -> str:
    base = (
        "Repaint this exact photo as a "
        + style_prefix()
        + ". Keep the subject's likeness, proportions, pose and composition faithful. "
    )
    if kind == "character":
        base += (
            "Turn the person into an adventure-game character: slightly exaggerated "
            "friendly features, clean silhouette, full body if visible, "
            "simple uncluttered background."
        )
    else:  # location
        base += (
            "Turn the place into an adventure-game background: keep the room layout, "
            "furniture and lighting recognizable, no people, no text, and keep a wide "
            "flat clear floor area across the bottom where characters could walk."
        )
    if extra:
        base += " " + extra
    return base


def _gradio_result_to_path(result: object) -> Path | None:
    """gradio_client returns (image, seed) tuples; the image may be a path str,
    a FileData dict, or a Gallery list of {'image': FileData} entries."""
    if isinstance(result, tuple) and result:
        result = result[0]
    if isinstance(result, list) and result:
        result = result[0]
    if isinstance(result, dict):
        result = result.get("image") or result.get("path") or result.get("url") or result
        if isinstance(result, dict):
            result = result.get("path") or result.get("url")
    if isinstance(result, str) and Path(result).exists():
        return Path(result)
    return None


def try_hf_space(space: str, photo: Path, prompt: str, seed: int) -> Path | None:
    """Run one ZeroGPU editing space anonymously (or with HF_TOKEN if set)."""
    from gradio_client import Client, handle_file

    token = os.environ.get("HF_TOKEN")
    log(f"trying {space}" + (" (with HF_TOKEN)" if token else " (anonymous quota)"))
    client = Client(space, hf_token=token) if token else Client(space)
    if space == KONTEXT_SPACE:
        result = client.predict(
            input_image=handle_file(str(photo)),
            prompt=prompt,
            seed=seed,
            randomize_seed=seed == 0,
            guidance_scale=2.5,
            steps=28,
            api_name="/infer",
        )
    else:  # Qwen image edit (gallery input; width/height default to 256 — pass real size)
        from PIL import Image

        with Image.open(photo) as im:
            w, h = im.size
        scale = min(1.0, 1024 / max(w, h))
        result = client.predict(
            images=[{"image": handle_file(str(photo))}],
            prompt=prompt,
            seed=seed,
            randomize_seed=seed == 0,
            true_guidance_scale=4.0,
            num_inference_steps=40,
            height=int(h * scale),
            width=int(w * scale),
            rewrite_prompt=True,
            api_name="/infer",
        )
    return _gradio_result_to_path(result)


def try_pollinations(photo: Path, prompt: str) -> bytes | None:
    """gen.pollinations.ai OpenAI-compatible image edit (free registered key)."""
    key = os.environ.get("POLLINATIONS_KEY")
    if not key:
        log("pollinations: skipped (no POLLINATIONS_KEY; free keys at https://enter.pollinations.ai)")
        return None
    import httpx  # ships with gradio_client

    log("trying gen.pollinations.ai (kontext)")
    with photo.open("rb") as fh:
        resp = httpx.post(
            POLLINATIONS_EDIT_URL,
            headers={"Authorization": f"Bearer {key}"},
            data={"prompt": prompt, "model": "kontext"},
            files={"image": (photo.name, fh, "image/jpeg")},
            timeout=180,
        )
    if resp.status_code != 200:
        log(f"pollinations HTTP {resp.status_code}: {resp.text[:200]}")
        return None
    payload = resp.json()
    entry = (payload.get("data") or [{}])[0]
    if "b64_json" in entry:
        return base64.b64decode(entry["b64_json"])
    if "url" in entry:
        return httpx.get(entry["url"], timeout=120).content
    return None


def integration_hints(kind: str, out: Path) -> str:
    rel = out.relative_to(ROOT.parent)
    if kind == "character":
        return (
            f"Next steps for a character:\n"
            f"  1. Open {rel} — if you like it, ask for a POSE SHEET: rerun with\n"
            f'     --prompt-extra "show the SAME character in 3 poses in a row: facing camera,\n'
            f'     walking to the side, side view standing; flat lime green background"\n'
            f"  2. Add a 'sheet' entry to tools/art_manifest.json (see docs/ART_PIPELINE.md),\n"
            f"     copy the image to tools/raw/<id>.png, write manual_boxes, run generate_art.py.\n"
            f"  3. Register textures in src/game/assets.ts + an ActorDef in content.ts\n"
            f"     (check side-pose facing — usually LEFT → facesRight: false)."
        )
    return (
        f"Next steps for a location background:\n"
        f"  1. Open {rel} and check there is clear walkable floor at the bottom.\n"
        f"  2. Resize/copy: python3 -c \"from PIL import Image; "
        f"Image.open('{rel}').resize((1280,720)).save('public/assets/img/bg_<room>.png')\"\n"
        f"     (or add a manifest 'background' entry and place the file as tools/raw/<id>.png).\n"
        f"  3. Add the texture to src/game/assets.ts, then calibrate polygons with ?debug=1\n"
        f"     — or draw them in the portal (npm run portal)."
    )


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("photo", type=Path, help="input photo (jpg/png/heic-converted)")
    ap.add_argument("--kind", choices=["character", "location"], default="character")
    ap.add_argument("--out", default=None, help="output name (default: <photo-stem>_cmi)")
    ap.add_argument("--backend", choices=["auto", "kontext", "qwen", "pollinations"], default="auto")
    ap.add_argument("--seed", type=int, default=0, help="0 = random")
    ap.add_argument("--prompt-extra", default="", help="appended to the style prompt")
    args = ap.parse_args()

    if not args.photo.exists():
        log(f"photo not found: {args.photo}")
        return 1
    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / f"{args.out or args.photo.stem + '_cmi'}.png"
    prompt = build_prompt(args.kind, args.prompt_extra)
    log(f"prompt: {prompt[:140]}...")

    order = {
        "auto": [KONTEXT_SPACE, QWEN_SPACE, "pollinations"],
        "kontext": [KONTEXT_SPACE],
        "qwen": [QWEN_SPACE],
        "pollinations": ["pollinations"],
    }[args.backend]

    for backend in order:
        try:
            if backend == "pollinations":
                data = try_pollinations(args.photo, prompt)
                if data:
                    out.write_bytes(data)
                    log(f"OK (pollinations) -> {out}")
                    print(integration_hints(args.kind, out))
                    return 0
            else:
                path = try_hf_space(backend, args.photo, prompt, args.seed)
                if path:
                    shutil.copy(path, out)
                    log(f"OK ({backend}) -> {out}")
                    print(integration_hints(args.kind, out))
                    return 0
                log(f"{backend}: no image in response")
        except Exception as e:  # quota errors, network, API drift
            msg = str(e)
            if "quota" in msg.lower():
                log(f"{backend}: ZeroGPU quota exhausted — {msg.splitlines()[0][:160]}")
                log("  tip: export HF_TOKEN=<free HF account token> roughly doubles the quota")
            else:
                log(f"{backend}: {msg[:300]}")

    log("all backends failed — try again later (quotas reset daily) or set HF_TOKEN / POLLINATIONS_KEY")
    return 2


if __name__ == "__main__":
    sys.exit(main())
