#!/usr/bin/env python3
"""
YMCA campus — video preparation.

Handles exactly the case you described: footage shot vertically that ends up with black
pillars on the left and right. This module:

  1. detects the real content rectangle (black-bar crop) using ffmpeg's cropdetect,
  2. reads the rotation metadata (iPhone stores portrait video as landscape pixels + a
     rotation tag, so "it looks portrait" and "the pixels are portrait" are different things),
  3. writes a clean, de-barred master at maximum quality,
  4. optionally writes a ROTATED landscape copy for comfortable reviewing,
  5. reports what it found so we know whether the file is genuinely portrait or just padded.

Important for accuracy: the de-barred master is what feeds frame extraction and SfM. The
rotated copy is for HUMAN viewing only — rotating pixels also rotates the camera intrinsics,
which is fine for SfM either way, but there is no reason to process the copy you find pretty.

Usage
  python3 tools/video_prep.py IN.mp4 --out work/prep
  python3 tools/video_prep.py IN.mp4 --out work/prep --rotate-for-review
  python3 tools/video_prep.py IN.mp4 --out work/prep --detect-only
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def ffmpeg() -> str:
    p = shutil.which("ffmpeg")
    if p:
        return p
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        sys.exit("no ffmpeg available; pip install imageio-ffmpeg")


def ffprobe_json(path: Path) -> dict:
    exe = ffmpeg().replace("ffmpeg", "ffprobe")
    if Path(exe).exists():
        r = run([exe, "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)])
        if r.returncode == 0:
            return json.loads(r.stdout)
    # fall back to ffmpeg's own banner if ffprobe is unavailable
    r = run([ffmpeg(), "-hide_banner", "-i", str(path)])
    return {"_banner": r.stderr}


def detect_bars(path: Path, samples: int = 12) -> tuple[int, int, int, int]:
    """
    Run cropdetect over a handful of sample points and take the most common result.
    Returns (w, h, x, y) of the content rectangle.
    """
    exe = ffmpeg()
    duration = get_duration(path)
    votes: dict[tuple[int, int, int, int], int] = {}

    for i in range(samples):
        ss = max(0.0, duration * (i + 0.5) / samples)
        r = run(
            [
                exe, "-hide_banner", "-nostats",
                "-ss", f"{ss:.2f}", "-t", "1.0",
                "-i", str(path),
                "-vf", "cropdetect=limit=24:round=2:reset=0",
                "-f", "null", "-",
            ]
        )
        for m in re.finditer(r"crop=(\d+):(\d+):(\d+):(\d+)", r.stderr):
            w, h, x, y = (int(g) for g in m.groups())
            votes[(w, h, x, y)] = votes.get((w, h, x, y), 0) + 1

    if not votes:
        return (0, 0, 0, 0)
    return max(votes.items(), key=lambda kv: kv[1])[0]


def get_duration(path: Path) -> float:
    """Duration via ffprobe if present, else OpenCV, else a safe fallback."""
    exe = ffmpeg().replace("ffmpeg", "ffprobe")
    if Path(exe).exists():
        r = run([exe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
        try:
            return float(r.stdout.strip())
        except ValueError:
            pass
    try:
        import cv2

        cap = cv2.VideoCapture(str(path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        frames = cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0
        cap.release()
        if fps > 0 and frames > 0:
            return float(frames) / float(fps)
    except Exception:
        pass
    return 60.0


def get_dimensions(path: Path) -> tuple[int, int, str]:
    """Return (width, height, rotation_note) using the real decoded size."""
    try:
        import cv2

        cap = cv2.VideoCapture(str(path))
        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        cap.release()
        note = "portrait" if h > w else "landscape"
        return w, h, note
    except Exception:
        return 0, 0, "unknown"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("--out", default="work/prep")
    ap.add_argument("--detect-only", action="store_true")
    ap.add_argument("--rotate-for-review", action="store_true",
                    help="also write a landscape, rotated copy for comfortable viewing")
    ap.add_argument("--crf", type=int, default=16,
                    help="x264 CRF for the master; 16 is visually lossless-ish, 12 is paranoid")
    args = ap.parse_args()

    src = Path(args.input)
    if not src.exists():
        sys.exit(f"no such file: {src}")
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    exe = ffmpeg()
    W, H, orient = get_dimensions(src)
    info = ffprobe_json(src)
    brief = info.get("_banner", "")
    rot = ""
    m = re.search(r"rotate\s*:\s*(-?\d+)", brief) or re.search(r"rotation of (-?\d+)", brief)
    if m:
        rot = m.group(1)

    print(f"source      {src}")
    print(f"decoded     {W}x{H}  ({orient})")
    print(f"rotation    {rot or 'none'}")
    print(f"size        {src.stat().st_size / 1e6:.1f} MB")
    print(f"duration    {get_duration(src):.1f} s")

    print("\ndetecting black bars ...")
    cw, ch, cx, cy = detect_bars(src)
    if cw == 0:
        print("  cropdetect gave nothing — assuming the full frame is content")
        cw, ch, cx, cy = W, H, 0, 0

    pav = (W - cw) / W * 100 if W else 0
    print(f"  content rect   {cw}x{ch} at +{cx}+{cy}")
    print(f"  horizontal padding {pav:.1f}% of the frame is black")

    verdict = "no meaningful bars"
    if pav > 8:
        verdict = "PILLARBOXED — black bars left/right, safe to crop"
    elif (H - ch) / H * 100 > 8:
        verdict = "LETTERBOXED — bars top/bottom, safe to crop"
    print(f"  verdict        {verdict}")

    if args.detect_only:
        print(json.dumps({"w": cw, "h": ch, "x": cx, "y": cy, "orientation": orient, "padding_pct": round(pav, 1)}, indent=2))
        return

    # ---- 1. de-barred master, maximum quality ------------------------------
    master = out / "master_debarred.mp4"
    vf = f"crop={cw}:{ch}:{cx}:{cy}"
    print(f"\nwriting master -> {master}")
    r = run([
        exe, "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(src),
        "-vf", vf,
        "-c:v", "libx264", "-preset", "slow", "-crf", str(args.crf),
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-an",
        str(master),
    ])
    if r.returncode != 0:
        sys.exit(f"ffmpeg failed:\n{r.stderr[-1200:]}")

    # ---- 2. optional rotated landscape copy for review ---------------------
    if args.rotate_for_review:
        rot_out = out / "review_landscape.mp4"
        print(f"writing rotated review copy -> {rot_out}")
        run([
            exe, "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(master),
            "-vf", "transpose=1",  # 90° clockwise
            "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-an",
            str(rot_out),
        ])

    mw, mh, morient = get_dimensions(master)
    report = [
        f"input            {src}",
        f"input decoded    {W}x{H} ({orient}), rotation tag {rot or 'none'}",
        f"content rect     {cw}x{ch}+{cx}+{cy}  ({pav:.1f}% horizontal padding)",
        f"verdict          {verdict}",
        f"master           {master}  {mw}x{mh} ({morient}), CRF {args.crf}",
        "",
        "WHAT THIS MEANS",
        "  The master_debarred.mp4 is the file that feeds frame extraction and SfM.",
        "  If the master is PORTRAIT, the camera really was held vertically: that is fine",
        "  for reconstruction and better for tall facades, but there is no honest way to",
        "  fill a landscape screen without either rotating (content lies on its side) or",
        "  cropping the top/bottom off (loses the eaves and the ground).",
        "  If the master is LANDSCAPE, the input was pillarboxed and the bars are now gone.",
    ]
    (out / "prep_report.txt").write_text("\n".join(report) + "\n")
    print("\n" + "\n".join(report))
    print(f"\nnext:  python3 tools/video_intake.py {master} --out {out}/frames --every 0.4")


if __name__ == "__main__":
    main()
