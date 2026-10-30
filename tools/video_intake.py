#!/usr/bin/env python3
"""
YMCA campus — video intake pipeline.

Turns a phone walkaround video into a clean, sharp, deduplicated frame set that is
ready for (a) Gemini vision analysis and (b) structure-from-motion (COLMAP/GLOMAP).

Why not just `ffmpeg -vf fps=2`:
  Handheld phone video is full of motion blur and near-duplicate frames. Naive
  time-based sampling keeps the blurry ones and throws away the good ones. The
  standard fix (used by 3DDD, vid2scene, quicksplat) is to over-sample the video and
  then keep only the SHARPEST frame in each time bucket, scored by variance of the
  Laplacian. That is what this does.

Usage
  python3 tools/video_intake.py INPUT.mp4 --out work/frames --every 0.5
  python3 tools/video_intake.py INPUT.mp4 --out work/frames --probe-only

Outputs
  <out>/frames/           sharpest frames, named by timestamp
  <out>/contact_sheet.jpg  visual index so you can sanity-check the set at a glance
  <out>/manifest.csv      per-frame timestamp, sharpness score, size
  <out>/report.txt        human-readable summary incl. what SfM needs to know
"""

import argparse
import csv
import json
import os
import subprocess
import sys
from pathlib import Path

try:
    import cv2
    import numpy as np
except ImportError:
    sys.exit("need opencv-python and numpy:  pip install opencv-python numpy")


def ffmpeg_exe() -> str:
    """Prefer a real ffmpeg on PATH, else the static binary shipped by imageio-ffmpeg."""
    from shutil import which

    for name in ("ffmpeg", "ffmpeg.exe"):
        p = which(name)
        if p:
            return p
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        sys.exit("no ffmpeg found.  pip install imageio-ffmpeg")


def probe(path: Path) -> dict:
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        sys.exit(f"cannot open {path}")
    info = {
        "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
        "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
        "fps": round(cap.get(cv2.CAP_PROP_FPS), 3),
        "frame_count": int(cap.get(cv2.CAP_PROP_FRAME_COUNT)),
    }
    info["duration_s"] = round(info["frame_count"] / info["fps"], 2) if info["fps"] else 0
    cap.release()
    return info


def laplacian_sharpness(gray: np.ndarray) -> float:
    """Variance of the Laplacian — the standard no-reference focus measure."""
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def extract(src: Path, out_dir: Path, every: float, oversample: int, work: Path) -> list[dict]:
    """
    Pass 1: pull frames at `every / oversample` seconds into a scratch folder.
    Pass 2: score them and keep the sharpest per `every` bucket.
    """
    exe = ffmpeg_exe()
    raw = work / "raw_frames"
    raw.mkdir(parents=True, exist_ok=True)

    # Candidate interval = every / oversample. We pull frames DENSER than the final
    # set so the sharpness pick has something to choose between.
    interval = every / max(1, oversample)
    cmd = [
        exe, "-hide_banner", "-loglevel", "error",
        "-i", str(src),
        # autorotate is on by default in ffmpeg 7; do not force it off
        "-vf", f"fps={1.0 / interval:.4f}",
        "-q:v", "2",
        str(raw / "f_%06d.jpg"),
    ]
    print(f"[1/3] extracting a candidate every {interval * 1000:.0f} ms ({1.0 / interval:.1f} fps), "
          f"{oversample}x oversample ...")
    subprocess.run(cmd, check=True)

    files = sorted(raw.glob("f_*.jpg"))
    if not files:
        sys.exit("ffmpeg produced no frames — is the file a real video?")

    print(f"[2/3] scoring {len(files)} candidate frames ...")
    scored = []
    for f in files:
        img = cv2.imread(str(f), cv2.IMREAD_GRAYSCALE)
        if img is None:
            continue
        scored.append({"path": f, "sharp": laplacian_sharpness(img)})

    # Bucket by time so the kept set is evenly spread across the walk, not clustered
    keep = {}
    for i, s in enumerate(scored):
        bucket = i // max(1, oversample)   # `oversample` candidates land in each bucket
        if bucket not in keep or s["sharp"] > keep[bucket]["sharp"]:
            keep[bucket] = s

    chosen = [keep[k] for k in sorted(keep)]
    print(f"[3/3] keeping {len(chosen)} sharpest frames (1 per {every}s bucket)")

    frames_dir = out_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    rows = []
    for idx, s in enumerate(chosen):
        t = idx * every
        dst = frames_dir / f"t{t:07.2f}s_s{s['sharp']:.0f}.jpg"
        # copy via cv2 so we also normalise to a consistent JPEG quality
        img = cv2.imread(str(s["path"]))
        cv2.imwrite(str(dst), img, [cv2.IMWRITE_JPEG_QUALITY, 95])
        h, w = img.shape[:2]
        rows.append({"index": idx, "time_s": round(t, 2), "sharpness": round(s["sharp"], 1), "file": dst.name, "w": w, "h": h})

    return rows


