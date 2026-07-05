#!/usr/bin/env python3
"""Batch art generator for Lemetz Quest.

Reads tools/art_manifest.json, generates each entry via the Z-Image-Turbo
HuggingFace space, post-processes (background resize / chroma-key + crop),
and writes into public/assets/img. Quota-aware: sleeps and retries when the
free ZeroGPU quota is exhausted. Skips entries whose outputs already exist
(delete a file to regenerate it).

Usage: python3 tools/generate_art.py [--only id1,id2]
"""
import argparse
import json
import shutil
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "img"
RAW_DIR = ROOT / "tools" / "raw"
SPACE = "Tongyi-MAI/Z-Image-Turbo"
GAME_W, GAME_H = 1280, 720
QUOTA_SLEEP_S = 300
MAX_ATTEMPTS = 20


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def gen_pollinations(prompt: str, seed: int, resolution: str, out: Path) -> Path:
    w, h = resolution.split(" ")[0].split("x")
    url = (
        "https://image.pollinations.ai/prompt/"
        + urllib.parse.quote(prompt)
        + f"?width={w}&height={h}&seed={seed}&model=flux&nologo=true"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=300) as r:
        data = r.read()
    tmp = out.with_suffix(".dl")
    tmp.write_bytes(data)
    Image.open(tmp).convert("RGB").save(out)  # normalize (jpg -> png path)
    tmp.unlink()
    log(f"  generated via pollinations (seed={seed})")
    return out


def generate(client, prompt: str, seed: int, resolution: str) -> Path:
    images, seed_used, _ = client.predict(
        prompt, resolution, seed, 9, 3.0, False, [], api_name="/generate"
    )
    first = images[0]
    if isinstance(first, str):
        path = first
    elif isinstance(first, dict):
        img = first.get("image", first)
        path = img["path"] if isinstance(img, dict) else img
    else:
        path = first[0]
    log(f"  generated (seed={seed_used})")
    return Path(path)


def border_color(img: Image.Image) -> tuple:
    """Median color of the outer border pixels — the sheet background."""
    rgb = img.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    samples = []
    for x in range(0, w, 7):
        samples.append(px[x, 2])
        samples.append(px[x, h - 3])
    for y in range(0, h, 7):
        samples.append(px[2, y])
        samples.append(px[w - 3, y])
    rs = sorted(s[0] for s in samples)
    gs = sorted(s[1] for s in samples)
    bs = sorted(s[2] for s in samples)
    mid = len(samples) // 2
    return (rs[mid], gs[mid], bs[mid])


def chroma_key(img: Image.Image, threshold: int = 34) -> Image.Image:
    """Flood-fill the background from the image borders.

    Only pixels color-close to the border background AND connected to it are
    removed, so similar colors inside the character survive.
    """
    img = img.convert("RGBA")
    bg = border_color(img)
    px = img.load()
    w, h = img.size
    lim = threshold * 3

    def is_bg(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        return a != 0 and abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) < lim

    stack = []
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(x, y):
                stack.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg(x, y):
                stack.append((x, y))
    while stack:
        x, y = stack.pop()
        if not is_bg(x, y):
            continue
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            stack.append((x - 1, y))
        if x < w - 1:
            stack.append((x + 1, y))
        if y > 0:
            stack.append((x, y - 1))
        if y < h - 1:
            stack.append((x, y + 1))
    return img


