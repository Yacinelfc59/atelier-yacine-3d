#!/bin/sh
# Prépare la vidéo d'événement (story Instagram déjà recadrée par Bissap Rek) :
# coupe l'autocollant de lieu en bas (le lieu est dans la légende du site),
# retire le son, réduit à 720 px de large et 30 images par seconde.
# Lancer depuis bissap-rek-v2/ :  sh outils/preparer-video.sh
set -e
SRC=assets/videos/evenement-bpifrance-original.mov
OUT=assets/web/evenement-bpifrance
CADRE="crop=1170:1400:0:20,scale=720:-2:out_range=tv"
ffmpeg -v error -y -i "$SRC" -an \
  -vf "$CADRE,fps=30" \
  -c:v libx264 -preset slow -crf 25 -profile:v high -pix_fmt yuv420p -movflags +faststart \
  "$OUT.mp4"
ffmpeg -v error -y -ss 4 -i "$SRC" -frames:v 1 \
  -vf "$CADRE" -c:v libwebp -quality 80 \
  "$OUT-affiche.webp"
