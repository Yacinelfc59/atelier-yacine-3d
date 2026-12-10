# atelier-yacine-3d

Pages 3D et vidéos d'Atelier Yacine (création de sites pour commerçants et artisans à Dunkerque).

| Dossier | Contenu |
| --- | --- |
| `index.html` | Démo 3D Atelier Yacine (25 s) |
| `motion/` | Motion reel 22 s (Three.js + GSAP) |
| `montre/` | Montre squelette (20 s) |
| `site/` | Site vitrine 3D immersif, piloté par une timeline de 24,4 s (`window.setTime(t)`) |
| `reel/` | Reel Instagram 1080×1920 : `reel.html` (MacBook 3D filmé au téléphone), `reel.mp4`, `cover.jpg` ; ancienne version iMac : `reel-imac.*`, `cover-imac.jpg` |
| `captures/` | Captures 1440×900 des sites montrés dans le carrousel |

## Refaire la vidéo du Reel

Il faut Node, Playwright (Chromium) et ffmpeg.

```bash
node reel/render.js stills 1,4,7,11,16,19 /tmp/controle   # 6 images de contrôle
node reel/render.js video reel/reel.mp4                    # vidéo complète (732 images, 30 i/s)
```

Les captures `captures/novara.jpg` et `captures/bougie.jpg` viennent de captures d'écran de téléphone : l'écran du site est recadré (barres du téléphone enlevées) et posé au centre d'une image 1440×900, sur un fond flou de la même capture. Si une capture manque, la carte affiche un dégradé avec le nom du projet.