def build_mask(img: Image.Image, ds: int = 4):
    """Downsampled boolean mask of non-background pixels."""
    bg = border_color(img)
    small = img.resize((img.width // ds, img.height // ds), Image.BILINEAR).convert("RGB")
    px = small.load()
    w, h = small.size
    mask = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) >= 180:
                mask[y][x] = True
    return mask, w, h


def components(mask, w: int, h: int, min_area: int = 220):
    """Connected components (4-neighbour BFS) over the mask; returns bboxes."""
    seen = [[False] * w for _ in range(h)]
    boxes = []
    for sy in range(h):
        for sx in range(w):
            if not mask[sy][sx] or seen[sy][sx]:
                continue
            stack = [(sx, sy)]
            seen[sy][sx] = True
            x0, y0, x1, y1, area = sx, sy, sx, sy, 0
            while stack:
                x, y = stack.pop()
                area += 1
                x0, y0 = min(x0, x), min(y0, y)
                x1, y1 = max(x1, x), max(y1, y)
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if area >= min_area:
                boxes.append((x0, y0, x1, y1))
    return boxes


def merge_overlapping_columns(boxes, gap: int = 6):
    """Merge boxes whose x-ranges overlap (a head floating above a body)."""
    merged = True
    boxes = list(boxes)
    while merged:
        merged = False
        for i in range(len(boxes)):
            for j in range(i + 1, len(boxes)):
                ax0, ay0, ax1, ay1 = boxes[i]
                bx0, by0, bx1, by1 = boxes[j]
                if ax0 <= bx1 + gap and bx0 <= ax1 + gap:
                    boxes[i] = (min(ax0, bx0), min(ay0, by0), max(ax1, bx1), max(ay1, by1))
                    boxes.pop(j)
                    merged = True
                    break
            if merged:
                break
    return boxes


def save_tile(keyed: Image.Image, box, name: str) -> None:
    tile = keyed.crop(box)
    alpha_box = tile.split()[3].getbbox()
    if alpha_box:
        tile = tile.crop(alpha_box)
    tile.save(OUT_DIR / name)
    log(f"  cropped {name} ({tile.width}x{tile.height})")


def crop_sheet(raw: Path, entry: dict) -> None:
    img = Image.open(raw)
    keyed = chroma_key(img)
    ds = 4
    names = entry["crops"]

    if entry.get("manual_boxes"):
        for name, box in entry["manual_boxes"].items():
            save_tile(keyed, tuple(box), name)
        return

    mask, w, h = build_mask(img, ds)

    if entry.get("grid"):
        cols, rows = entry["grid"]
        cw, ch = img.width // cols, img.height // rows
        cells = []
        for r in range(rows):
            for c in range(cols):
                cells.append((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
        for name, (x0, y0, x1, y1) in zip(names, cells):
            tile = keyed.crop((x0, y0, x1, y1))
            alpha_box = tile.split()[3].getbbox()
            if alpha_box:
                tile = tile.crop(alpha_box)
            tile.save(OUT_DIR / name)
            log(f"  cropped {name} ({tile.width}x{tile.height})")
        return

    boxes = merge_overlapping_columns(components(mask, w, h))
    boxes.sort(key=lambda b: b[0])
    if len(boxes) != len(names):
        log(f"  WARNING: found {len(boxes)} components, expected {len(names)} — using leftmost matches")
    pad = 2
    for name, (x0, y0, x1, y1) in zip(names, boxes):
        fx0 = max(0, x0 * ds - pad)
        fy0 = max(0, y0 * ds - pad)
        fx1 = min(img.width, (x1 + 1) * ds + pad)
        fy1 = min(img.height, (y1 + 1) * ds + pad)
        tile = keyed.crop((fx0, fy0, fx1, fy1))
        tile.save(OUT_DIR / name)
        log(f"  cropped {name} ({tile.width}x{tile.height})")


def outputs_of(entry: dict):
    if entry["kind"] == "background":
        return [OUT_DIR / entry["out"]]
    if entry.get("manual_boxes"):
        return [OUT_DIR / n for n in entry["manual_boxes"]]
    return [OUT_DIR / n for n in entry["crops"]]


def process(entry: dict, raw: Path) -> None:
    if entry["kind"] == "background":
        img = Image.open(raw).convert("RGB")
        img = img.resize((GAME_W, GAME_H), Image.LANCZOS)
        img.save(OUT_DIR / entry["out"])
        log(f"  saved {entry['out']} ({GAME_W}x{GAME_H})")
    elif entry["kind"] == "icon":
        keyed = chroma_key(Image.open(raw), threshold=55)
        save_tile(keyed, (0, 0, keyed.width, keyed.height), entry["crops"][0])
    else:
        crop_sheet(raw, entry)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    parser.add_argument(
        "--backend",
        default="auto",
        choices=["auto", "zimage", "pollinations"],
        help="auto: try zimage once per entry, fall back to pollinations on quota",
    )
    args = parser.parse_args()
    only = {s for s in args.only.split(",") if s}

    manifest = json.loads((ROOT / "tools" / "art_manifest.json").read_text())
    prefix = manifest["style_prefix"]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    from gradio_client import Client

    client = None
    pending = [
        e for e in manifest["entries"]
        if (not only or e["id"] in only) and not all(p.exists() for p in outputs_of(e))
    ]
    log(f"{len(pending)} entries to generate: {[e['id'] for e in pending]}")

    provenance_path = ROOT / "tools" / "provenance.json"
    provenance = json.loads(provenance_path.read_text()) if provenance_path.exists() else {}

    for entry in pending:
        prompt = f"{prefix}, {entry['prompt']}"
        raw_path = RAW_DIR / f"{entry['id']}.png"
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                if not raw_path.exists():
                    log(f"generating {entry['id']} (attempt {attempt}, backend={args.backend})")
                    if args.backend == "pollinations":
                        gen_pollinations(prompt, entry["seed"], entry["resolution"], raw_path)
                        provenance[entry["id"]] = "pollinations"
                    else:
                        try:
                            if client is None:
                                client = Client(SPACE, verbose=False)
                            result = generate(client, prompt, entry["seed"], entry["resolution"])
                            shutil.copy(result, raw_path)
                            provenance[entry["id"]] = "zimage"
                        except Exception as ze:
                            if args.backend == "auto" and "quota" in str(ze).lower():
                                log("  zimage quota exhausted -> pollinations fallback")
                                client = None
                                gen_pollinations(prompt, entry["seed"], entry["resolution"], raw_path)
                                provenance[entry["id"]] = "pollinations"
                            else:
                                raise
                    provenance_path.write_text(json.dumps(provenance, indent=2))
                process(entry, raw_path)
                break
            except Exception as e:
                msg = str(e)
                if "quota" in msg.lower() and args.backend == "zimage":
                    log(f"  quota exhausted; sleeping {QUOTA_SLEEP_S}s")
                    client = None
                    time.sleep(QUOTA_SLEEP_S)
                else:
                    log(f"  ERROR: {msg[:300]}")
                    time.sleep(20)
                    client = None
        else:
            log(f"FAILED {entry['id']} after {MAX_ATTEMPTS} attempts")
            return 1

    log("all done")
    return 0


if __name__ == "__main__":
    sys.exit(main())
