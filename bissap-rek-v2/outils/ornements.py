"""Génère les ornements SVG de Bissap Rek v2 (dentelle, ✦, ❦, étoile).

Les fichiers sont dessinés en noir : la page les utilise comme masques CSS
et leur donne sa couleur (bordeaux, crème ou or).

Lancer : python3 -I bissap-rek-v2/outils/ornements.py
"""
import math
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "assets" / "ornements"


def nb(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def dentelle():
    """Bordure de dentelle ajourée : festons, picots, rosettes, tulle."""
    W, H = 64, 40
    el = []
    # galon du haut et rangée d'œillets
    el.append(f'<rect x="0" y="0" width="{W}" height="2.4"/>')
    for i in range(8):
        el.append(f'<circle cx="{4 + 8 * i}" cy="5.9" r="1.85" fill="none" stroke-width="1.05"/>')
    el.append(f'<path d="M0 9.4H{W}" fill="none" stroke-width=".8"/>')
    # petit zigzag de liaison
    zz = "M0 9.4" + "".join(f"L{2 + 4 * i} {13.2 if i % 2 == 0 else 9.4}" for i in range(16))
    el.append(f'<path d="{zz}" fill="none" stroke-width=".6"/>')

    # feston : bord extérieur et bord intérieur
    def feston(y0, creux, t):
        # point sur la courbe quadratique (0,y0) (32,creux) (64,y0)
        x = 64 * t
        y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * creux + t * t * y0
        return x, y

    ext = (18.5, 50)
    inn = (15.6, 43)
    el.append(f'<path d="M0 {ext[0]}Q32 {ext[1]} 64 {ext[0]}" fill="none" stroke-width="1.7"/>')
    el.append(f'<path d="M0 {inn[0]}Q32 {inn[1]} 64 {inn[0]}" fill="none" stroke-width=".75"/>')
    el.append(f'<path d="M0 13.2Q32 22 64 13.2" fill="none" stroke-width=".6"/>')
    # tulle : réseau de losanges entre les deux bords supérieurs du feston
    clip = f"M0 13.2Q32 22 64 13.2L64 {inn[0]}Q32 {inn[1]} 0 {inn[0]}Z"
    lignes = []
    for k in range(-12, 30):
        x = k * 3.4
        lignes.append(f"M{nb(x)} 10L{nb(x + 30)} 40M{nb(x)} 40L{nb(x + 30)} 10")
    el.append(f'<clipPath id="t"><path d="{clip}"/></clipPath>')
    el.append(f'<path clip-path="url(#t)" d="{"".join(lignes)}" fill="none" stroke-width=".42"/>')
    # picots sur le bord extérieur
    n = 11
    for i in range(n + 1):
        t = i / n
        x, y = feston(ext[0], ext[1], t)
        dx = 64
        dy = 2 * (1 - t) * (ext[1] - ext[0]) - 2 * t * (ext[1] - ext[0])
        l = math.hypot(dx, dy)
        nx, ny = -dy / l, dx / l
        if ny < 0:
            nx, ny = -nx, -ny
        el.append(f'<circle cx="{nb(x + nx * 2.1)}" cy="{nb(y + ny * 2.1)}" r="1.25" fill="none" stroke-width=".9"/>')
    # rosette centrale
    cx, cy = 32, 25.2
    for i in range(6):
        a = i * 60
        el.append(
            f'<ellipse cx="{cx}" cy="{nb(cy - 3.9)}" rx="1.75" ry="3.3" fill="none" stroke-width=".85" '
            f'transform="rotate({a} {cx} {cy})"/>')
    el.append(f'<circle cx="{cx}" cy="{cy}" r="1.5"/>')
    el.append(f'<circle cx="{cx}" cy="{cy}" r="8.6" fill="none" stroke-width=".55"/>')
    # rinceaux vers les côtés, avec petites feuilles
    for s in (1, -1):
        x0 = cx + s * 9
        el.append(f'<path d="M{x0} 24.5C{x0 + s * 6} 20.5 {x0 + s * 11} 22 {x0 + s * 15} 18.5" '
                  f'fill="none" stroke-width=".8"/>')
        el.append(f'<ellipse cx="{nb(x0 + s * 7)}" cy="20.4" rx="1.1" ry="2.3" fill="none" stroke-width=".7" '
                  f'transform="rotate({-s * 50} {nb(x0 + s * 7)} 20.4)"/>')
        el.append(f'<ellipse cx="{nb(x0 + s * 10.5)}" cy="23.4" rx="1" ry="2" fill="none" stroke-width=".7" '
                  f'transform="rotate({s * 70} {nb(x0 + s * 10.5)} 23.4)"/>')
    # fils qui tiennent la rosette au feston
    for a in (-55, -25, 0, 25, 55):
        r0, r1 = 8.6, 14.5
        x0 = cx + math.sin(math.radians(a)) * r0
        y0 = cy + math.cos(math.radians(a)) * r0
        x1 = cx + math.sin(math.radians(a)) * r1
        y1 = cy + math.cos(math.radians(a)) * r1
        el.append(f'<path d="M{nb(x0)} {nb(y0)}L{nb(x1)} {nb(y1)}" fill="none" stroke-width=".55"/>')
    # trèfle à la jonction des festons (moitié de chaque côté)
    for x in (0, 64):
        for dx, dy in ((0, 0), (-2.4, -1.6), (2.4, -1.6)):
            el.append(f'<circle cx="{nb(x + dx)}" cy="{nb(17 + dy)}" r="1.35"/>')
        el.append(f'<circle cx="{x}" cy="21.6" r="1.1"/>')
    corps = "".join(el)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
            f'fill="#000" stroke="#000" stroke-linecap="round">{corps}</svg>')


