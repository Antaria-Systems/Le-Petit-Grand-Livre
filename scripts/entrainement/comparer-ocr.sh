#!/bin/sh
# Compare Tesseract (processeur) et docTR (carte graphique) sur le jeu de test OCR. À lancer depuis WSL :
#   ./comparer-ocr.sh <archive ocr-….7z>        extrait le jeu (mot de passe demandé), lance les deux moteurs, affiche le rapport
#   ./comparer-ocr.sh nettoyer                  supprime le jeu extrait (pages d'originaux) et les résultats
# Conteneurs sans réseau pour tout ce qui touche aux pages ; le réseau n'est ouvert que pour installer docTR et ses poids (sans page).
set -eu
umask 077
TRAV="$HOME/lpgl-entrainement"; ICI=$(cd "$(dirname "$0")" && pwd)
IMAGE=ultralytics/ultralytics:latest
UTIL="--user $(id -u):$(id -g) -e HOME=/tmp"
if [ "${1:-}" = "nettoyer" ]; then rm -rf "$TRAV/ocr" "$TRAV/ocr-resultats"; echo "Jeu de test OCR supprimé."; exit 0; fi
if [ "${1:-}" = "rapport" ]; then   # recalcule le rapport à partir des résultats déjà obtenus
  exec docker run --rm $UTIL --network none --cap-drop ALL --entrypoint /opt/venv/bin/python -v "$ICI/comparer-ocr.py:/scripts/comparer-ocr.py:ro" -v "$TRAV/ocr:/ocr:ro" -v "$TRAV/ocr-resultats:/out:ro" lpgl-poste-ocr /scripts/comparer-ocr.py comparer /ocr /out/tesseract.json /out/doctr.json
fi
ARCHIVE=${1:?indiquez le fichier ocr-….7z}
[ -f "$ICI/comparer-ocr.py" ] || { echo "comparer-ocr.py introuvable à côté du script"; exit 1; }
command -v 7z >/dev/null || { echo "Installez 7-Zip : sudo apt install p7zip-full"; exit 1; }
mkdir -p "$TRAV/ocr-resultats" "$TRAV/doctr-libs"
if [ ! -d "$TRAV/ocr/pages" ]; then
  printf "Mot de passe de l'archive : "; stty -echo; read -r MDP; stty echo; echo
  rm -rf "$TRAV/ocr.tmp"; mkdir -p "$TRAV/ocr.tmp"
  7z x -y -p"$MDP" -o"$TRAV/ocr.tmp" "$ARCHIVE" >/dev/null; unset MDP
  chmod -R u+rwX "$TRAV/ocr.tmp"; tar -xf "$TRAV/ocr.tmp/ocr.tar" -C "$TRAV/ocr.tmp"; rm "$TRAV/ocr.tmp/ocr.tar"; mv "$TRAV/ocr.tmp" "$TRAV/ocr"
fi
[ -d "$TRAV/ocr/pages" ] || { echo "Extraction échouée"; exit 1; }
echo "Jeu : $(ls "$TRAV/ocr/pages" | wc -l) pages"
SCRIPT="-v $ICI/comparer-ocr.py:/scripts/comparer-ocr.py:ro"
DONNEES="-v $TRAV/ocr:/ocr:ro -v $TRAV/ocr-resultats:/out"
echo "== Tesseract (processeur) =="
docker build -q -t lpgl-poste-ocr "$ICI/../pc-ocr" >/dev/null 2>&1 || true
if [ -f "$TRAV/ocr-resultats/tesseract.json" ]; then echo "(résultat déjà calculé)"; else
docker run --rm $UTIL --network none --cap-drop ALL --entrypoint /opt/venv/bin/python $SCRIPT $DONNEES lpgl-poste-ocr /scripts/comparer-ocr.py tesseract /ocr /out/tesseract.json | tail -3
fi
echo "== docTR : installation (réseau autorisé, aucune page montée) =="
docker run --rm $UTIL --cap-drop ALL -e PYTHONUSERBASE=/libs -e DOCTR_CACHE_DIR=/libs/cache -e PIP_USER=1 -v "$TRAV/doctr-libs:/libs" $IMAGE \
  sh -c 'pip install -q python-doctr 2>&1 | tail -1; pip uninstall -y -q opencv-python 2>&1 | tail -1; pip install -q opencv-python-headless 2>&1 | tail -1; python -c "from doctr.models import ocr_predictor; ocr_predictor(det_arch=\"db_resnet50\", reco_arch=\"crnn_vgg16_bn\", pretrained=True); print(\"poids téléchargés\")"'
echo "== docTR (carte graphique, sans réseau) =="
docker run --rm $UTIL --gpus all --network none --ipc=host --cap-drop ALL -e PYTHONUSERBASE=/libs -e DOCTR_CACHE_DIR=/libs/cache -v "$TRAV/doctr-libs:/libs:ro" $SCRIPT $DONNEES $IMAGE \
  python /scripts/comparer-ocr.py doctr /ocr /out/doctr.json | tail -3
echo "== Rapport =="
docker run --rm $UTIL --network none --cap-drop ALL --entrypoint /opt/venv/bin/python $SCRIPT $DONNEES lpgl-poste-ocr /scripts/comparer-ocr.py comparer /ocr /out/tesseract.json /out/doctr.json
echo; echo "Supprimez ensuite le jeu (pages d'originaux) : ./comparer-ocr.sh nettoyer"
