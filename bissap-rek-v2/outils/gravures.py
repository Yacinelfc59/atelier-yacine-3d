"""Génère les gravures botaniques SVG de Bissap Rek v2.

Style : planche botanique du XIXe siècle. Contours bordeaux, nervures et
hachures fines qui suivent la forme, pétales teintés d'hibiscus à 20 %,
tiges et feuilles avec une touche de vert.

Chaque tracé porte une classe :
  g-p  papier (masque les traits des éléments placés derrière)
  g-c  contour (avec teinte)       g-v  nervure       g-h  hachure
Les épaisseurs sont dans le <style> du fichier ; la page peut les ajuster.

Lancer : python3 -I bissap-rek-v2/outils/gravures.py
"""
import math
import random
import re
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "assets" / "gravures"

ENCRE = "#5B1116"
HIBISCUS = "#9E1B22"
VERT = "#4F6B3A"
PAPIER = "#F6EFE4"


# ------------------------------------------------------------------ outils

def nb(v):
    s = f"{v:.1f}"
    if s.endswith(".0"):
        s = s[:-2]
    return "0" if s in ("-0", "") else s


def pt(p):
    return f"{nb(p[0])} {nb(p[1])}"


def courbe(pts, ferme=False):
    """Courbe lissée (Catmull-Rom → Bézier cubiques)."""
    pts = [tuple(p) for p in pts]
    m = len(pts)
    if m < 2:
        return ""
    d = "M" + pt(pts[0])
    if m == 2:
        return d + "L" + pt(pts[1])
    for i in range(m if ferme else m - 1):
        p0 = pts[(i - 1) % m] if ferme else pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[(i + 1) % m]
        p3 = pts[(i + 2) % m] if ferme else pts[min(i + 2, m - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += "C" + pt(c1) + " " + pt(c2) + " " + pt(p2)
    return d + ("Z" if ferme else "")


def polyligne(pts, ferme=False):
    d = "M" + pt(pts[0]) + "".join("L" + pt(p) for p in pts[1:])
    return d + ("Z" if ferme else "")


def lin(a, b, n):
    if n == 1:
        return [a]
    return [a + (b - a) * i / (n - 1) for i in range(n)]


def reechantillonner(pts, n):
    longueurs = [0.0]
    for a, b in zip(pts, pts[1:]):
        longueurs.append(longueurs[-1] + math.dist(a, b))
    total = longueurs[-1] or 1
    res, j = [], 0
    for i in range(n):
        cible = total * i / (n - 1)
        while j < len(longueurs) - 2 and longueurs[j + 1] < cible:
            j += 1
        seg = (longueurs[j + 1] - longueurs[j]) or 1
        t = (cible - longueurs[j]) / seg
        a, b = pts[j], pts[j + 1]
        res.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return res


def spline(ctrl, n=80):
    """Points denses le long d'une Catmull-Rom passant par ctrl."""
    def cr(p0, p1, p2, p3, t):
        t2, t3 = t * t, t * t * t
        return tuple(
            0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2
                   + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3)
            for i in (0, 1))
    pts, m = [], len(ctrl)
    for i in range(m - 1):
        p0, p1, p2, p3 = ctrl[max(i - 1, 0)], ctrl[i], ctrl[i + 1], ctrl[min(i + 2, m - 1)]
        for k in range(20):
            pts.append(cr(p0, p1, p2, p3, k / 20))
    pts.append(tuple(ctrl[-1]))
    return reechantillonner(pts, n)


def normales(pts):
    res = []
    for i in range(len(pts)):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        res.append((-dy / l, dx / l))
    return res


def rot(p, a, o=(0, 0)):
    c, s = math.cos(a), math.sin(a)
    return (o[0] + p[0] * c - p[1] * s, o[1] + p[0] * s + p[1] * c)


# ------------------------------------------------------------------ planche

class Planche:
    def __init__(self, largeur, hauteur):
        self.l, self.h = largeur, hauteur
        self.elements = []
        self.xs, self.ys = [], []

    def _suivre(self, d):
        nombres = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", d)]
        self.xs += nombres[0::2]
        self.ys += nombres[1::2]

    def papier(self, d):
        self._suivre(d)
        self.elements.append(f'<path class="g-p" d="{d}"/>')

    def contour(self, d, teinte=None):
        self._suivre(d)
        cls = "g-c" + {None: "", "r": " g-tr", "v": " g-tv"}[teinte]
        self.elements.append(f'<path class="{cls}" d="{d}"/>')

    def contour_fin(self, d, teinte="v"):
        self._suivre(d)
        self.elements.append(f'<path class="g-v g-t{teinte}" d="{d}"/>')

    def nervure(self, d, vert=False):
        self.elements.append(f'<path class="g-v{" g-vv" if vert else ""}" d="{d}"/>')

    def hachure(self, d, vert=False):
        self.elements.append(f'<path class="g-h{" g-vv" if vert else ""}" d="{d}"/>')

    def point(self, p, r):
        self.elements.append(f'<circle class="g-c g-tr" cx="{nb(p[0])}" cy="{nb(p[1])}" r="{nb(r)}"/>')

    def svg(self, titre):
        style = (
            f".g-p{{fill:var(--papier,{PAPIER});stroke:none}}"
            f".g-c{{stroke-width:1.15}}.g-v{{stroke-width:.55}}.g-h{{stroke-width:.42}}"
            f".g-tr{{fill:{HIBISCUS};fill-opacity:.2}}.g-tv{{fill:{VERT};fill-opacity:.2}}"
            f".g-vv{{stroke:{VERT}}}"
        )
        corps = "".join(self.elements)
        x0, x1, y0, y1 = min(self.xs), max(self.xs), min(self.ys), max(self.ys)
        cote = max(x1 - x0, y1 - y0) + 8
        vx, vy = (x0 + x1 - cote) / 2, (y0 + y1 - cote) / 2
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{nb(vx)} {nb(vy)} {nb(cote)} {nb(cote)}" '
            f'fill="none" stroke="{ENCRE}" stroke-linecap="round" stroke-linejoin="round" '
            f'role="img" aria-label="{titre}"><style>{style}</style>{corps}</svg>'
        )


