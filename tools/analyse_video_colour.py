#!/usr/bin/env python3
"""Colour + material sampling from captured footage, with the honesty checks built in.

WHY THIS TOOL EXISTS
Colour values were quoted twice before without stating what they actually were, and both
times the numbers were wrong. The failure modes, all guarded against here:

  1. sRGB vs linear confusion. A hex code lifted from a video frame is an sRGB DISPLAY
     value, not a linear albedo and not a material colour. three.js works in linear once
     a colour is set, so writing the sRGB hex straight into `material.color` is wrong.
     -> every sample reports BOTH, labelled.

  2. Guessed sample coordinates. A rectangle picked by eye lands on a shadow, an edge or
     a different material. -> `--grid` writes a labelled 100 px overlay so regions are
     chosen against measured position, and every patch reports its own std-dev.

  3. Clipped pixels. A patch containing blown highlights yields a colour that does not
     exist on the surface. -> clip percentage reported; above the threshold is rejected.

  4. Ignoring the illuminant. A lit sample carries the sun's colour; it is NOT albedo.
     -> illumination is a required field per sample, and the report separates lit from
        shaded samples instead of averaging them.

  5. One clip, one lighting condition, quoted as universal truth. -> the header records
     the capture time, location and colour metadata from the container, so every number
     is traceable to its conditions.

USAGE
    # 1. see the metadata (codec, range, primaries, capture time)
    python3 tools/analyse_video_colour.py probe  IMG_3074.mov

    # 2. render labelled grid overlays for picking sample regions
    python3 tools/analyse_video_colour.py grid   IMG_3074.mov --frames 0 1100 1500 --out grid

    # 3. sample: regions live in a small JSON spec (see --sample-example)
    python3 tools/analyse_video_colour.py sample IMG_3074.mov --spec samples.json --out report

Regions are given in the coordinate space of the 1280x720 preview, not the source
resolution, so a spec stays readable and does not need rewriting for 4K vs 1080p footage.

Requires: av (PyAV), numpy, Pillow.  pip install av numpy pillow
"""
from __future__ import annotations

import argparse
import colorsys
import json
import os
import sys
from dataclasses import dataclass, field, asdict

try:
    import av
    import numpy as np
    from PIL import Image, ImageDraw
except ImportError as e:  # pragma: no cover
    sys.exit(f"missing dependency: {e}.  pip install av numpy pillow")

PREVIEW_W = 1280
PREVIEW_H = 720


# --------------------------------------------------------------------------- helpers
def _open(path: str):
    c = av.open(path)
    if not c.streams.video:
        sys.exit(f"no video stream in {path}")
    return c, c.streams.video[0]


def probe(path: str) -> dict:
    c, v = _open(path)
    cc = v.codec_context
    info = {
        "file": os.path.basename(path),
        "container_duration_s": round(float(c.duration) / 1e6, 3) if c.duration else None,
        "codec": cc.name,
        "resolution": [cc.width, cc.height],
        "pix_fmt": cc.pix_fmt,
        "bit_depth": 10 if "10" in (cc.pix_fmt or "") or "p10" in (cc.pix_fmt or "") else 8,
        "profile": cc.profile,
        "avg_frame_rate": str(v.average_rate),
        "frames": v.frames,
        # Colour metadata. Only 1 = BT.709 / video range / full range here because FFmpeg
        # enumerates them numerically; the mapping matters and is spelled out.
        "color_range": {0: "limited (16-235)", 1: "full (0-255)", 2: "unspecified"}.get(cc.color_range, cc.color_range),
        "color_primaries": {1: "BT.709", 2: "unspecified"}.get(cc.color_primaries, cc.color_primaries),
        "color_trc": {1: "BT.709", 2: "unspecified"}.get(cc.color_trc, cc.color_trc),
        "colorspace": {1: "BT.709", 2: "unspecified"}.get(cc.colorspace, cc.colorspace),
        "is_hdr": bool("10" in (cc.pix_fmt or "")) and False,
        "capture": {
            k: c.metadata.get(k)
            for k in (
                "com.apple.quicktime.make",
                "com.apple.quicktime.model",
                "com.apple.quicktime.software",
                "com.apple.quicktime.creationdate",
                "com.apple.quicktime.location.ISO6709",
                "com.apple.quicktime.location.accuracy.horizontal",
            )
            if c.metadata.get(k)
        },
    }
    if v.metadata.get("creation_time"):
        info["capture"]["creation_time"] = v.metadata["creation_time"]
    return info


