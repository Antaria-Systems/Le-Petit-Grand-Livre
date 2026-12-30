#!/bin/sh
# Lance le poste de traitement sur le PC (dans WSL). Isolé : système de fichiers en lecture seule, aucun dossier
# monté sauf les certificats (lecture seule), aucune capacité, utilisateur sans privilège, ressources limitées.
#   ./lancer.sh        construit l'image puis lance le poste au premier plan (Ctrl+C pour arrêter)
#   ./lancer.sh -d     le lance en arrière-plan, relancé automatiquement avec Docker Desktop
#   ./lancer.sh arret  l'arrête et supprime le lancement automatique ;  ./lancer.sh etat  affiche son journal
# Variables : PASSERELLE_HOTE (obligatoire), SEUIL (0,10 : seuil du détecteur de signatures), FILS (4 par défaut), DOSSIER_CERTS (~/lpgl-pc par défaut)
set -eu
DOSSIER_MODELE=${DOSSIER_MODELE:-$HOME/lpgl-entrainement/runs/signatures/weights}
MONTAGE_MODELE=""; [ -f "$DOSSIER_MODELE/best.onnx" ] && MONTAGE_MODELE="-v $DOSSIER_MODELE/best.onnx:/modele/best.onnx:ro"
case "${1:-}" in
  essai)  # ./lancer.sh essai <image.jpg> : signatures trouvées dans une page, sans connexion au serveur
    docker build -q -t lpgl-poste-ocr "$(cd "$(dirname "$0")" && pwd)" >/dev/null
    exec docker run --rm --network none --read-only --tmpfs /tmp --cap-drop ALL --user "$(id -u):$(id -g)" $MONTAGE_MODELE \
      -v "$(realpath "$2"):/page.jpg:ro" lpgl-poste-ocr essai /page.jpg ;;
  arret) docker rm -f lpgl-poste-ocr; exit 0 ;;
  etat) docker ps --filter name=lpgl-poste-ocr --format '{{.Status}}'; exec docker logs --tail 20 lpgl-poste-ocr ;;
esac
: "${PASSERELLE_HOTE:?indiquez PASSERELLE_HOTE=secure.lpgl.antaria-systems.fr}"
DOSSIER_CERTS=${DOSSIER_CERTS:-$HOME/lpgl-pc}
ICI=$(cd "$(dirname "$0")" && pwd)
docker build -q -t lpgl-poste-ocr "$ICI" >/dev/null
if [ "${1:-}" = "-d" ]; then MODE="-d --restart unless-stopped"; docker rm -f lpgl-poste-ocr >/dev/null 2>&1 || true; else MODE="--rm"; fi
exec docker run $MODE --name lpgl-poste-ocr \
  --read-only --tmpfs /tmp:size=1g,mode=1777 \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 200 \
  --memory 8g --cpus "${CPUS:-6}" \
  --user "$(id -u):$(id -g)" \
  -e PASSERELLE_HOTE="$PASSERELLE_HOTE" -e FILS="${FILS:-4}" \
  -v "$DOSSIER_CERTS/ca.crt:/certs/ca.crt:ro" \
  -v "$DOSSIER_CERTS/pc-timeo.crt:/certs/poste.crt:ro" \
  -v "$DOSSIER_CERTS/pc-timeo.key:/certs/poste.key:ro" \
  $MONTAGE_MODELE ${DOCKER_EXTRA:-} lpgl-poste-ocr
