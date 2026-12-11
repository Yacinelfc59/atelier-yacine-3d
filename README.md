# Atelier Yacine — Reel 3D « Construit pièce par pièce »

- `scene/` : scène Three.js (verre physique, post-prod, polices locales), pilotée par `window.setTime(t)`.
- `render.mjs` : rendu image par image avec Playwright + ffmpeg.
  - `node render.mjs stills 1,3,5,7,9` → captures 2160×3840 dans `stills/`
  - `node render.mjs video` → `atelier-yacine-construit.mp4` (1080×1920, 30 i/s, H.264 crf 16)