# ------------------------------------------------------------------ motifs

def petale(planche, rng, G, L, ouverture, angle, courbure=0.0, volant=0.05, k=3.0,
           phase=0.0, ombre=-1, nervures=13, gorge=True):
    """Pétale d'hibiscus en éventail, base au centre de la fleur.

    G transforme les coordonnées du plan de la fleur en coordonnées de la planche.
    """
    phase2 = rng.uniform(0, 6)

    def rmax(th):
        q = th / ouverture
        v = max(0.0, 1 - abs(q) ** 2.3) ** 0.36
        return L * v * (1 + volant * math.sin(k * math.pi * q + phase) + 0.02 * math.sin(10 * math.pi * q + phase2))

    def P(r, th):
        a = angle + th + courbure * (r / L) ** 2
        return G((r * math.sin(a), -r * math.cos(a)))

    tour = [P(rmax(th), th) for th in lin(-ouverture, ouverture, 70)]
    d = courbe(tour, ferme=True)
    planche.papier(d)
    planche.contour(d, "r")

    # nervures principales, légèrement ondulées, et fourches dans la moitié haute
    angles = lin(-0.86 * ouverture, 0.86 * ouverture, nervures)
    for i, th in enumerate(angles):
        r1 = rmax(th) * rng.uniform(0.84, 0.94)
        r0 = L * 0.06
        if r1 < L * 0.2:
            continue
        ond = rng.uniform(0.02, 0.05) * ouverture
        planche.nervure(courbe([P(r, th + ond * math.sin(r / L * 4 + i)) for r in lin(r0, r1, 9)]))
    for a, b in zip(angles, angles[1:]):
        th = (a + b) / 2
        r1 = rmax(th) * rng.uniform(0.8, 0.9)
        r0 = r1 * rng.uniform(0.45, 0.62)
        if r1 - r0 > L * 0.12:
            planche.hachure(courbe([P(r, th) for r in lin(r0, r1, 6)]))

    # ombre sur un côté : traits rayonnants plus serrés
    for th in lin(ombre * 0.95 * ouverture, ombre * 0.5 * ouverture, 6):
        r1 = rmax(th) * rng.uniform(0.45, 0.78)
        if r1 > L * 0.15:
            planche.hachure(courbe([P(r, th) for r in lin(L * 0.08, r1, 7)]))

    if gorge:
        # gorge plus sombre : rayons courts et arcs croisés
        for th in lin(-0.9 * ouverture, 0.9 * ouverture, nervures + 2):
            r1 = min(L * rng.uniform(0.16, 0.24), rmax(th) * 0.8)
            if r1 > L * 0.07:
                planche.hachure(polyligne([P(r, th) for r in lin(L * 0.03, r1, 4)]))


