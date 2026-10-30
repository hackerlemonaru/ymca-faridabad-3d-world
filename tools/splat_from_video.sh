#!/usr/bin/env bash
# video -> sharp frames -> COLMAP/GLOMAP camera solve -> (GPU training elsewhere)
#
# Usage: bash tools/splat_from_video.sh ~/gate1.mp4 Gate1 [seconds-per-frame]
set -euo pipefail

SRC="${1:?usage: splat_from_video.sh <video.mp4> <SceneName> [every_seconds]}"
NAME="${2:?usage: splat_from_video.sh <video.mp4> <SceneName> [every_seconds]}"
EVERY="${3:-0.4}"
WORK="work/${NAME}"

mkdir -p "$WORK"

echo "== 1. probe =="
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,r_frame_rate,nb_frames,duration \
  -of default=noprint_wrappers=1 "$SRC" | tee "$WORK/probe.txt"

echo
echo "== 2. extract sharp frames (3x oversample, Laplacian focus score) =="
python3 tools/video_intake.py "$SRC" --out "$WORK" --every "$EVERY"

echo
echo "== 3. COLMAP: features =="
colmap feature_extractor \
  --database_path "$WORK/db.db" \
  --image_path "$WORK/frames" \
  --ImageReader.single_camera 1 \
  --ImageReader.camera_model OPENCV \
  --SiftExtraction.use_gpu 0

echo
echo "== 4. COLMAP: sequential matching (video = temporally ordered, so this is correct) =="
colmap sequential_matcher \
  --database_path "$WORK/db.db" \
  --SequentialMatching.overlap 15 \
  --SequentialMatching.loop_detection 1 \
  --SiftMatching.use_gpu 0

echo
echo "== 5. camera solve =="
if command -v glomap >/dev/null 2>&1; then
  echo "using GLOMAP (global SfM — much better for video loops)"
  glomap mapper --database_path "$WORK/db.db" --image_path "$WORK/frames" --output_path "$WORK/sparse"
else
  echo "GLOMAP not found, falling back to COLMAP incremental mapper"
  colmap mapper --database_path "$WORK/db.db" --image_path "$WORK/frames" --output_path "$WORK/sparse"
fi

REGISTERED=$(colmap model_analyzer --path "$WORK/sparse/0" 2>/dev/null | grep -oE "Registered images: [0-9]+" || true)
TOTAL=$(ls "$WORK/frames" | wc -l)
echo
echo "== done =="
echo "frames extracted : $TOTAL"
echo "$REGISTERED"
echo "sparse model     : $WORK/sparse/0"
echo
echo "NEXT: training needs a GPU (Codespaces has none)."
echo "  Option A - Kaggle (30 GPU-hrs/week free): upload $WORK/sparse + frames, train with gsplat or Brush."
echo "  Option B - Brush locally: brush $WORK/sparse/0 $WORK/frames out.ply"
echo "  Then upload the .ply/.spz to the HF dataset and tell me the path."