def etoile_quatre():
    """✦ : étoile à quatre branches aux côtés incurvés."""
    d = "M12 0C12.9 7.4 16.6 11.1 24 12C16.6 12.9 12.9 16.6 12 24C11.1 16.6 7.4 12.9 0 12C7.4 11.1 11.1 7.4 12 0Z"
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="{d}"/></svg>'


def fleuron():
    """❦ : feuille de lierre typographique (hedera), tige enroulée."""
    d = ("M13.2 21.6C9.4 19.4 4.6 17.2 3.4 12.6C2.6 9.4 4.6 6.6 7.4 6.6C9.6 6.6 11.2 8 12 9.8"
         "C12.6 7 14.6 5.4 17 5.6C20 5.9 21.6 8.8 20.8 12C19.8 16.4 16.2 19 13.2 21.6Z"
         "M12 9.8C11.4 6.2 9.8 3.4 6.8 2.2C5.2 1.6 3.6 2 3 3.2C2.6 4.2 3.4 5 4.2 4.6")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="{d.split("M12 9.8")[0]}"/>'
            f'<path d="M12 9.8{d.split("M12 9.8")[1]}" fill="none" stroke="#000" stroke-width="1.1" '
            f'stroke-linecap="round"/></svg>')


def etoile_avis():
    """Étoile à cinq branches, trait fin (pour les avis)."""
    pts = []
    for i in range(10):
        r = 11 if i % 2 == 0 else 4.6
        a = -math.pi / 2 + i * math.pi / 5
        pts.append(f"{nb(12 + r * math.cos(a))} {nb(12.6 + r * math.sin(a))}")
    d = "M" + "L".join(pts) + "Z"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" '
            f'stroke-width="1.25" stroke-linejoin="round"><path d="{d}"/></svg>')


def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    fichiers = {
        "dentelle.svg": dentelle(),
        "etoile.svg": etoile_quatre(),
        "fleuron.svg": fleuron(),
        "etoile-avis.svg": etoile_avis(),
    }
    for nom, texte in fichiers.items():
        (SORTIE / nom).write_text(texte, encoding="utf-8")
        print(nom, len(texte), "octets")


if __name__ == "__main__":
    main()
