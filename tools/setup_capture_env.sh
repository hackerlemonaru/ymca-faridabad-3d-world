#!/usr/bin/env bash
# Installs the video -> 3D toolchain inside a Codespace.
set -euo pipefail

echo "== apt packages =="
sudo apt-get update -qq
sudo apt-get install -y -qq ffmpeg colmap libgl1 libglib2.0-0

echo "== python =="
python3 -m pip install --quiet --upgrade pip
python3 -m pip install --quiet numpy opencv-python-headless pillow imageio-ffmpeg trimesh

echo "== versions =="
ffmpeg -version | head -1
colmap -h 2>&1 | head -2 || true
python3 -c "import cv2, numpy; print('opencv', cv2.__version__, '| numpy', numpy.__version__)"

echo
echo "Ready.  Run:  bash tools/splat_from_video.sh <video.mp4> <SceneName>"
