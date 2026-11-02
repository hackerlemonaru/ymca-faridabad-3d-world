# How Big Games Actually Run in a Browser
### And exactly which of those techniques this project should steal

_Written 2026-10-29, after researching the October 2026 GTA V browser port and the wider field._

---

## 1. You were right — and here is precisely what happened

**On 6 October 2026, `playgta5.com` served Grand Theft Auto V inside Chrome.** It went viral
(a post hit ~3.9M views), ran story mode and free roam, and was **taken offline the same day** by
Rockstar / Take-Two.

It was **not** cloud gaming. A detailed teardown found the following:

| Layer | How it worked |
|---|---|
| **Code** | Rockstar's own **RAGE engine + GTA V game code**, compiled with Emscripten to a **63.2 MB `wasm64` module** — 91,026 functions with names still intact, running as **75 threads** on **64-bit shared memory** |
| **Graphics** | **Not rewritten.** The engine still issues Direct3D 11 calls. A GPU worker (`wgpu_worker.js`, 194 KB) **replays those D3D11 commands onto WebGPU**, with **4,919 shaders translated to WGSL** (18 shader packs, ~4.2 MB each) |
| **Files** | The **20.9 GB game folder stayed on the server.** The tab fetched it in **4 KB blocks via HTTP Range requests**, cached in the **Origin Private File System (OPFS)**. A "boot set" of **2,918 files / ~582 MB** was prefetched before play |
| **Memory** | Shared 64-bit heap: **3 GB initial, 16 GB ceiling** (49,152 → 262,144 pages of 64 KB) |
| **Threading** | The engine's `main()` runs **inside a Web Worker**, so it can `Atomics.wait` like a real thread and never yields to the browser event loop |
| **Cost** | ~60 FPS claimed on an M3 Pro (not independently verified). Slower and less stable than native. Higher RAM floor |
| **Legal** | Built from **leaked GTA V source code** (reported, unconfirmed). DMCA'd within hours |

The claim "170 GB → 700 MB" is marketing shorthand. **Nothing was compressed to 700 MB** — the full
21 GB is on the server and streams in on demand.

---

## 2. The five ways a game gets into a browser

This is the part most articles blur. There are five distinct techniques, and they are not
interchangeable.

