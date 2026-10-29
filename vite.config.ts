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
  const parentDir = path.resolve(import.meta.dirname, '..');

  return {
    name: 'ymca-shared-asset-dirs',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        const top = url.split('/')[1];
        if (!shared.includes(top)) return next();

        const rel = decodeURIComponent(url.slice(1));
        const filePath = path.join(parentDir, rel);
        if (!filePath.startsWith(parentDir) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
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
      for (const dir of shared) {
        const from = path.join(parentDir, dir);
        const to = path.join(outRoot, dir);
        if (!fs.existsSync(from)) continue;
        fs.cpSync(from, to, { recursive: true, force: true, dereference: true });
      }
    }
  };
}

export default defineConfig({
  plugins: [sharedAssetDirs()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    fs: {
      allow: ['/home/user']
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
