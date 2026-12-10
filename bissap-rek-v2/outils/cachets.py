"""Insère les cachets SVG (tampons à l'encre et cachet de cire) dans index.html.

Les cachets sont placés entre <!--CACHET:nom--> et <!--/CACHET-->, ce qui
permet de relancer le script après une retouche.

Lancer : python3 -I bissap-rek-v2/outils/cachets.py
"""
import math
import random
import re
from pathlib import Path

PAGE = Path(__file__).resolve().parent.parent / "index.html"
ENCRE = "#5B1116"


def nb(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def cercle_irregulier(r, graine, amplitude=0.9, points=36):
    rng = random.Random(graine)
    bruit = [rng.uniform(-1, 1) for _ in range(points)]
    # lissage du bruit pour un bord « tamponné », pas dentelé
    lisse = [(bruit[i - 1] + 2 * bruit[i] + bruit[(i + 1) % points]) / 4 for i in range(points)]
    pts = []
    for i in range(points):
        a = 2 * math.pi * i / points
        rr = r + amplitude * lisse[i]
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    d = f"M{nb(pts[0][0])} {nb(pts[0][1])}"
    m = len(pts)
    for i in range(m):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % m], pts[(i + 2) % m]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{nb(c1[0])} {nb(c1[1])} {nb(c2[0])} {nb(c2[1])} {nb(p2[0])} {nb(p2[1])}"
    return d + "Z"


def fleurette(r=8.5):
    """Petite fleur d'hibiscus stylisée, trait fin, pour le centre des cachets."""
    el = []
    for i in range(5):
        a = i * 72
        el.append(f'<ellipse cx="0" cy="{nb(-r * 0.55)}" rx="{nb(r * 0.33)}" ry="{nb(r * 0.55)}" '
                  f'transform="rotate({a})" stroke-width=".9"/>')
    el.append(f'<circle r="{nb(r * 0.16)}" fill="{ENCRE}" stroke="none"/>')
    return "".join(el)


def etoile(r=7):
    d = (f"M0 {-r}C{nb(r * .08)} {nb(-r * .38)} {nb(r * .38)} {nb(-r * .08)} {r} 0"
         f"C{nb(r * .38)} {nb(r * .08)} {nb(r * .08)} {nb(r * .38)} 0 {r}"
         f"C{nb(-r * .08)} {nb(r * .38)} {nb(-r * .38)} {nb(r * .08)} {-r} 0"
         f"C{nb(-r * .38)} {nb(-r * .08)} {nb(-r * .08)} {nb(-r * .38)} 0 {-r}Z")
    return f'<path d="{d}" fill="{ENCRE}" stroke="none"/>'


def tampon(ident, texte, centre, graine, fond=False, rotation=-8):
    r_txt = 40.2
    tour = 2 * math.pi * r_txt
    fond_el = (f'<circle r="58" fill="#F6EFE4" fill-opacity=".93" stroke="none"/>' if fond else "")
    return (
        f'<svg class="cachet cachet--{ident}" viewBox="-62 -62 124 124" aria-hidden="true" focusable="false" '
        f'style="--rotation:{rotation}deg">'
        f'{fond_el}'
        f'<g filter="url(#encre)" fill="none" stroke="{ENCRE}">'
        f'<path d="{cercle_irregulier(56.5, graine, 1.1)}" stroke-width="2.6"/>'
        f'<path d="{cercle_irregulier(52, graine + 1, 0.5)}" stroke-width=".85"/>'
        f'<path d="{cercle_irregulier(33.5, graine + 2, 0.4)}" stroke-width=".85"/>'
        f'<path id="arc-{ident}" d="M{-r_txt} 0A{r_txt} {r_txt} 0 1 1 {r_txt} 0A{r_txt} {r_txt} 0 1 1 {-r_txt} 0" stroke="none"/>'
        f'<text class="cachet__texte" fill="{ENCRE}" stroke="none">'
        f'<textPath href="#arc-{ident}" textLength="{nb(tour - 4)}" lengthAdjust="spacing">{texte}</textPath></text>'
        f'{centre}'
        f'</g></svg>'
    )