def tige(planche, rng, ctrl, l0, l1, ombre=1, pas=3.4, vert=True):
    c = spline(ctrl, 60)
    ns = normales(c)
    n = len(c)
    larg = [l0 + (l1 - l0) * i / (n - 1) for i in range(n)]
    gauche = [(p[0] + q[0] * w / 2, p[1] + q[1] * w / 2) for p, q, w in zip(c, ns, larg)]
    droite = [(p[0] - q[0] * w / 2, p[1] - q[1] * w / 2) for p, q, w in zip(c, ns, larg)]
    d = courbe(gauche[::2] + droite[::-2], ferme=True)
    planche.papier(d)
    planche.contour(d, "v" if vert else "r")
    total = sum(math.dist(a, b) for a, b in zip(c, c[1:]))
    pas_i = max(1, round(n * pas / total))
    for i in range(1, n - 1, pas_i):
        p, q, w = c[i], ns[i], larg[i]
        tg = (q[1], -q[0])
        k = rng.uniform(0.0, 0.25)
        bord = (p[0] - ombre * q[0] * w * 0.42, p[1] - ombre * q[1] * w * 0.42)
        dedans = (p[0] - ombre * q[0] * w * k + tg[0] * w * 0.35, p[1] - ombre * q[1] * w * k + tg[1] * w * 0.35)
        planche.hachure(polyligne([bord, dedans]), vert=vert)
    return c


def feuille(planche, rng, base, angle, L, W, courbure=0.12, dents=14, profondeur=0.07,
            ombre=1, laterales=6, forme=(0.45, 0.8), plis=False, vert=True):
    """Feuille ovale dentée : nervure centrale, nervures latérales, hachures d'un côté."""
    a_base, a_pointe = forme

    def largeur(t):
        return (t ** a_base) * ((1 - t) ** a_pointe)

    m = max(largeur(i / 200) for i in range(1, 200))

    def mil(t):
        return rot((courbure * L * t * t, -t * L), angle, base)

    def norm(t):
        a, b = mil(max(t - 0.01, 0)), mil(min(t + 0.01, 1))
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        return (-dy / l, dx / l)

    def bord(t, cote, u=1.0, dent=True):
        w = W * largeur(t) / m
        if dent and 0.1 < t < 0.95:
            s = (t * dents) % 1
            f = s / 0.78 if s < 0.78 else (1 - s) / 0.22
            w *= 1 - profondeur + profondeur * f
        p, q = mil(t), norm(t)
        return (p[0] + cote * q[0] * w * u, p[1] + cote * q[1] * w * u)

    ts = []
    for i in range(dents):
        for s in (0.0, 0.4, 0.78):
            ts.append((i + s) / dents)
    ts = [t for t in ts if 0 < t < 1]
    tour = [base] + [bord(t, 1) for t in ts] + [mil(1)] + [bord(t, -1) for t in reversed(ts)]
    d = polyligne(tour, ferme=True)
    planche.papier(d)
    planche.contour(d, "v" if vert else "r")
    planche.nervure(courbe([mil(t) for t in lin(0.0, 0.97, 10)]), vert=vert)

    def laterale(t0, cote, portee=0.17, u_max=0.86):
        return [bord(min(t0 + portee * (s ** 1.25), 0.99), cote, u=s * u_max, dent=False)
                for s in lin(0.0, 1.0, 7)]

    for j in range(laterales):
        t0 = 0.08 + 0.74 * j / laterales
        for cote in (1, -1):
            planche.nervure(courbe(laterale(t0 + (0.03 if cote < 0 else 0), cote)), vert=vert)
    # hachures du côté ombré, parallèles aux nervures latérales
    for j in range(laterales * 3):
        t0 = 0.06 + 0.76 * j / (laterales * 3)
        if j % 3 == 0:
            continue
        pts = laterale(t0, ombre, portee=0.15, u_max=rng.uniform(0.55, 0.8))
        planche.hachure(courbe(pts), vert=vert)
    if plis:
        # feuille de menthe : petits traits croisés entre les nervures (aspect gaufré)
        for j in range(laterales * 2):
            t0 = 0.1 + 0.7 * j / (laterales * 2)
            for cote in (1, -1):
                p = bord(t0 + 0.05, cote, u=0.35, dent=False)
                q = bord(t0 + 0.1, cote, u=0.62, dent=False)
                planche.hachure(polyligne([p, q]), vert=vert)
    return mil


