#!/bin/sh
# Lance le poste de traitement sur le PC (dans WSL). Isolé : système de fichiers en lecture seule, aucun dossier
# monté sauf les certificats (lecture seule), aucune capacité, utilisateur sans privilège, ressources limitées.
#   ./lancer.sh        construit l'image puis lance le poste (Ctrl+C pour arrêter)
# Variables : PASSERELLE_HOTE (obligatoire), FILS (4 par défaut), DOSSIER_CERTS (~/lpgl-pc par défaut)
set -eu
: "${PASSERELLE_HOTE:?indiquez PASSERELLE_HOTE=secure.lpgl.antaria-systems.fr}"
DOSSIER_CERTS=${DOSSIER_CERTS:-$HOME/lpgl-pc}
ICI=$(cd "$(dirname "$0")" && pwd)
docker build -q -t lpgl-poste-ocr "$ICI" >/dev/null
exec docker run --rm --name lpgl-poste-ocr \
  --read-only --tmpfs /tmp:size=1g,mode=1777 \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 200 \
  --memory 8g --cpus "${CPUS:-6}" \
  --user "$(id -u):$(id -g)" \
  -e PASSERELLE_HOTE="$PASSERELLE_HOTE" -e FILS="${FILS:-4}" \
  -v "$DOSSIER_CERTS/ca.crt:/certs/ca.crt:ro" \
  -v "$DOSSIER_CERTS/pc-timeo.crt:/certs/poste.crt:ro" \
  -v "$DOSSIER_CERTS/pc-timeo.key:/certs/poste.key:ro" \
  ${DOCKER_EXTRA:-} lpgl-poste-ocr