| # | Technique | How | Examples | Latency | Our relevance |
|---|---|---|---|---|---|
| **1** | **Native WASM port** | Rewrite/compile the engine for the web | `re3` (GTA III & Vice City), `DevilutionX` (Diablo), Quake/Doom WASM ports, playgta5 | Near-native | **This is us.** three.js is already a native browser engine — we skip the hardest part |
| **2** | **Cloud streaming** | Game runs on a remote GPU box, video streamed to you | GeForce NOW, Xbox Cloud Gaming, Amazon Luna | 20–60 ms + network | Not us |
| **3** | **Pixel streaming** | Same as (2) but engine-native (Unreal's) | Unreal Pixel Streaming demos, Ubisoft's browser Assassin's Creed demos | Medium | Not us |
| **4** | **Emulation in WASM** | Emulate the console/CPU in the browser | EmulatorJS, DOSBox-WASM, Internet Archive arcade | Varies | Not us |
| **5** | **Hybrid** | Local engine + remotely streamed assets | playgta5 (arguably), modern web MMOs | Low | **Partly us** — see §3 |

**The thing to internalise:** "many games run in browsers" is true, but almost every headline you see
falls into category 2 — a server does the work and you watch a video. The genuinely *native* browser
games are all **either small, or old, or both** — because they were ports of code someone already had.

**We are in the best position of all five categories**, and it is worth understanding why: we are not
porting anything. We are authoring directly for WebGL2/WebGPU. The hard problem the GTA port had to
solve (getting a 2013 DirectX 11 engine's 4,919 shaders onto WebGPU) simply does not exist for us.

---

## 3. The four techniques worth stealing

### 3.1 Streamed assets with OPFS caching — **steal this, high value**

playgta5 fetched the world in 4 KB HTTP Range requests and cached it in OPFS so the second visit was
instant. Right now our app ships 46 MB of textures and props as one load.

For us → **lazy-load per zone.** Load Gate 1 + Main Avenue on spawn; fetch the hostel compound's
textures only when the player walks within ~80 m of it. Cache in OPFS so a returning player gets zero
texture loading. This is a direct fix for the laggy preview you flagged, and it is the technique that
makes Part 4's 60 FPS target achievable at all.

### 3.2 Two-variant assets — **steal this, high value**

`:100` vs `:50` — the port generated each asset at two quality variants despite the marketing. Both
the base geometry and the textures.

For us → run every texture through `gltf-transform` twice: a **KTX2 full** version and a **KTX2
quarter-res** version, and pick by device + distance. KTX2/Basis is 4–8× smaller in VRAM than a
comparable JPEG-in-memory (a 4096² RGBA is ~67 MB raw → ~8 MB as KTX2). **We currently ship no KTX2
at all** — this is the single biggest easy win.

### 3.3 Off-main-thread workers + SharedArrayBuffer — **steal this, medium value**

The whole engine ran in a worker so it never blocked the UI.

For us → move `SceneOptimizer` (the mesh-merge pass), texture decode and the splat loader into
workers. The merge currently happens on the main thread at startup, which is part of why the first
load feels heavy.

### 3.4 Streaming the *world*, not the *download* — **do NOT steal**

The Range-request apparatus exists because they had 21 GB of someone else's pre-built content they
could not re-author. **We can author.** A 20-acre campus is small. We should not build a virtual file
system to fix a problem we don't have.

---

## 4. What the port actually proves, and what it doesn't

**It proves:**
- wasm64 + SharedArrayBuffer + WebGPU together are enough for a 2013 AAA engine, unchanged.
- D3D11→WebGPU command translation is now practical at scale (4,919 shaders).
- Browsers can hold a multi-gigabyte working set.

**It does not prove:**
- That 60 FPS on a top laptop generalises down to a mid-range Android. It does not.
- Anything about art direction. The port inherited GTA V's artists. **That is the actual lesson:**
  the fidelity in GTA V is authored content, and no rendering technique you bolt on will substitute
  for it.
- That any of this is legally viable. It lasted hours.

**Which is exactly why tomorrow matters.** The gap between our build and GTA V is not the renderer —
it is that their world is full of specific, measured, art-directed detail and ours has, until now,
been reconstructed from satellite crops and my reading of screenshots. Your photos change the class
of the problem we are solving.

---

## 5. Honest benchmark for where we are

| | GTA V browser port | Our build (today) |
|---|---|---|
| Engine | RAGE (2013, D3D11) recompiled | three.js (native web, WebGL2) |
| Code size | 63 MB wasm | ~430 KB JS |
| Asset delivery | 21 GB range-streamed + OPFS | 46 MB, single load |
| Textures | DXT/BC compressed | JPEG, uncompressed at runtime |
| LOD | authored per asset | none |
| Occlusion culling | engine-level | frustum only |
| Draw calls | thousands, engine-managed | 739 (after merge pass) |
| Threads | 75 | 1 (main) |
| Art | 5 years, 1,000 people | procedural, one person |

We do not close a gap that size by switching renderers. We close it **by replacing guesswork with
measurements**, and then by LOD + KTX2 + zone streaming, which are all Part 4 work we've already
planned.

---

## Sources

GTA V port technical teardown (wasm64, 63 MB, 75 threads, D3D11→WebGPU, OPFS, Range requests, boot set):
[1](https://ai.thesatyajit.com/articles/gta5-in-the-browser) [2](https://onlinegta5.com/gta-v-webassembly/) ·
Launch, viral spread and takedown:
[3](https://www.tweaktown.com/news/113929/gta-v-was-briefly-playable-in-a-web-browser-and-it-reportedly-ran-smoothly-but-its-now-been-taken-down/index.html) [4](https://recompiledgames.com/gta-5-recompiled/) [5](https://www.talkesport.com/news/gaming/gta-5/play-gta-5-in-browser-playgta5-shut-down/) ·
Leaked-source claim:
[6](https://businessupturn.com/technology/gta-v-is-suddenly-running-inside-chrome-viral-browser-port-shrinks-a-170gb-game-to-around-700mb-but-it-may-not-survive-for-long/) ·
Three.js WebGPU / KTX2 / LOD guidance:
[7](https://www.utsubo.com/blog/threejs-best-practices-100-tips) [8](https://www.abratabia.com/threejs/)