def sepale(planche, rng, base, angle, L, W, courbure=0.1, seche=False, ombre=1):
    """Sépale lancéolé du calice de l'hibiscus (charnu, pointe effilée)."""
    def largeur(t):
        return (t ** 0.5) * ((1 - t) ** 1.05)

    m = max(largeur(i / 200) for i in range(1, 200))
    bruit = [rng.uniform(-1, 1) for _ in range(12)]

    def mil(t):
        x = courbure * L * t * t
        if seche:
            x += 0.04 * L * math.sin(t * 7 + bruit[0])
        return rot((x, -t * L), angle, base)

    def norm(t):
        a, b = mil(max(t - 0.01, 0)), mil(min(t + 0.01, 1))
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        return (-dy / l, dx / l)

    def bord(t, cote, u=1.0):
        w = W * largeur(t) / m
        if seche:
            w *= 1 + 0.08 * math.sin(t * 13 + bruit[1 if cote > 0 else 2])
        p, q = mil(t), norm(t)
        return (p[0] + cote * q[0] * w * u, p[1] + cote * q[1] * w * u)

    ts = lin(0.02, 0.98, 18)
    tour = [bord(t, 1) for t in ts] + [mil(1)] + [bord(t, -1) for t in reversed(ts)]
    d = courbe(tour, ferme=True)
    planche.papier(d)
    planche.contour(d, "r")
    planche.nervure(courbe([mil(t) for t in lin(0.02, 0.95, 9)]))
    for cote in (1, -1):
        for u in (0.45, 0.78):
            planche.nervure(courbe([bord(t, cote, u) for t in lin(0.05, 0.9 - u * 0.25, 8)]))
    for u in lin(0.12, 0.92, 7):
        pts = [bord(t, ombre, u) for t in lin(0.05, rng.uniform(0.45, 0.75), 6)]
        planche.hachure(courbe(pts))
    if seche:
        for _ in range(7):
            t = rng.uniform(0.15, 0.8)
            cote = rng.choice((1, -1))
            u0 = rng.uniform(0.05, 0.3)
            pts = [bord(t + 0.02 * s, cote, u0 + 0.5 * s) for s in lin(0, 1, 4)]
            planche.hachure(courbe(pts))


