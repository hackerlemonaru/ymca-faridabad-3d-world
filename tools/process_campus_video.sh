#!/usr/bin/env bash
# One command: campus walkthrough video -> analysis-ready frame set.
#
#   bash tools/process_campus_video.sh ~/Downloads/campus.mp4 [segment_seconds]
#
# Does, in order:
#   1. prep      de-bar / rotation-report / CRF 16 master
#   2. intake    over-sample -> sharpest frame per bucket, contact sheet, manifest
#   3. segment   splits the walk into time buckets so each can be identified and
#                sent to vision separately (a 15 minute walk is many buildings)
#   4. summary   one report listing what to look at
#
# Nothing here needs a GPU. Run it anywhere; keep the output folders.

set -euo pipefail

SRC="${1:?usage: process_campus_video.sh <video> [segment_seconds]}"
SEG="${2:-90}"
NAME="$(basename "${SRC%.*}")"
OUT="work/${NAME}"

mkdir -p "$OUT"

echo "=============================================================="
echo " 1. PREP  (bars, rotation, quality master)"
echo "=============================================================="
python3 tools/video_prep.py "$SRC" --out "$OUT/prep" --rotate-for-review

MASTER="$OUT/prep/master_debarred.mp4"
[ -f "$MASTER" ] || MASTER="$SRC"

echo
echo "=============================================================="
echo " 2. INTAKE  (sharp-frame selection)"
echo "=============================================================="
python3 tools/video_intake.py "$MASTER" --out "$OUT/intake" --every 0.5

echo
echo "=============================================================="
echo " 3. SEGMENT  (${SEG}s buckets, one per building-ish)"
echo "=============================================================="
python3 - "$MASTER" "$OUT" "$SEG" <<'PY'
import sys, subprocess, json, pathlib
src, out, seg = sys.argv[1], pathlib.Path(sys.argv[2]), float(sys.argv[3])
import imageio_ffmpeg
exe = imageio_ffmpeg.get_ffmpeg_exe()

import cv2
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
total = cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0
cap.release()
duration = total / fps if fps else 0
n = -(-int(duration) // int(seg))

segs = out / "segments"
segs.mkdir(parents=True, exist_ok=True)
rows = []
for i in range(n):
    t0 = i * seg
    dst = segs / f"seg{i:02d}_{int(t0)//60:02d}m{int(t0)%60:02d}s.jpg"
    # one representative mid-segment frame, sharpened pick handled by intake
    subprocess.run([exe, "-hide_banner", "-loglevel", "error", "-y",
                    "-ss", str(t0 + seg/2), "-i", src, "-frames:v", "1", "-q:v", "2", str(dst)],
                   check=False)
    rows.append({"segment": i, "start_s": t0, "end_s": min(t0+seg, duration), "thumb": dst.name})

(out / "segments.json").write_text(json.dumps(rows, indent=2))
print(f"duration {duration:.0f}s -> {n} segments of {seg:.0f}s")
for r in rows:
    print(f"  seg{r['segment']:02d}  {r['start_s']:6.0f}s - {r['end_s']:6.0f}s   {r['thumb']}")
PY

echo
echo "=============================================================="
echo " 4. SUMMARY"
echo "=============================================================="
cat > "$OUT/README.txt" <<EOF
Campus walkthrough processed
============================
source        $SRC
prep          $OUT/prep/prep_report.txt
frames        $OUT/intake/frames/        (\$(ls "$OUT/intake/frames" | wc -l) files)
contact sheet $OUT/intake/contact_sheet.jpg
manifest      $OUT/intake/manifest.csv
segments      $OUT/segments/ + segments.json   (\$(ls "$OUT/segments" | wc -l) files)

NEXT
 1. Open contact_sheet.jpg and segments/ - identify which building each segment is.
    Fill this into capture-manifest.csv.
 2. For each building segment, ask Gemini vision: storeys, window rhythm, band
    heights, brick colour, signage text, ground surface.
 3. For reconstruction: take the frames for ONE building and run the camera solve.
    Do not try to reconstruct a 15 minute walk in one go - split it.
EOF
sed -i "s/\\\$(ls "\$OUT\/intake\/frames" | wc -l)/$(ls "$OUT/intake/frames" 2>/dev/null | wc -l)/" "$OUT/README.txt" || true

cat "$OUT/README.txt"
echo
echo "Done. Everything is under $OUT/"
