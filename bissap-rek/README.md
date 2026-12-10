# Bissap Rek — site vitrine

Site d'une seule page, en scènes animées (3D, défilement épinglé), pour Bissap Rek, bissap fait maison à Dunkerque.
Aucune compilation : les fichiers sont servis tels quels.

## Mettre le site en ligne (Netlify)

1. Ouvrir `bissap-rek-site.zip` (il contient `index.html`, `style.css`, `main.js`, `assets/web/` et `vendor/`).
2. Sur https://app.netlify.com/drop, glisser le **dossier décompressé**.
3. Une fois l'adresse définitive connue, remplacer dans `index.html` la ligne `og:image` par l'adresse complète
   (ex. `https://bissap-rek.netlify.app/assets/web/apercu.jpg`) pour que l'aperçu s'affiche bien sur WhatsApp et Instagram.

## Changer un prix

- Dans `main.js`, tout en haut : le tableau `PRODUCTS`. `price: null` affiche « [PRIX À CONFIRMER] ».
  Exemple : `{ id: 'evenement', …, price: 20 }`.
- Dans `index.html`, les étiquettes de prix des packs (`class="tag-price"`) : les prix marqués `data-price="…"`
  se mettent à jour tout seuls depuis `PRODUCTS` ; les autres (14 €, 13 €, 7,50 €) sont écrits en dur.

Le panier et le message WhatsApp utilisent `PRODUCTS` (numéro WhatsApp : constante `WHATSAPP`).

## Changer ou ajouter des photos

Les originaux sont dans `assets/` (jamais modifiés). Le script `outils/preparer-assets.py` fabrique les versions
WebP optimisées dans `assets/web/` (+ `manifest.json`, la texture de l'étiquette 3D, la vidéo allégée) :

```
cd bissap-rek
python3 -I outils/preparer-assets.py
```

Il faut Python 3 avec Pillow et numpy, et `ffmpeg` pour la vidéo.

## Bon à savoir

- `?calme` à la fin de l'adresse : version sans animation (c'est aussi ce que voient les personnes qui ont réduit
  les animations dans leur téléphone).
- `?capture` : mode utilisé pour les captures automatiques (pas de défilement doux).
- Bibliothèques et polices incluses en local : voir `vendor/licences/LISEZMOI.txt`.