def bractees(planche, rng, centre, n, rayon, longueur, a0, a1, epaisseur=1.2):
    """Collerette de bractées fines (épicalice) en éventail."""
    for a in lin(a0, a1, n):
        a += rng.uniform(-0.06, 0.06)
        L = longueur * rng.uniform(0.85, 1.1)
        dep = (centre[0] + math.sin(a) * rayon, centre[1] - math.cos(a) * rayon)
        courb = rng.uniform(-0.18, 0.18)
        mil = [(dep[0] + math.sin(a + courb * s) * L * s, dep[1] - math.cos(a + courb * s) * L * s)
               for s in lin(0, 1, 7)]
        ns = normales(mil)
        g = [(p[0] + q[0] * epaisseur * (1 - s), p[1] + q[1] * epaisseur * (1 - s))
             for p, q, s in zip(mil, ns, lin(0, 1, 7))]
        dr = [(p[0] - q[0] * epaisseur * (1 - s), p[1] - q[1] * epaisseur * (1 - s))
              for p, q, s in zip(mil, ns, lin(0, 1, 7))]
        d = courbe(g + dr[::-1][1:], ferme=True)
        planche.contour_fin(d, "v")


def calice(planche, rng, base, angle, taille, seche=True, ombre=1):
    """Calice de roselle vu de profil : charnu, sépales pointus qui se referment."""
    def R(p):
        return rot(p, angle, base)

    # pédoncule (derrière)
    tige(planche, rng, [R((0, -taille * 0.02)), R((taille * 0.03, taille * 0.1)), R((taille * 0.01, taille * 0.2))],
         taille * 0.065, taille * 0.055, pas=3)
    # bractées fines en collerette
    bractees(planche, rng, R((0, -taille * 0.04)), 5, taille * 0.1, taille * 0.24,
             angle - 1.15, angle - 0.55, epaisseur=taille * 0.012)
    bractees(planche, rng, R((0, -taille * 0.04)), 5, taille * 0.1, taille * 0.24,
             angle + 0.55, angle + 1.15, epaisseur=taille * 0.012)
    # sépales arrière, coupe charnue, sépales avant
    for a, l, w in ((-0.5, 0.8, 0.19), (0.5, 0.78, 0.19)):
        sepale(planche, rng, R((a * taille * 0.3, -taille * 0.28)), angle - a * 0.16,
               taille * l, taille * w, courbure=-a * 0.22, seche=seche, ombre=ombre)
    coupe = [R((x * taille, -y * taille)) for x, y in (
        (-0.03, 0.0), (-0.15, 0.05), (-0.23, 0.15), (-0.24, 0.27), (-0.18, 0.36),
        (0.18, 0.36), (0.24, 0.27), (0.23, 0.15), (0.15, 0.05), (0.03, 0.0))]
    d = courbe(coupe, ferme=True)
    planche.papier(d)
    planche.contour(d, "r")
    for x in lin(-0.17, 0.17, 6):
        pts = [R((x * taille * (0.35 + y * 2.2), -y * taille)) for y in lin(0.04, 0.34, 6)]
        planche.nervure(courbe(pts))
    for x in (lin(0.06, 0.2, 4) if ombre > 0 else lin(-0.2, -0.06, 4)):
        pts = [R((x * taille * (0.5 + y * 1.4), -y * taille)) for y in lin(0.06, 0.3, 5)]
        planche.hachure(courbe(pts))
    for a, l, w in ((-0.62, 0.74, 0.2), (0.62, 0.72, 0.2), (0.0, 0.86, 0.24)):
        sepale(planche, rng, R((a * taille * 0.26, -taille * 0.33)), angle - a * 0.2,
               taille * l, taille * w, courbure=-a * 0.28, seche=seche, ombre=ombre)


