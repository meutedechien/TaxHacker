#!/bin/sh
# Envoie les pièces validées (data/trie/<année>/…) au cloud de l'association, puis les retire du HP.
# Usage : trie-vers-cloud.sh <dossier trie> <remote rclone:chemin avec {annee}>
#   ex. trie-vers-cloud.sh ~/taxhacker/data/trie "tnt:Comptabilitée/{annee}/Trié"
# Lancé toutes les 5 min par le timer systemd taxhacker-trie.timer.
set -eu
src=$1; dest=$2
for d in "$src"/*/; do
  [ -d "$d" ] || continue
  annee=$(basename "$d")
  rclone --config /home/emilien/.config/rclone/rclone.conf move "$d" "$(echo "$dest" | sed "s/{annee}/$annee/")" --min-age 30s
done
