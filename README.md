# JCBUST YMCA Faridabad — 3D Open-World Sandbox

Web-hosted Three.js reconstruction of J.C. Bose University of Science & Technology, YMCA, Sector 6, Faridabad (20-acre campus + 300 m city context).

## Run

```bash
npm install --legacy-peer-deps
npm run dev      # http://localhost:5173
```

Shared CC0 assets (`../game-assets`, `../map-data`, `../reference-images`) are streamed by the `vite.config.ts` plugin.

## Parts
1. Verified campus, gates, roads, walkable interiors
2. Rigged FPS hands, 9-slot hotbar, grenade + destruction
3. Vehicles, Metro, 300 m city, NPCs
4. 60 FPS optimisation, WebAudio, deployment
