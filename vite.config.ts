import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The 71 MB CC0 asset library (game-assets), the verified campus map data and the
 * reference photos all live one directory above the Vite project root
 * (/home/user/game-assets, /home/user/map-data, /home/user/reference-images).
 *
 * This plugin serves those three folders directly at /game-assets, /map-data and
 * /reference-images in dev + preview, and copies them into dist/ on production build,
 * so the browser can load every PBR map, HDRI, .gltf prop and the campus map board
 * without duplicating 71 MB inside the project folder.
 */
function sharedAssetDirs(): Plugin {
  const shared = ['game-assets', 'map-data', 'reference-images'];
  const projectDir = import.meta.dirname;
  const parentDir = path.resolve(projectDir, '..');

  /**
   * Assets resolve against the project folder first (so the repo is fully
   * self-contained and can be cloned and run anywhere), then fall back to the
   * sibling folder used by the authoring workspace.
   */
  const roots = [projectDir, parentDir];
  const resolveAsset = (rel: string): string | null => {
    for (const root of roots) {
      const p = path.join(root, rel);
      if (p.startsWith(root) && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    }
    return null;
  };

  return {
    name: 'ymca-shared-asset-dirs',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        const top = url.split('/')[1];
        if (!shared.includes(top)) return next();

        const rel = decodeURIComponent(url.slice(1));
        const filePath = resolveAsset(rel);
        if (!filePath) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const mime: Record<string, string> = {
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.png': 'image/png',
          '.webp': 'image/webp',
          '.hdr': 'image/vnd.radiance',
          '.gltf': 'model/gltf+json',
          '.glb': 'model/gltf-binary',
          '.bin': 'application/octet-stream',
          '.json': 'application/json'
        };
        res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('Access-Control-Allow-Origin', '*');
        fs.createReadStream(filePath).pipe(res);
      });
    },
    closeBundle() {
      // Mirror the shared folders into dist/ so `vite preview` works standalone too.
      const outRoot = path.resolve(import.meta.dirname, 'dist');
      // MERGE every root, don't take the first one that exists. With `break`, a repo
      // that had a stale `game-assets/` (characters + props only) shadowed the authoring
      // workspace's `game-assets/` and `textures_pbr/` never reached dist/ — which is why
      // the PBR pass never showed up in a render or on the live site. Parent first, project
      // last, so the repo copy always wins on a name clash.
      for (const dir of shared) {
        const to = path.join(outRoot, dir);
        for (const root of [...roots].reverse()) {
          const from = path.join(root, dir);
          if (!fs.existsSync(from)) continue;
          fs.cpSync(from, to, { recursive: true, force: true, dereference: true });
        }
      }

      // Only ONE reference photo is actually loaded by the app (the physical campus map
      // board on the map kiosk). Shipping the whole 16 MB reference folder into dist made
      // every deploy 16 MB heavier for nothing, so the rest is pruned here. Everything
      // pruned is still in the repo and on the HF bucket.
      const keep = new Set(['01_gates_and_300m_outside/02_official_physical_campus_map_board.jpg']);
      const refRoot = path.join(outRoot, 'reference-images');
      if (fs.existsSync(refRoot)) {
        const walk = (d: string): void => {
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const full = path.join(d, e.name);
            if (e.isDirectory()) {
              walk(full);
              if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
            } else if (!keep.has(path.relative(refRoot, full).split(path.sep).join('/'))) {
              fs.unlinkSync(full);
            }
          }
        };
        walk(refRoot);
      }
    }
  };
}

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Vite rejects unknown Host headers to stop DNS-rebinding attacks, so a tunnel
    // hostname gets "Blocked request". These are the hosts this project is served on.
    allowedHosts: ['.trycloudflare.com', '.aryandevv.space', 'localhost', '127.0.0.1'],
    // HMR needs to know the public name it is being reached on, otherwise the websocket
    // points at localhost:5173 and live reload silently never fires through the tunnel.
    hmr: process.env.VITE_HMR_HOST
      ? { host: process.env.VITE_HMR_HOST, protocol: 'wss', clientPort: 443 }
      : undefined,
  },
  plugins: [sharedAssetDirs()],
  // Stamped into the HUD so a running build is always identifiable — see the note in
  // src/main.ts. Derived from the git SHA plus the build clock.
  define: {
    __BUILD_ID__: JSON.stringify(
      (process.env.GITHUB_SHA || 'local').slice(0, 7) + '-' + new Date().toISOString().slice(5, 16).replace(/[-:T]/g, '')
    )
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    fs: {
      allow: [import.meta.dirname, path.resolve(import.meta.dirname, '..')]
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500
  }
});
