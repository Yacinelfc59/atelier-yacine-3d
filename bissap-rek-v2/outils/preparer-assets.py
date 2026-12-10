"""Prépare les images du site Bissap Rek v2.

Lit les originaux de bissap-rek-v2/assets/ et écrit des WebP optimisés
(largeur maximale 1600 px, jamais agrandis) dans bissap-rek-v2/assets/web/.

Lancer depuis n'importe où :  python3 -I bissap-rek-v2/outils/preparer-assets.py
"""
from pathlib import Path
from PIL import Image, ImageOps

RACINE = Path(__file__).resolve().parent.parent
SOURCE = RACINE / "assets"
SORTIE = SOURCE / "web"
LARGEURS = (800, 1600)
QUALITE = 80

# (gauche, haut, droite, bas) en pixels de l'original ; None = bord de l'image.
# Les recadrages retirent les autocollants Instagram et les prix d'anciennes affiches.
PHOTOS = {
    "verre-menthe": None,
    "bouteille-arbre": (0, 128, None, None),       # badge « 3/6 » de la story
    "bouteille-falaise": None,
    "bouteille-table": (0, 0, None, 1232),         # badge de repartage et icône de profil
    "cartes-dentelle": None,
    "coffret-3x1l": (90, 910, None, None),         # autocollant prix + bord de l'ancienne affiche
    "coffret-3x500": (0, 574, None, None),         # autocollant prix
    # Bouteille 1 L entière : sous l'autocollant prix, coupée avant les pastilles
    # de prix de l'ancienne affiche (Pack Événement à 21 €).
    "bouteille-1l": (0, 590, 875, 1895),
    "bouteille-50cl": (0, 565, None, 2215),        # sous l'autocollant prix, sans la barre d'état
    "caisse-33cl": (28, 280, None, 1000),          # bande sombre du bord et texte de la story
    "rayon-frais": (0, 600, None, None),           # haut du réfrigérateur, flou
    # Bouteille de 33 cl en salle : sous la mention et le nom du café (non validés).
    "bouteille-cafe": (0, 640, None, None),
    "coms-a-la-maison": (0, 300, None, 1515),      # mention Instagram en haut, adresse et texte en bas
    # Événements : captures de stories, sans barre d'état ni textes ajoutés.
    "salon-saint-eloi": (360, 280, 1100, 1100),    # l'affiche du salon, centrée
    "kakemono": (150, 250, 1010, 1285),             # kakémono, coupé avant les pastilles du bas
    "concours-pitch": (0, 150, None, 1430),        # au-dessus de « Concours de pitch »
}


def charger(nom, mode="RGB"):
    chemin = next(SOURCE.glob(nom + ".*"))
    return ImageOps.exif_transpose(Image.open(chemin)).convert(mode)


def recadrer(img, boite):
    if not boite:
        return img
    g, h, d, b = boite
    return img.crop((g or 0, h or 0, d or img.width, b or img.height))


def enregistrer(img, nom):
    tailles = []
    for largeur in LARGEURS:
        if img.width < largeur and largeur != LARGEURS[-1]:
            continue
        cible = min(largeur, img.width)
        hauteur = round(img.height * cible / img.width)
        version = img.resize((cible, hauteur), Image.LANCZOS) if cible != img.width else img
        fichier = SORTIE / f"{nom}-{largeur}.webp"
        version.save(fichier, "WEBP", quality=QUALITE, method=6)
        tailles.append(f"{fichier.name} {cible}×{hauteur} {fichier.stat().st_size // 1024} Ko")
    return tailles


def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    for nom, boite in PHOTOS.items():
        img = recadrer(charger(nom), boite)
        for ligne in enregistrer(img, nom):
            print(ligne)

    # Logo : le fond crème extérieur devient transparent (le verre garde son
    # remplissage), pour se poser sur n'importe quel crème du site.
    logo = charger("logo", "RGB")
    transparent = detourer(logo)
    transparent.save(SORTIE / "logo.webp", "WEBP", quality=92, method=6)
    transparent.save(SORTIE / "logo.png", optimize=True)
    for taille, nom in ((64, "favicon.png"), (180, "apple-touch-icon.png")):
        carre = Image.new("RGBA", (max(logo.size) + 24,) * 2, (246, 239, 228, 255))
        carre.alpha_composite(transparent, ((carre.width - logo.width) // 2, (carre.height - logo.height) // 2))
        carre.convert("RGB").resize((taille, taille), Image.LANCZOS).save(SORTIE / nom, optimize=True)
    print("logo.webp, logo.png, favicon.png, apple-touch-icon.png")


def detourer(img, seuil_bas=10, seuil_haut=46):
    """Rend transparent le fond uni relié aux bords, avec un bord adouci."""
    import numpy as np
    from collections import deque

    px = np.asarray(img, dtype=np.float32)
    fond = px[0, 0]
    distance = np.sqrt(((px - fond) ** 2).sum(axis=2))
    h, w = distance.shape
    exterieur = np.zeros((h, w), bool)
    file = deque([(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)])
    while file:
        y, x = file.popleft()
        if exterieur[y, x] or distance[y, x] > seuil_haut:
            continue
        exterieur[y, x] = True
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not exterieur[ny, nx]:
                # on ne traverse que le fond franc ; les pixels de bord sont atteints mais pas franchis
                if distance[y, x] <= seuil_bas or distance[ny, nx] <= seuil_bas:
                    file.append((ny, nx))
    alpha = np.full((h, w), 255.0)
    t = np.clip((distance - seuil_bas) / (seuil_haut - seuil_bas), 0, 1)
    alpha[exterieur] = (t[exterieur] ** 0.8) * 255
    # couleur « dé-mélangée » du fond pour éviter un liseré clair sur les bords
    a = np.maximum(alpha / 255.0, 1e-3)[..., None]
    couleur = np.clip((px - fond * (1 - a)) / a, 0, 255)
    couleur[~exterieur] = px[~exterieur]
    rgba = np.dstack([couleur, alpha]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


if __name__ == "__main__":
    main()
