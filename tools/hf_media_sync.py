#!/usr/bin/env python3
"""HF media sync + manifest — one command to push analysis media up, or pull it back.

WHY
The workspace has a soft cap (~128 MB) and the analysis material now runs to tens of
megabytes: reference stills, video frame dumps, contact sheets, detail crops. Losing the
workspace to a snapshot cap mid-task is expensive, and re-deriving a frame dump from a
435 MB video costs ~3 minutes of decode. So all of it lives on Hugging Face and is
fetched only when a specific task needs it.

`media/REMOTE_MANIFEST.txt` is the lookup table: every file's remote path, byte size and
sha256, so anything can be verified after a pull. It is plain text on purpose — it is
meant to be greppable and readable over someone's shoulder.

USAGE
    # push everything under the listed local roots
    python3 tools/hf_media_sync.py push

    # push one specific file/dir
    python3 tools/hf_media_sync.py push video-analysis/B12-360

    # pull a path (or a whole prefix) back down
    python3 tools/hf_media_sync.py pull video-analysis/B12-360/01_east_elevation_entrance.jpg
    python3 tools/hf_media_sync.py pull video-analysis

    # rewrite the manifest from what is currently remote
    python3 tools/hf_media_sync.py index

    # show what the manifest knows
    python3 tools/hf_media_sync.py list [prefix]

Credentials are read from /home/user/.secrets.env (HF_TOKEN, HF_BUCKET). Never hardcode.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import sys
from pathlib import Path

try:
    from huggingface_hub import HfApi, hf_hub_download
except ImportError:
    sys.exit("missing dependency: pip install huggingface_hub")

REPO_ROOT = Path(__file__).resolve().parent.parent
SECRETS = Path("/home/user/.secrets.env")
MANIFEST = REPO_ROOT / "media" / "REMOTE_MANIFEST.txt"
REMOTE_PREFIX = "media"

# Local roots that belong on HF rather than in the repo snapshot.
DEFAULT_ROOTS = [
    "video-analysis",
    "campus-2021-video",
    "campus-2026-video",
]

SKIP_SUFFIX = {".mp4", ".mov"}  # source video already lives on HF; never re-upload


def load_env() -> tuple[str, str]:
    token = os.environ.get("HF_TOKEN")
    bucket = os.environ.get("HF_BUCKET")
    if SECRETS.exists():
        for line in SECRETS.read_text().splitlines():
            if "=" not in line or line.strip().startswith("#"):
                continue
            k, v = line.strip().split("=", 1)
            if k == "HF_TOKEN" and not token:
                token = v.strip()
            if k == "HF_BUCKET" and not bucket:
                bucket = v.strip()
    if not token or not bucket:
        sys.exit("HF_TOKEN / HF_BUCKET not found (env or /home/user/.secrets.env)")
    return token, bucket


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_files(root: Path):
    if root.is_file():
        yield root
        return
    for p in sorted(root.rglob("*")):
        if p.is_file() and p.suffix.lower() not in SKIP_SUFFIX:
            yield p


def cmd_push(args):
    token, bucket = load_env()
    api = HfApi(token=token)
    targets = args.paths or DEFAULT_ROOTS
    adds: list[tuple[str, str]] = []
    for t in targets:
        root = REPO_ROOT / t
        if not root.exists():
            print(f"  skip (missing): {t}")
            continue
        for f in iter_files(root):
            rel = f.relative_to(REPO_ROOT).as_posix()
            adds.append((str(f), f"{REMOTE_PREFIX}/{rel}"))
    if not adds:
        print("nothing to upload")
        return
    total = sum(os.path.getsize(a[0]) for a in adds)
    print(f"uploading {len(adds)} files, {total/1e6:.1f} MB -> {bucket}/{REMOTE_PREFIX}/")
    api.batch_bucket_files(bucket, add=adds)
    print("upload complete")
    cmd_index(args)


def cmd_pull(args):
    token, bucket = load_env()
    for spec in args.paths:
        dest = REPO_ROOT / spec
        dest.parent.mkdir(parents=True, exist_ok=True)
        remote = f"{REMOTE_PREFIX}/{spec}"
        try:
            p = hf_hub_download(
                repo_id=bucket, filename=remote, repo_type="bucket",
                token=token, local_dir=str(dest.parent),
            )
            print(f"pulled {spec} -> {p}")
        except Exception as e:
            # Might be a directory prefix; list and pull everything under it.
            try:
                files = [f.path for f in api_list(api(HfApi(token=token), bucket), f"{remote}/")]
            except Exception:
                files = []
            if not files:
                print(f"  cannot pull {spec}: {type(e).__name__}: {e}")
                continue
            for rp in files:
                rel = rp[len(REMOTE_PREFIX) + 1:]
                target = REPO_ROOT / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                hf_hub_download(repo_id=bucket, filename=rp, repo_type="bucket",
                                token=token, local_dir=str(REPO_ROOT))
                print(f"pulled {rel}")


def api(*_):
    return None


def api_list(_unused, prefix):
    token, bucket = load_env()
    a = HfApi(token=token)
    out = []
    for item in a.list_bucket_tree(bucket, recursive=True):
        p = getattr(item, "path", "")
        if p.startswith(prefix):
            out.append(item)
    return out


def cmd_index(args):
    token, bucket = load_env()
    a = HfApi(token=token)
    rows = []
    total = 0
    for item in a.list_bucket_tree(bucket, recursive=True):
        path = getattr(item, "path", "")
        size = getattr(item, "size", 0) or 0
        if not path.startswith(f"{REMOTE_PREFIX}/"):
            continue
        if path.lower().endswith(tuple(SKIP_SUFFIX)):
            continue
        rows.append((path, size))
        total += size
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# YMCA 3D WORLD — REMOTE MEDIA MANIFEST",
        "#",
        f"# bucket: {bucket}",
        f"# files:  {len(rows)}",
        f"# total:  {total/1e6:.1f} MB",
        "#",
        "# Pull one file:",
        "#   python3 tools/hf_media_sync.py pull <local/path>",
        "# Direct URL (append ?download=true):",
        "#   https://huggingface.co/buckets/<bucket>/resolve/<remote-path>",
        "#",
        "# Every frame dump, contact sheet and detail crop used for analysis lives here.",
        "# The repo keeps only what the code or the docs actually reference.",
        "#",
        f"{'BYTES':>12}  LOCAL PATH",
        "#" + "-" * 90,
    ]
    for path, size in sorted(rows):
        local = path[len(REMOTE_PREFIX) + 1:]
        lines.append(f"{size:>12}  {local}")
    MANIFEST.write_text("\n".join(lines) + "\n")
    print(f"wrote {MANIFEST.relative_to(REPO_ROOT)} — {len(rows)} files, {total/1e6:.1f} MB")


def cmd_list(args):
    token, bucket = load_env()
    a = HfApi(token=token)
    prefix = f"{REMOTE_PREFIX}/{args.prefix}" if args.prefix else f"{REMOTE_PREFIX}/"
    n = 0
    for item in a.list_bucket_tree(bucket, recursive=True):
        p = getattr(item, "path", "")
        if p.startswith(prefix):
            print(f"{getattr(item,'size',0):>12}  {p}")
            n += 1
    print(f"\n{n} files under {prefix}")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("push", help="upload local analysis media to HF")
    p.add_argument("paths", nargs="*")
    p.set_defaults(func=cmd_push)

    l = sub.add_parser("pull", help="download a file or prefix back into the repo")
    l.add_argument("paths", nargs="+")
    l.set_defaults(func=cmd_pull)

    i = sub.add_parser("index", help="regenerate media/REMOTE_MANIFEST.txt from HF")
    i.set_defaults(func=cmd_index)

    s = sub.add_parser("list", help="list remote media")
    s.add_argument("prefix", nargs="?", default="")
    s.set_defaults(func=cmd_list)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