def cire():
    """Cachet de cire bordeaux, en relief discret."""
    rng = random.Random(42)
    # bord de cire étalée : rayon irrégulier, quelques coulures douces
    pts = []
    n = 40
    for i in range(n):
        a = 2 * math.pi * i / n
        r = 50 + 2.2 * math.sin(a * 3 + 0.7) + 1.4 * math.sin(a * 7 + 2.1) + rng.uniform(-0.8, 0.8)
        pts.append((r * math.cos(a), r * math.sin(a)))
    d = f"M{nb(pts[0][0])} {nb(pts[0][1])}"
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{nb(c1[0])} {nb(c1[1])} {nb(c2[0])} {nb(c2[1])} {nb(p2[0])} {nb(p2[1])}"
    d += "Z"
    r_txt = 30
    tour = 2 * math.pi * r_txt
    return (
        '<svg class="cachet cachet--cire" viewBox="-58 -58 116 116" aria-hidden="true" focusable="false" '
        'style="--rotation:12deg">'
        '<defs><radialGradient id="cire-relief" cx="38%" cy="34%" r="75%">'
        '<stop offset="0" stop-color="#9E1B22"/><stop offset=".55" stop-color="#5B1116"/>'
        '<stop offset="1" stop-color="#3E0B0F"/></radialGradient></defs>'
        f'<path d="{d}" fill="url(#cire-relief)"/>'
        '<circle r="41" fill="none" stroke="#3E0B0F" stroke-width="2.2" stroke-opacity=".7"/>'
        '<circle r="41.9" fill="none" stroke="#D9BC7A" stroke-width=".6" stroke-opacity=".45"/>'
        '<circle r="22" fill="none" stroke="#D9BC7A" stroke-width=".6" stroke-opacity=".5"/>'
        f'<path id="arc-cire" d="M{-r_txt} 0A{r_txt} {r_txt} 0 1 1 {r_txt} 0A{r_txt} {r_txt} 0 1 1 {-r_txt} 0" fill="none"/>'
        '<text class="cachet__texte cachet__texte--cire" fill="#D9BC7A" fill-opacity=".8">'
        f'<textPath href="#arc-cire" textLength="{nb(tour - 3)}" lengthAdjust="spacing">'
        'Le Cercle Rek · Bissap Rek · </textPath></text>'
        '<text class="cachet__monogramme" y="9" text-anchor="middle" fill="#D9BC7A" fill-opacity=".85">B</text>'
        '</svg>'
    )


DEFS = (
    '<svg class="defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    '<filter id="encre" x="-8%" y="-8%" width="116%" height="116%">'
    '<feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2" seed="4" result="ondes"/>'
    '<feDisplacementMap in="SourceGraphic" in2="ondes" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="trait"/>'
    '<feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="9" result="grain"/>'
    '<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.6 2.15" result="manques"/>'
    '<feComposite in="trait" in2="manques" operator="in"/>'
    '</filter></defs></svg>'
)

CACHETS = {
    "DEFS": DEFS,
    "cuvee": tampon("cuvee", "Cuvée Originale · N° 01 · Cuvée Originale · N° 01 · ",
                    '<text class="cachet__numero" y="4.5" text-anchor="middle" fill="#5B1116" stroke="none">N° 01</text>'
                    '<path d="M-12 -12H12M-12 12.5H12" stroke-width=".7"/>',
                    graine=3, fond=True, rotation=-9),
    "naturel": tampon("naturel", "100 % naturel · 100 % naturel · 100 % naturel · ",
                      fleurette(), graine=8, rotation=7),
    "conservateurs": tampon("conservateurs", "Sans conservateurs · Sans conservateurs · ",
                            etoile(), graine=13, rotation=-6),
    "fait-maison": tampon("fait-maison", "Fait maison · Dunkerque · Fait maison · Dunkerque · ",
                          fleurette(), graine=21, fond=True, rotation=8),
    "cire": cire(),
}


def main():
    html = PAGE.read_text(encoding="utf-8")
    for nom, svg in CACHETS.items():
        cle = "CACHETS:DEFS" if nom == "DEFS" else f"CACHET:{nom}"
        motif = re.compile(rf"<!--{re.escape(cle)}-->(?:.*?<!--/CACHET-->)?", re.S)
        if not motif.search(html):
            raise SystemExit(f"Repère introuvable : {cle}")
        html = motif.sub(lambda _m: f"<!--{cle}-->{svg}<!--/CACHET-->", html, count=1)
    PAGE.write_text(html, encoding="utf-8")
    print("Cachets insérés :", ", ".join(CACHETS))


if __name__ == "__main__":
    main()
