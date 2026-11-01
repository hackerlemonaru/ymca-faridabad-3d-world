# media/

Bulk analysis media lives on Hugging Face, not in the repo. See
`REMOTE_MANIFEST.txt` for every remote file and its size, and
`docs/VIDEO_ANALYSIS_LOG.md` for what each one was used for.

```bash
python3 tools/hf_media_sync.py list                 # what is remote
python3 tools/hf_media_sync.py pull video-analysis  # fetch a set back
python3 tools/hf_media_sync.py push                 # upload local analysis media
python3 tools/hf_media_sync.py index                # rebuild the manifest
```

The repo keeps only the handful of stills the docs actually reference inline.


## Reference images from the reviews

Screenshots the user sent while reviewing the build are kept in
`reference-images/uploads-2026-10-31/` in the repo, and mirrored to the bucket at
`media/reference-images/uploads-2026-10-31/`. They are not loaded by the app; they are the
evidence behind specific fixes — e.g. `image-14.png` is the frame that showed the
entrance ramps curving the wrong way, and `image-7.png` is the aerial with the black
z-fighting blotches circled.

They were copied out of `/home/user/uploads/` and that directory was emptied, because it
sits inside the workspace and was the single largest non-code item after `game-assets`.