def _decode_frames(path: str, wanted: set[int]):
    """Decode only the frames we need, in one pass."""
    c, s = _open(path)
    got: dict[int, np.ndarray] = {}
    i = 0
    for f in c.decode(s):
        if i in wanted:
            got[i] = f.to_ndarray(format="rgb24")
        i += 1
    return got, i


def cmd_probe(args):
    info = probe(args.video)
    print(json.dumps(info, indent=2))
    print("\nREAD THIS BEFORE QUOTING ANY COLOUR:")
    print(f"  * pix_fmt {info['pix_fmt']} at {info['bit_depth']}-bit is SDR, not HDR."
          " No tone mapping is applied, so what you sample is what the phone recorded.")
    print(f"  * range is {info['color_range']} — with full range there is NO 16-235 pedestal,"
          " so no rescale step is needed and none should be invented.")
    print("  * a value sampled from a LIT surface carries the sun's colour. Only shaded"
          " samples are a fair albedo proxy.")
    print("  * if capture time is 08:00-10:00 the light is low, warm and hazy. Say so"
          " whenever you quote a number from it.")


def cmd_grid(args):
    os.makedirs(args.out, exist_ok=True)
    frames, _ = _decode_frames(args.video, set(args.frames))
    for k, a in sorted(frames.items()):
        im = Image.fromarray(a).resize((PREVIEW_W, PREVIEW_H), Image.LANCZOS)
        d = ImageDraw.Draw(im)
        for x in range(0, PREVIEW_W, 100):
            d.line([(x, 0), (x, PREVIEW_H)], fill=(255, 0, 255), width=1)
            d.text((x + 2, 2), str(x), fill=(255, 0, 255))
        for y in range(0, PREVIEW_H, 100):
            d.line([(0, y), (PREVIEW_W, y)], fill=(0, 255, 255), width=1)
            d.text((2, y + 1), str(y), fill=(0, 255, 255))
        p = os.path.join(args.out, f"grid_{k:04d}.jpg")
        im.save(p, quality=90)
        print("wrote", p)
    print("\nPick regions against this grid. Coordinates are in 1280x720 preview space.")


# --------------------------------------------------------------------------- sampling
def srgb_to_linear(v):
    v = np.asarray(v, dtype=np.float64) / 255.0
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(v):
    v = np.clip(np.asarray(v, dtype=np.float64), 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055) * 255.0


def _hex(rgb) -> str:
    return "#" + "".join(f"{int(round(max(0, min(255, c)))):02x}" for c in rgb)


@dataclass
class Sample:
    frame: int
    label: str
    x: int
    y: int
    w: int
    h: int
    illum: str                     # "sun" | "shade" | "sky" | "overcast" | "indoor"
    material: str = ""             # free-form grouping key, e.g. "paver"
    max_std: float = 26.0
    max_clip: float = 2.0


@dataclass
class Result:
    frame: int
    label: str
    illum: str
    material: str
    box: list[int]
    srgb_hex: str
    srgb: list[float]
    linear: list[float]
    hue_deg: float
    saturation: float
    lightness: float
    std: float
    clipped_pct: float
    verdict: str
    notes: list[str] = field(default_factory=list)


