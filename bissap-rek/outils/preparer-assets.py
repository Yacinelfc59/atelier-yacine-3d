#!/usr/bin/env python3
"""Prépare les photos et la vidéo de Bissap Rek pour le web.

Lit les originaux dans  assets/  (sans jamais les modifier) et écrit dans  assets/web/ :
  - chaque photo utilisée en WebP optimisé, en plusieurs largeurs (nom-480.webp, nom-960.webp, nom-1600.webp)
    → recadrage léger seulement pour enlever les autocollants / badges Instagram (voir RECADRAGES)
  - le logo en WebP + favicon.png et apple-touch-icon.png
  - etiquette-texture.webp : l'étiquette « dépliée » pour l'envelopper autour de la bouteille 3D
  - nature-flou.webp : fond flou (feuillage vert, lumière dorée) tiré de versement.jpg
  - la vidéo versement.mp4 allégée (H.264, sans son) + une image d'attente WebP
  - manifest.json : la liste de ce qui existe, lue par le site (fichier absent = remplacement élégant)

Usage (depuis le dossier bissap-rek/) :   python3 outils/preparer-assets.py
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT = SRC / "web"

# Photos utilisées par le site → (x0, y0, x1, y1) en pixels de l'original, ou None pour garder tout.
RECADRAGES = {
    "bouteille-falaise": None,
    "bouteille-arbre": (0, 128, None, None),     # enlève le badge « 3/6 » de la story
    "bouteille-table": (0, 0, None, 1232),       # enlève le badge de repartage et l'icône de profil
    "bouteille-1l": (0, 470, None, None),        # enlève l'autocollant « Bouteille 1L / 7,50 € »
    "verre-menthe": None,
    "versement": None,
    "coffret-3x1l": (0, 910, None, None),        # enlève l'autocollant « Coffret événement / 20 € »
    "coffret-3x500": (0, 574, None, None),       # enlève l'autocollant « Coffret 3 bouteilles 500 mL / 13 € »
    "cartes-dentelle": None,
}
WIDTHS = [480, 960, 1600]
EXTS = [".jpg", ".jpeg", ".png", ".webp", ".JPG", ".JPEG", ".PNG"]

# Étiquette : position de l'étiquette sur la bouteille dans etiquette.jpg (recadrée de bouteille-arbre.jpg)
ETIQ = {"x0": 11, "x1": 214, "y0": 6, "y1": 376, "cx": 118, "r": 116}


def find(name):
    for ext in EXTS:
        p = SRC / (name + ext)
        if p.exists():
            return p
    return None


def load(path, mode="RGB"):
    im = ImageOps.exif_transpose(Image.open(path))
    return im.convert(mode)


def save_webp(im, path, quality=80):
    im.save(path, "WEBP", quality=quality, method=6)


def photo(name, crop, manifest):
    src = find(name)
    if not src:
        print(f"  – {name} : absente (le site affichera un remplacement)")
        return
    im = load(src)
    if crop:
        x0, y0, x1, y1 = crop
        im = im.crop((x0, y0, x1 or im.width, y1 or im.height))
    widths = []
    for w in WIDTHS:
        if w > im.width and widths:
            break
        ww = min(w, im.width)
        save_webp(im.resize((ww, round(im.height * ww / im.width)), Image.LANCZOS), OUT / f"{name}-{w}.webp")
        widths.append(w)
    manifest["images"][name] = {"widths": widths, "ratio": round(im.width / im.height, 4)}
    print(f"  ✓ {name} ({im.width}×{im.height}) → {', '.join(map(str, widths))} px")


def logo(manifest):
    src = find("logo")
    if not src:
        print("  – logo : absent (le site utilise le monogramme B dessiné)")
        return
    im = load(src, "RGBA")
    widths = []
    for w in (240, 480):
        ww = min(w, im.width * 2)
        save_webp(im.resize((ww, round(im.height * ww / im.width)), Image.LANCZOS), OUT / f"logo-{w}.webp", quality=92)
        widths.append(w)
    bg = im.getpixel((2, 2))
    sq = ImageOps.pad(im, (max(im.size),) * 2, color=bg)
    sq.resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png", optimize=True)
    sq.convert("RGB").resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)
    manifest["images"]["logo"] = {"widths": widths, "ratio": round(im.width / im.height, 4)}
    print(f"  ✓ logo ({im.width}×{im.height}) + favicon")


def etiquette(manifest):
    """Déplie l'étiquette photographiée sur la bouteille (cylindre) pour en faire une texture 3D."""
    src = find("etiquette")
    if not src:
        print("  – etiquette : absente (étiquette dessinée par le site)")
        return
    import numpy as np
    im = load(src)
    k = 4  # on travaille en ×4 pour un rééchantillonnage doux
    big = np.asarray(im.resize((im.width * k, im.height * k), Image.LANCZOS)).astype(np.float32)
    cx, r = ETIQ["cx"] * k, ETIQ["r"] * k
    y0, y1 = ETIQ["y0"] * k, ETIQ["y1"] * k
    band = big[y0:y1]
    H_lab = band.shape[0]
    W = 2048
    H = round(W * (ETIQ["y1"] - ETIQ["y0"]) / (2 * np.pi * ETIQ["r"]))
    t0 = np.arcsin((ETIQ["x0"] - ETIQ["cx"]) / ETIQ["r"])
    t1 = np.arcsin((ETIQ["x1"] - ETIQ["cx"]) / ETIQ["r"])
    # rouge de fond de l'étiquette (zone unie dans le cadre)
    patch = np.asarray(im.crop((26, 236, 44, 290))).reshape(-1, 3)
    red = np.median(patch, axis=0)
    out = np.empty((H, W, 3), np.float32)
    out[:] = red
    cols = np.arange(W)
    theta = (cols + 0.5) / W * 2 * np.pi - np.pi  # θ = 0 au centre de la texture (face à la caméra)
    inside = (theta >= t0) & (theta <= t1)
    xs = cx + r * np.sin(theta[inside])
    xi = np.clip(xs, 0, big.shape[1] - 2)
    xf = np.floor(xi).astype(int)
    fr = (xi - xf)[None, :, None]
    rows = np.linspace(0, H_lab - 1, H)
    yi = np.floor(rows).astype(int)
    yf = (rows - yi)[:, None, None]
    yi2 = np.clip(yi + 1, 0, H_lab - 1)
    a = band[yi][:, xf] * (1 - fr) + band[yi][:, xf + 1] * fr
    b = band[yi2][:, xf] * (1 - fr) + band[yi2][:, xf + 1] * fr
    samp = a * (1 - yf) + b * yf
    # fondu doux sur les bords de la zone photographiée
    th = theta[inside]
    edge = np.minimum(th - t0, t1 - th) / 0.12
    wgt = np.clip(edge, 0, 1)[None, :, None]
    # les coins sombres (verre de la bouteille visible autour de l'étiquette) sont remplacés par le rouge
    lum = samp @ np.array([0.3, 0.59, 0.11], np.float32)
    dark = np.clip((70 - lum) / 25, 0, 1)
    dark = np.asarray(Image.fromarray((dark * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))) / 255.0
    wgt = wgt * (1 - dark[:, :, None])
    out[:, inside] = samp * wgt + out[:, inside] * (1 - wgt)
    tex = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    tex = tex.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    save_webp(tex, OUT / "etiquette-texture.webp", quality=88)
    save_webp(im, OUT / "etiquette-480.webp", quality=88)
    manifest["images"]["etiquette"] = {"widths": [480], "ratio": round(im.width / im.height, 4),
                                       "texture": "etiquette-texture.webp", "textureRatio": round(W / H, 4),
                                       "rouge": "#%02x%02x%02x" % tuple(int(c) for c in red)}
    print(f"  ✓ etiquette ({im.width}×{im.height}) → texture dépliée {W}×{H}")


