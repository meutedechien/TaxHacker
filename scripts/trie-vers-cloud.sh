#!/bin/sh
# Envoie les pièces validées (data/trie/AAAA-MM-JJ …) au cloud de l'association, puis les retire du HP.
# Usage : trie-vers-cloud.sh <dossier trie> <remote rclone:chemin avec {annee}>
#   ex. trie-vers-cloud.sh ~/taxhacker/data/trie "tnt:Comptabilitée/{annee}/Trié"
# Déclenché dès qu'un fichier arrive (taxhacker-trie.path), + filet de sécurité toutes les heures (timer).
set -eu
src=$1; dest=$2
sleep 2 # laisser finir la copie
for annee in $(ls "$src" | grep -E '^[0-9]{4}-' | cut -c1-4 | sort -u); do
  rclone --config /home/emilien/.config/rclone/rclone.conf move "$src" "$(echo "$dest" | sed "s/{annee}/$annee/")" --include "/$annee-*" --delete-empty-src-dirs
done