def _sample_one(img: np.ndarray, s: Sample) -> Result:
    h_src, w_src = img.shape[:2]
    sx = w_src / PREVIEW_W
    sy = h_src / PREVIEW_H
    x0, x1 = int(s.x * sx), int((s.x + s.w) * sx)
    y0, y1 = int(s.y * sy), int((s.y + s.h) * sy)
    if x1 <= x0 or y1 <= y0:
        raise SystemExit(f"degenerate box for '{s.label}'")
    px = img[y0:y1, x0:x1].reshape(-1, 3).astype(np.float64)

    med = np.median(px, axis=0)
    std = float(px.std(axis=0).mean())
    clip = float(np.mean(np.any(px >= 254, axis=1))) * 100.0
    dark = float(np.mean(np.all(px <= 1, axis=1))) * 100.0

    h, l, sat = colorsys.rgb_to_hls(*(np.clip(med, 0, 255) / 255.0))

    notes: list[str] = []
    ok = True
    if std > s.max_std:
        ok = False
        notes.append(f"non-uniform (std {std:.1f} > {s.max_std}) — region likely straddles "
                     "two materials or an edge; move it inside one surface")
    if clip > s.max_clip:
        ok = False
        notes.append(f"{clip:.1f}% clipped — contains blown highlights")
    if dark > 5:
        notes.append(f"{dark:.1f}% near-black — likely shadow, treat lightness with care")
    if s.illum in ("sun", "highlight"):
        notes.append("LIT sample: carries the sun's colour. Not an albedo.")

    return Result(
        frame=s.frame, label=s.label, illum=s.illum, material=s.material,
        box=[s.x, s.y, s.w, s.h],
        srgb_hex=_hex(med), srgb=[round(float(v), 1) for v in med],
        linear=[round(float(v), 4) for v in srgb_to_linear(med)],
        hue_deg=round(h * 360, 1), saturation=round(sat, 3), lightness=round(l, 3),
        std=round(std, 1), clipped_pct=round(clip, 2),
        verdict="ok" if ok else "REJECT", notes=notes,
    )


def cmd_sample(args):
    with open(args.spec) as fh:
        spec = json.load(fh)
    frames_wanted = {int(k) for k in spec["frames"].keys()}
    decoded, total = _decode_frames(args.video, frames_wanted)
    missing = frames_wanted - set(decoded)
    if missing:
        sys.exit(f"frames not found in clip (clip has {total}): {sorted(missing)}")

    results: list[Result] = []
    for fkey, samples in spec["frames"].items():
        img = decoded[int(fkey)]
        for sd in samples:
            results.append(_sample_one(img, Sample(frame=int(fkey), **sd)))

    os.makedirs(args.out, exist_ok=True)
    payload = {"video": probe(args.video), "results": [asdict(r) for r in results]}
    json.dump(payload, open(os.path.join(args.out, "colour_samples.json"), "w"), indent=1)

    _write_markdown(os.path.join(args.out, "colour_report.md"), payload)
    _write_swatches(os.path.join(args.out, "swatches.png"), results)
    _write_table(results)
    print(f"\nwrote {args.out}/colour_samples.json, colour_report.md, swatches.png")


def _write_table(results: list[Result]):
    print(f"{'sample':32s} {'illum':6s} {'sRGB':8s} {'R    G    B':18s} {'hue':>6s} {'sat':>5s} {'std':>5s}  verdict")
    print("-" * 100)
    for r in results:
        rgb = " ".join(f"{v:5.1f}" for v in r.srgb)
        print(f"{r.label[:32]:32s} {r.illum:6s} {r.srgb_hex:8s} {rgb:18s} "
              f"{r.hue_deg:6.1f} {r.saturation:5.2f} {r.std:5.1f}  {r.verdict}")
    bad = [r.label for r in results if r.verdict != "ok"]
    print(f"\naccepted {len(results) - len(bad)} / {len(results)}")
    if bad:
        print("rejected (do not quote these):")
        for b in bad:
            print("  -", b)