def contact_sheet(rows: list[dict], frames_dir: Path, dst: Path, cols: int = 8, thumb_w: int = 240, per_sheet: int = 48) -> None:
    """
    Write one or more contact sheets.

    Chunked on purpose: a 15-minute walk at 0.5 s buckets is ~1800 frames, and loading
    all of them into one image would need gigabytes of RAM. Sheets of `per_sheet` keep
    memory flat regardless of how long the video is.
    """
    if not rows:
        return

    sheets = [rows[i:i + per_sheet] for i in range(0, len(rows), per_sheet)]
    stem = dst.with_suffix("")

    for si, chunk in enumerate(sheets):
        thumbs: list[np.ndarray] = []
        labels: list[str] = []
        for r in chunk:
            img = cv2.imread(str(frames_dir / r["file"]))
            if img is None:
                continue
            h, w = img.shape[:2]
            scale = thumb_w / w
            thumbs.append(cv2.resize(img, (thumb_w, int(h * scale)), interpolation=cv2.INTER_AREA))
            labels.append(str(r["index"]))
        if not thumbs:
            continue

        th = max(t.shape[0] for t in thumbs)
        rows_n = (len(thumbs) + cols - 1) // cols
        sheet = np.full((rows_n * th, cols * thumb_w, 3), 24, np.uint8)

        for i, t in enumerate(thumbs):
            r, c = divmod(i, cols)
            sheet[r * th:r * th + t.shape[0], c * thumb_w:c * thumb_w + t.shape[1]] = t
            cv2.putText(sheet, labels[i], (c * thumb_w + 5, r * th + 18),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 220, 255), 1, cv2.LINE_AA)

        out_path = dst if len(sheets) == 1 else Path(str(stem) + f"_{si:02d}.jpg")
        cv2.imwrite(str(out_path), sheet, [cv2.IMWRITE_JPEG_QUALITY, 84])
        print(f"  contact sheet {out_path}  ({len(thumbs)} frames)")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("--out", default="work/intake")
    ap.add_argument("--every", type=float, default=0.5, help="seconds between kept frames")
    ap.add_argument("--oversample", type=int, default=3, help="how many candidates per bucket")
    ap.add_argument("--probe-only", action="store_true")
    args = ap.parse_args()

    src = Path(args.input)
    if not src.exists():
        sys.exit(f"no such file: {src}")
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    info = probe(src)
    print(json.dumps(info, indent=2))

    if args.probe_only:
        return

    rows = extract(src, out, args.every, args.oversample, out)

    with open(out / "manifest.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    contact_sheet(rows, out / "frames", out / "contact_sheet.jpg")

    sharp_vals = [r["sharpness"] for r in rows]
    report = [
        f"source          {src}",
        f"resolution      {info['width']}x{info['height']}",
        f"fps             {info['fps']}",
        f"duration        {info['duration_s']} s",
        f"candidates      {len(rows) * args.oversample}",
        f"kept frames     {len(rows)}  (1 per {args.every}s)",
        f"sharpness  min  {min(sharp_vals):.0f}",
        f"sharpness  med  {sorted(sharp_vals)[len(sharp_vals)//2]:.0f}",
        f"sharpness  max  {max(sharp_vals):.0f}",
        "",
        "NEXT STEPS",
        "  Gemini:  upload the frames folder + ask for a facade/inventory pass.",
        "  SfM:     colmap feature_extractor -> sequential_matcher -> mapper.",
        "",
        "SCALE WARNING",
        "  Structure-from-motion reconstruction is only up-to-scale. Without an object of",
        "  known size in frame the model has no metres. If an A4 sheet / tape measure",
        "  appears anywhere in this clip, tell me which frame number it is in — that one",
        "  frame is what makes the whole reconstruction metric.",
    ]
    (out / "report.txt").write_text("\n".join(report) + "\n")
    print("\n" + "\n".join(report))
    print(f"\nwrote {out}/manifest.csv, contact_sheet.jpg, report.txt")


if __name__ == "__main__":
    main()