def colonne(planche, rng, pts_ctrl, l0, l1):
    """Colonne staminale : tube fin, anthères en grappe, cinq stigmates."""
    c = tige(planche, rng, pts_ctrl, l0, l1, vert=False, pas=3)
    ns = normales(c)
    n = len(c)
    for i in range(int(n * 0.5), n - 3, 2):
        p, q = c[i], ns[i]
        cote = 1 if (i // 2) % 2 else -1
        lg = rng.uniform(3.5, 6)
        a = math.atan2(q[1] * cote, q[0] * cote) + rng.uniform(-0.5, 0.5)
        bout = (p[0] + math.cos(a) * lg, p[1] + math.sin(a) * lg)
        planche.nervure(polyligne([p, bout]))
        planche.point(bout, rng.uniform(0.8, 1.1))
    fin = c[-1]
    dx, dy = c[-1][0] - c[-4][0], c[-1][1] - c[-4][1]
    a0 = math.atan2(dy, dx)
    for a in lin(a0 - 0.9, a0 + 0.9, 5):
        bout = (fin[0] + math.cos(a) * 6.5, fin[1] + math.sin(a) * 6.5)
        planche.nervure(polyligne([fin, bout]))
        planche.point(bout, 1.7)


# ------------------------------------------------------------------ planches

def fleur_ouverte():
    rng = random.Random(7)
    pl = Planche(260, 260)
    centre = (138, 112)
    inclinaison, ecrasement = -0.32, 0.66

    def G(p):
        x, y = p[0], p[1] * ecrasement
        return rot((x, y), inclinaison, centre)

    # tige et feuille, derrière la fleur
    tige(pl, rng, [(132, 120), (118, 170), (96, 214), (78, 256)], 6.2, 5.2, ombre=1)
    feuille(pl, rng, (104, 200), -1.15, 78, 26, courbure=-0.16, dents=15, ombre=-1, laterales=6)
    # pétales, du fond vers l'avant
    petales = []
    for i in range(5):
        a = -0.35 + i * 2 * math.pi / 5
        L = 102 * rng.uniform(0.94, 1.04)
        pointe = G((L * math.sin(a), -L * math.cos(a)))
        petales.append((pointe[1], a, L, i))
    for _, a, L, i in sorted(petales):
        petale(pl, rng, G, L, math.radians(41), a, courbure=0.1 * (1 if i % 2 else -1),
               volant=0.055, k=rng.choice((2.0, 3.0)), phase=rng.uniform(0, 6),
               ombre=-1 if i % 2 else 1, nervures=9)
    colonne(pl, rng, [centre, (152, 132), (170, 148), (186, 150), (198, 140)], 4.2, 3.2)
    return pl


def bouton():
    rng = random.Random(11)
    pl = Planche(260, 260)
    tige(pl, rng, [(150, 258), (146, 220), (134, 186), (128, 152)], 6, 5, ombre=1)
    feuille(pl, rng, (144, 228), 0.95, 84, 30, courbure=0.14, dents=16, ombre=1, laterales=6)
    base = (128, 158)
    # bractées en collerette
    bractees(pl, rng, base, 6, 5, 24, -1.5, -0.7, epaisseur=0.9)
    bractees(pl, rng, base, 6, 5, 24, 0.7, 1.5, epaisseur=0.9)
    # bouton fuselé, torsadé
    L, W = 112, 22
    angle = -0.08

    def largeur(t):
        return (t ** 0.55) * ((1 - t) ** 0.8)

    m = max(largeur(i / 200) for i in range(1, 200))

    def P(t, u):
        x = u * W * largeur(t) / m + 6 * math.sin(t * 2.4)
        return rot((x, -t * L), angle, (base[0], base[1] - 14))

    tour = [P(t, 1) for t in lin(0.0, 1.0, 26)] + [P(t, -1) for t in lin(1.0, 0.0, 26)]
    d = courbe(tour, ferme=True)
    pl.papier(d)
    pl.contour(d, "r")
    # lignes de torsion des pétales enroulés
    for k in range(5):
        u0 = -1 + k * 0.5
        pts = []
        for t in lin(0.04, 0.97, 30):
            u = u0 + 1.9 * t ** 1.15
            if -1 <= u <= 1:
                pts.append(P(t, u * 0.96))
            elif pts:
                break
        if len(pts) > 3:
            pl.nervure(courbe(pts))
    for k in range(10):
        u0 = -0.95 + k * 0.16
        pts = []
        for t in lin(0.08, 0.9, 20):
            u = u0 + 1.9 * t ** 1.15
            if 0.25 <= u <= 1:
                pts.append(P(t, u * 0.95))
        if len(pts) > 3:
            pl.hachure(courbe(pts))
    # calice refermé à la base du bouton
    for a, l, w in ((-0.75, 36, 13), (0.7, 35, 13), (-0.02, 40, 15)):
        sepale(pl, rng, (base[0] + a * 13, base[1] - 2), angle + a * 0.22, l, w, courbure=-a * 0.3, ombre=1)
    return pl


def calices_seches():
    rng = random.Random(23)
    pl = Planche(260, 260)
    calice(pl, rng, (182, 238), 1.05, 92, seche=True, ombre=-1)
    calice(pl, rng, (96, 226), -0.16, 132, seche=True, ombre=1)
    sepale(pl, rng, (34, 252), 1.2, 56, 14, courbure=0.3, seche=True)
    return pl


def branche():
    rng = random.Random(5)
    pl = Planche(260, 260)
    c = tige(pl, rng, [(22, 252), (70, 196), (120, 150), (176, 98), (214, 44)], 7, 3.6, ombre=1)
    noeuds = [(0.18, -0.35, 86, 30, -1), (0.38, 2.15, 80, 28, 1), (0.58, -0.55, 70, 25, -1),
              (0.76, 1.9, 58, 21, 1)]
    for f, ang, L, W, cote in noeuds:
        p = c[int(f * (len(c) - 1))]
        petiole_fin = (p[0] + math.sin(ang) * 12, p[1] - math.cos(ang) * 12)
        tige(pl, rng, [p, ((p[0] + petiole_fin[0]) / 2, (p[1] + petiole_fin[1]) / 2 + 1), petiole_fin],
             2.6, 2.0, pas=4)
        feuille(pl, rng, petiole_fin, ang, L, W, courbure=0.1 * cote, dents=15,
                ombre=cote, laterales=6)
    # petit bouton terminal
    bout = c[-1]
    for a, l, w in ((-0.35, 26, 7), (0.3, 25, 7), (0.0, 30, 8)):
        sepale(pl, rng, (bout[0] + a * 6, bout[1] + 2), 0.62 + a * 0.5, l, w, courbure=a * 0.3)
    return pl


def menthe():
    rng = random.Random(3)
    pl = Planche(260, 260)
    c = tige(pl, rng, [(130, 262), (127, 200), (126, 140), (129, 80), (134, 34)], 4.6, 3.0, ombre=1)
    paires = [(0.15, 62, 23, 0.86), (0.41, 54, 20, 0.76), (0.65, 42, 16, 0.64)]
    for f, L, W, ouv in paires:
        p = c[int(f * (len(c) - 1))]
        for cote in (1, -1):
            base = (p[0] + cote * 2.5, p[1])
            feuille(pl, rng, base, cote * ouv, L * rng.uniform(0.95, 1.03), W, courbure=-0.1 * cote,
                    dents=11, profondeur=0.075, ombre=cote, laterales=5, forme=(0.42, 0.72), plis=True)
    sommet = c[-1]
    for cote, L, W in ((1, 26, 11), (-1, 24, 10)):
        feuille(pl, rng, (sommet[0] + cote * 2, sommet[1] + 8), cote * 0.62, L, W,
                courbure=-0.12 * cote, dents=7, profondeur=0.1, ombre=cote, laterales=3,
                forme=(0.32, 0.62))
    feuille(pl, rng, (sommet[0], sommet[1] + 5), 0.04, 22, 8, courbure=0.05, dents=6,
            profondeur=0.1, ombre=1, laterales=2, forme=(0.32, 0.62))
    return pl


PLANCHES = {
    "fleur": (fleur_ouverte, "Gravure : fleur d’hibiscus ouverte"),
    "bouton": (bouton, "Gravure : bouton d’hibiscus"),
    "calices": (calices_seches, "Gravure : calices d’hibiscus séchés"),
    "branche": (branche, "Gravure : branche d’hibiscus et ses feuilles"),
    "menthe": (menthe, "Gravure : brin de menthe"),
}


def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    for nom, (fabrique, titre) in PLANCHES.items():
        texte = fabrique().svg(titre)
        (SORTIE / f"{nom}.svg").write_text(texte, encoding="utf-8")
        print(f"{nom}.svg  {len(texte) // 1024} Ko  {texte.count('<path')} tracés")


if __name__ == "__main__":
    main()