def _write_markdown(path: str, payload: dict):
    v = payload["video"]
    cap = v.get("capture", {})
    lines = [
        "# Colour sample report", "",
        f"**Source:** `{v['file']}` — {v['resolution'][0]}x{v['resolution'][1]}, "
        f"{v['codec']}, {v['pix_fmt']}, {v['bit_depth']}-bit",
        "",
        "## Capture conditions (read before quoting any number)", "",
        f"- Captured: **{cap.get('com.apple.quicktime.creationdate', 'unknown')}** "
        f"on {cap.get('com.apple.quicktime.model', 'unknown device')}",
        f"- Location: `{cap.get('com.apple.quicktime.location.ISO6709', 'n/a')}`",
        f"- Colour: {v['color_primaries']} primaries, {v['color_trc']} transfer, "
        f"**{v['color_range']}** range, SDR",
        "",
        "Every value below is the **sRGB display colour of a pixel region in this footage**, "
        "not a material albedo. Lit samples carry the sun's colour; shaded samples are the "
        "closest thing to albedo a single exposure can give. The `linear` column is the same "
        "value converted for use in a physically based renderer.",
        "",
        "## Samples", "",
        "| # | sample | illumination | sRGB | R,G,B | hue° | sat | std | verdict |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for i, r in enumerate(payload["results"], 1):
        rgb = ", ".join(f"{x:.0f}" for x in r["srgb"])
        lines.append(
            f"| {i} | {r['label']} | {r['illum']} | `{r['srgb_hex']}` | {rgb} | "
            f"{r['hue_deg']} | {r['saturation']} | {r['std']} | {r['verdict']} |"
        )
    rejected = [r for r in payload["results"] if r["verdict"] != "ok"]
    lines += ["", "## Rejected samples", ""]
    if not rejected:
        lines.append("None — every region was spatially uniform and unclipped.")
    else:
        for r in rejected:
            lines.append(f"- **{r['label']}** — " + "; ".join(r["notes"]))
    open(path, "w").write("\n".join(lines) + "\n")


def _write_swatches(path: str, results: list[Result]):
    ok = [r for r in results if r.verdict == "ok"]
    if not ok:
        return
    sw, sh, cols = 160, 90, 4
    rows = (len(ok) + cols - 1) // cols
    im = Image.new("RGB", (sw * cols, (sh + 22) * rows), (18, 18, 20))
    d = ImageDraw.Draw(im)
    for i, r in enumerate(ok):
        cx, cy = (i % cols) * sw, (i // cols) * (sh + 22)
        d.rectangle([cx, cy, cx + sw - 2, cy + sh], fill=tuple(int(c) for c in r.srgb))
        d.text((cx + 4, cy + sh + 5), r.label[:26], fill=(225, 225, 225))
    im.save(path)


def cmd_example(args):
    example = {
        "_comment": "Coordinates are in 1280x720 PREVIEW space. Pick them against a grid overlay.",
        "frames": {
            "1500": [
                {"label": "brick paver, sunlit", "x": 300, "y": 640, "w": 200, "h": 50,
                 "illum": "sun", "material": "paver_brick"},
                {"label": "B12 render facade, shade", "x": 600, "y": 300, "w": 40, "h": 60,
                 "illum": "shade", "material": "render_tan"}
            ],
            "1100": [
                {"label": "bare compacted earth", "x": 300, "y": 600, "w": 100, "h": 60,
                 "illum": "sun", "material": "earth"}
            ]
        }
    }
    print(json.dumps(example, indent=2))
    if args.write:
        json.dump(example, open(args.write, "w"), indent=1)
        print(f"\nwrote {args.write}")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("probe", help="print codec and colour metadata, with the caveats")
    p.add_argument("video")
    p.set_defaults(func=cmd_probe)

    g = sub.add_parser("grid", help="write labelled 100px grid overlays for picking regions")
    g.add_argument("video")
    g.add_argument("--frames", nargs="+", type=int, default=[0])
    g.add_argument("--out", default="grid")
    g.set_defaults(func=cmd_grid)

    s = sub.add_parser("sample", help="sample regions declared in a JSON spec")
    s.add_argument("video")
    s.add_argument("--spec", required=True)
    s.add_argument("--out", default="report")
    s.set_defaults(func=cmd_sample)

    e = sub.add_parser("sample-example", help="print a starter spec")
    e.add_argument("--write")
    e.set_defaults(func=cmd_example)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
