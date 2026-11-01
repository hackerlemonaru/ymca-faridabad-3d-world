# Workspace limits, and where the game actually lives now

## The numbers (measured, 2026-11-01)

The workspace snapshot is a **best-effort cap of roughly 128 MB / 10,000 files**. Past it,
files stop persisting — not with an error, just silently. That is the "it isn't saving
more files" symptom.

What was inside `/home/user` before this pass:

| item | size | counts toward the cap? |
|---|---|---|
| `.git` | 66 MB | **yes** |
| `game-assets/` (PBR maps, HDRIs, .glb props) | 46 MB | **yes** |
| `reference-images/` (incl. your 14 review screenshots) | 16 MB | **yes** |
| `video-analysis/` (360-walk stills + sheets) | 3.8 MB | **yes** |
| `media/` | 3 MB | **yes** |
| `node_modules/` | 151 MB | no — excluded |
| `dist/` | 52 MB | no — excluded |
| `~/.cache`, `~/.npm`, `~/.local` | ~800 MB | no — excluded |

So the total on disk was ~450 MB while ~135 MB was actually being snapshotted. The
excluded directories are free, which is the lever everything below pulls.

## What was done

1. **Assets offloaded, not deleted.** `game-assets/` and `reference-images/` moved to
   `/tmp/ymca-assets/` with symlinks left in the repo, and the tracked paths marked
   `git update-index --skip-worktree` so the tree still reports clean.
   `bash tools/assets_pull.sh` restores them from /tmp, from git, or from the HF bucket.
   `bash tools/assets_offload.sh` moves them out again.
2. **They are still fully tracked in git and mirrored on HF** (`crazylemonade/storage`,
   304 files / 71.5 MB, indexed in `media/REMOTE_MANIFEST.txt`), so nothing is lost and a
   fresh clone still contains them.
3. **`dist/` no longer ships 16 MB of unused reference photos** — only the one image the
   app actually loads (the campus map board) survives the build. `vite.config.ts` prunes
   the rest in `closeBundle`.
4. **`git gc --prune=now`** — 68 MB → 66 MB.

Result: **~83 MB counting toward the cap** (66 MB of it history), from ~135 MB. Working
tree excluding `.git` is now 15 MB.

## Why `.git` is 66 MB, and the options

Every commit since the first one contains the 46 MB asset library, so history carries it
forever. Three ways forward, cheapest risk first:

* **Leave it (chosen).** 83 MB fits inside the cap with room to spare. No history rewrite,
  no force push, and a clone is complete.
* **`git filter-repo` to purge `game-assets/` and stills from history** — `.git` would drop
  to roughly 8 MB. Cost: rewritten commit hashes, a force push, and the repo alone would
  no longer rebuild — it would depend on the HF bucket. Worth doing only if the cap
  becomes a problem again.
* **Shallow clone in the workspace** (`--depth=1`) with the full history kept as a bundle
  on HF. Saves the 66 MB but means no local history, which has already bitten us once
  (see below).

## The sandbox-reset lesson

The snapshot restored an **older `.git`** while the working tree kept every change, so
local `HEAD` went backwards to `950bfa1` while GitHub was three commits ahead. Nothing was
lost only because the working tree survived and the pushes had landed. Two consequences:

* **GitHub is the source of truth.** Push after every change, not at the end of a session.
* Anything in `~/.local` (which includes the Colab keyring) does not survive. The login
  helper now copies its token file to `~/.secrets.d/`, which does.

## Hosting

**The game is live at**
`https://crazylemonade-ymca-3d-world.static.hf.space/index.html`

That is a Hugging Face **static Space** (`crazylemonade/ymca-3d-world`): files are served
straight from the repo by HF's CDN, so there is no container, no build step and no cold
start, and it keeps working when this sandbox is asleep. The full 52 MB build is there.

Notes that cost time to discover:

* The `.static.` in the host is required. `crazylemonade-ymca-3d-world.hf.space` returns
  404 for a static-SDK Space; only `…-….static.hf.space` serves files.
* A freshly created Space's template `index.html` can land **after** the first upload, so
  always re-upload `index.html` and verify the size, or you ship "My static Space".
* Static Spaces cannot be restarted (`Can't restart a static Space`) — a new commit is the
  deploy.
* `bash tools/hf_space_deploy.sh` does build → upload → verify and prints the HTTP status.

### Custom domain

Two ways, both fine:

* **Cloudflare Worker (or a redirect rule) proxying the Space** — needs a Cloudflare API
  token for your zone; that is the one thing I cannot do without credentials. A Worker
  with a `fetch` passthrough plus cache rules gets you `game.yourdomain.com` served by
  HF's CDN.
* **Cloudflare Tunnel to this sandbox's dev server** (`npm run dev` on 0.0.0.0:5173`) —
  works right now, gives live editing on your domain, but dies with the sandbox.
  Good for reviewing changes, wrong for a permanent link.

Practical split: tunnel for the "look at my change right now" case, the Space for the
permanent play URL.

## Codespaces as the fallback compute

There is no GPU in this sandbox and Colab free tier is fragile. `.devcontainer/devcontainer.json`
already describes an 8-core / 32 GB / 64 GB-storage Codespace, and the free allowance is
120 core-hours a month — i.e. 15 hours at 8 cores. That box can run Playwright with a real
software rasteriser at several times this sandbox's speed, Blender bakes, or COLMAP. Stop
it when done; it burns 8 core-hours per hour.