def nature(manifest):
    src = find("versement")
    if not src:
        return
    im = load(src)
    small = im.resize((360, round(im.height * 360 / im.width)), Image.LANCZOS)
    small = small.filter(ImageFilter.GaussianBlur(14))
    save_webp(small, OUT / "nature-flou.webp", quality=70)
    manifest["images"]["nature-flou"] = {"file": "nature-flou.webp", "ratio": round(small.width / small.height, 4)}
    print("  ✓ nature-flou (fond flou de la scène « Verse ton bissap »)")


def video(manifest):
    src = SRC / "versement.mp4"
    if not src.exists():
        print("  – versement.mp4 : absente (fond animé à la place)")
        return
    if not shutil.which("ffmpeg"):
        print("  ! ffmpeg introuvable : vidéo non convertie")
        return
    out = OUT / "versement.mp4"
    # recadrage du haut : enlève la flèche « retour » de la story
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(src), "-an",
        "-vf", "crop=iw:ih-66:0:66,scale='min(720,iw)':-2,fps=30", "-c:v", "libx264", "-preset", "slow",
        "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], check=True)
    poster = OUT / "versement-poster.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "9", "-i", str(out), "-frames:v", "1", str(poster)], check=True)
    pim = Image.open(poster).convert("RGB")
    save_webp(pim, OUT / "versement-poster.webp", quality=72)
    poster.unlink()
    manifest["video"] = {"src": "versement.mp4", "poster": "versement-poster.webp",
                         "ratio": round(pim.width / pim.height, 4)}
    print(f"  ✓ vidéo ({pim.width}×{pim.height}, {out.stat().st_size // 1024} Ko)")


def main():
    if OUT.exists():
        for f in OUT.iterdir():
            if f.is_file():
                f.unlink()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"images": {}, "video": None}
    print("Préparation des assets de Bissap Rek :")
    logo(manifest)
    etiquette(manifest)
    for n, crop in RECADRAGES.items():
        photo(n, crop, manifest)
    nature(manifest)
    video(manifest)
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"→ {OUT / 'manifest.json'}")


if __name__ == "__main__":
    sys.exit(main())
