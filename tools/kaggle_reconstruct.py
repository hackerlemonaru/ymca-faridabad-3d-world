"""
YMCA campus — GPU reconstruction job.

Runs on Kaggle (30 GPU-hours/week free) or Colab. Takes the frames that
`tools/video_prep.py` + `tools/video_intake.py` produced and returns something we can
actually put in the game.

Two outputs, in increasing ambition:

  A. CAMERA SOLVE + SPARSE POINT CLOUD  (COLMAP / GLOMAP)
     Gives us the camera path and a measured point cloud. Cheap, fast, and it validates
     the footage before we spend GPU time on anything else. If this registers <60% of the
     frames, the capture is not good enough and we re-shoot — better to know in 5 minutes.

  B. GAUSSIAN SPLAT                        (gsplat / Brush)
     The photoreal layer. Needs a working camera solve first.

Setup on Kaggle:
    !apt-get -qq install -y colmap
    !pip install -q numpy opencv-python-headless plyfile

Then run this file with the frames folder as input. Keep the notebook's GPU accelerator on.

NOTE ON SCALE: SfM reconstructs up to scale only. If an A4 sheet or tape measure appears in
any frame, tell me the frame name and I will solve the metric scale from it. Otherwise the
model is shape-correct and size-unknown.
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


def sh(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    print("$", " ".join(str(c) for c in cmd))
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode != 0:
        print(r.stdout[-2000:])
        print(r.stderr[-2000:])
    return r


def solve_cameras(frames: Path, work: Path) -> dict:
    """COLMAP feature extraction, sequential matching, then GLOMAP (or incremental)."""
    work.mkdir(parents=True, exist_ok=True)
    db = work / "db.db"
    sparse = work / "sparse"
    sparse.mkdir(exist_ok=True)

    gpu = "1" if shutil.which("nvidia-smi") else "0"
    if gpu == "1":
        print("CUDA GPU present -> using it for feature extraction/matching")

    sh([
        "colmap", "feature_extractor",
        "--database_path", db,
        "--image_path", frames,
        "--ImageReader.single_camera", "1",
        "--ImageReader.camera_model", "OPENCV",
        f"--SiftExtraction.use_gpu", gpu,
    ])

    # Sequential matching is the correct choice for video: frames are temporally ordered,
    # so neighbours are the right pairs. Loop detection catches the moments you turned back.
    sh([
        "colmap", "sequential_matcher",
        "--database_path", db,
        "--SequentialMatching.overlap", "15",
        "--SequentialMatching.loop_detection", "1",
        f"--SiftMatching.use_gpu", gpu,
    ])

    if shutil.which("glomap"):
        print("== GLOMAP (global SfM, much better for video loops) ==")
        r = sh(["glomap", "mapper", "--database_path", db, "--image_path", frames, "--output_path", sparse])
    else:
        print("== GLOMAP not found, using COLMAP incremental mapper ==")
        r = sh(["colmap", "mapper", "--database_path", db, "--image_path", frames, "--output_path", sparse])

    result = {"ok": r.returncode == 0, "sparse": str(sparse / "0")}

    if (sparse / "0").exists():
        a = sh(["colmap", "model_analyzer", "--path", sparse / "0"])
        result["analyzer"] = a.stdout
        for line in a.stdout.splitlines():
            if "Registered images" in line or "Points" in line:
                print("   ", line.strip())

    total = len(list(frames.glob("*")))
    result["frames"] = total
    return result


def report(res: dict) -> None:
    print("\n" + "=" * 60)
    reg = None
    for line in res.get("analyzer", "").splitlines():
        if "Registered images" in line:
            try:
                reg = int(line.split(":")[1].strip())
            except Exception:
                pass
    total = res.get("frames") or 1
    if reg is not None:
        pct = reg / total * 100
        print(f"registered {reg}/{total} frames ({pct:.0f}%)")
        if pct >= 85:
            print("VERDICT: excellent — proceed to splat training.")
        elif pct >= 60:
            print("VERDICT: workable — train and inspect. If holes appear, re-shoot that section.")
        else:
            print("VERDICT: insufficient — the capture is too fast, too blurry or too featureless.")
            print("         Re-shoot at one step per second with 80-90% frame overlap.")
    print("=" * 60)


if __name__ == "__main__":
    frames = Path(sys.argv[1] if len(sys.argv) > 1 else "frames")
    work = Path(sys.argv[2] if len(sys.argv) > 2 else "work/solve")
    if not frames.is_dir():
        sys.exit(f"no frames dir at {frames}")

    n = len(list(frames.glob("*")))
    print(f"{n} frames in {frames}")

    res = solve_cameras(frames, work)
    (work / "solve_result.json").write_text(json.dumps(res, indent=2))
    report(res)

    print("\nNEXT:")
    print("  sparse model :", res.get("sparse"))
    print("  To train a splat:  pip install gsplat   (or use Brush)")
    print("  Then upload the .ply/.spz to the HF bucket and tell me the path.")
