#!/bin/sh
# Régénère les documents et visuels de l'espace presse (public/presse) à partir d'un site en marche :
# communiqué et dossier de presse (PDF), captures, logos, kit visuels (ZIP). À relancer quand les
# chiffres ou les textes changent, puis commiter public/presse.
#   scripts/presse/generer.sh [adresse du site]      (défaut : http://127.0.0.1:3000, « npm run dev »)
set -eu
cd "$(dirname "$0")/../.."
BASE=${1:-http://127.0.0.1:3000}
TRAVAIL=$(mktemp -d)
trap 'rm -rf "$TRAVAIL"' EXIT
cp scripts/presse/generer.mjs "$TRAVAIL/"
docker run --rm --network host --memory 1g \
  -v "$TRAVAIL":/travail -v "$PWD/public/presse":/sortie -v "$PWD/src/app/icon.svg":/icone.svg:ro -w /travail \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  sh -c "npm i --silent --no-audit --no-fund playwright@1.65.1 jszip@3.10.1 >/dev/null && node generer.mjs '$BASE'"
