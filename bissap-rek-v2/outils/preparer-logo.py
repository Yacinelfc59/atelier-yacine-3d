"""Prépare le logo de Bissap Rek à partir des fichiers de son site (bissaprek.com).

Sources (copiées telles quelles depuis le site actuel) :
  assets/logo-bissaprek-original.png  : logo complet de l'en-tête (img/navlogo.png),
                                        blanc sur fond transparent.
  assets/icone-bissaprek-original.jpg : favicon du site (img/icone.ico, une image JPEG),
                                        pictogramme en couleurs sur fond crème rosé.

Le logo n'est ni redessiné ni déformé. Seule une version crème du logo blanc est
créée, pour les fonds rouges ou sombres (couleur du texte du site actuel, #F2E6D8).

Lancer depuis bissap-rek-v2/ :  python3 outils/preparer-logo.py
"""
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
SOURCE = RACINE / "assets"
SORTIE = RACINE / "assets" / "web"
CREME = (0xF2, 0xE6, 0xD8)


def logo_creme():
    logo = Image.open(SOURCE / "logo-bissaprek-original.png").convert("RGBA")
    # Recadrage sur le dessin : le fichier contient de grandes marges vides et des
    # pixels presque invisibles (opacité < 3 %) qu'on ignore pour trouver le cadre.
    g, h, d, b = logo.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    marge = 6
    logo = logo.crop((max(g - marge, 0), max(h - marge, 0), min(d + marge, logo.width), min(b + marge, logo.height)))
    alpha = logo.getchannel("A")
    creme = Image.new("RGBA", logo.size, CREME + (255,))
    creme.putalpha(alpha)
    for largeur in (480, 960):
        hauteur = round(creme.height * largeur / creme.width)
        version = creme.resize((largeur, hauteur), Image.LANCZOS)
        version.save(SORTIE / f"logo-creme-{largeur}.webp", "WEBP", quality=92, method=6)
        print(f"logo-creme-{largeur}.webp {largeur}×{hauteur}")
    grand = creme.resize((960, round(creme.height * 960 / creme.width)), Image.LANCZOS)
    grand.save(SORTIE / "logo-creme.png", optimize=True)
    print("logo-creme.png", grand.size)
    return creme


def icones():
    icone = Image.open(SOURCE / "icone-bissaprek-original.jpg").convert("RGB")
    fond = icone.getpixel((2, 2))
    cote = max(icone.size)
    carre = Image.new("RGB", (cote, cote), fond)
    carre.paste(icone, ((cote - icone.width) // 2, (cote - icone.height) // 2))
    for taille, nom in ((64, "favicon.png"), (180, "apple-touch-icon.png"), (512, "icone-512.png")):
        carre.resize((taille, taille), Image.LANCZOS).save(SORTIE / nom, optimize=True)
        print(nom, f"{taille}×{taille}")
    return icone


def main():
    logo_creme()
    icone = icones()
    # Pictogramme en couleurs sur fond transparent (fond crème rosé du favicon retiré)
    import importlib.util
    spec = importlib.util.spec_from_file_location("assets_outil", Path(__file__).resolve().parent / "preparer-assets.py")
    outil = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(outil)
    picto = outil.detourer(icone, seuil_bas=8, seuil_haut=40)
    picto = picto.crop(picto.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    for largeur in (240, 480):
        hauteur = round(picto.height * largeur / picto.width)
        version = picto.resize((largeur, hauteur), Image.LANCZOS)
        version.save(SORTIE / f"pictogramme-{largeur}.webp", "WEBP", quality=92, method=6)
        print(f"pictogramme-{largeur}.webp {largeur}×{hauteur}")
    picto.resize((480, round(picto.height * 480 / picto.width)), Image.LANCZOS).save(SORTIE / "pictogramme.png", optimize=True)
    print("pictogramme.png")


if __name__ == "__main__":
    main()
