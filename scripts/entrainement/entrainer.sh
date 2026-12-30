#!/bin/sh
# Entraînement du détecteur de signatures sur le PC (WSL, GPU). À lancer depuis WSL :
#   ./entrainer.sh <archive.7z> [epoques]      ex. ./entrainer.sh /mnt/c/Users/kerje/Documents/Entrainement\ LPGL/signatures-2026-12-30.7z
# - le jeu (pages d'originaux, donc données personnelles) est extrait dans ~/lpgl-entrainement, dossier privé du disque chiffré ;
# - l'entraînement tourne dans un conteneur SANS réseau (les poids de départ sont téléchargés avant, séparément) ;
# - ./entrainer.sh evaluer : rappel / précision à plusieurs seuils ; ./entrainer.sh exporter : crée best.onnx
# - ./entrainer.sh nettoyer   supprime le jeu extrait (à faire après l'entraînement ; le modèle, lui, ne contient pas les pages).
set -eu
umask 077
TRAV="$HOME/lpgl-entrainement"
IMAGE=ultralytics/ultralytics:latest
if [ "${1:-}" = "nettoyer" ]; then rm -rf "$TRAV/jeu"; echo "Jeu d'entraînement supprimé (le modèle reste dans $TRAV/runs)."; exit 0; fi
UTIL="--user $(id -u):$(id -g) -e HOME=/tmp -e YOLO_CONFIG_DIR=/tmp/yolo"
case "${1:-}" in
  evaluer)
    EVAL="$(cd "$(dirname "$0")" && pwd)/evaluer.py"
    [ -f "$EVAL" ] || { echo "evaluer.py introuvable à côté du script ($EVAL) : copiez-le depuis scripts/entrainement/ (et supprimez le dossier du même nom que Docker a pu créer : sudo rm -rf '$EVAL')"; exit 1; }
    # rappel / précision du meilleur modèle à plusieurs seuils (pages de validation)
    exec docker run --rm $UTIL --gpus all --network none --ipc=host --cap-drop ALL \
      -v "$TRAV/jeu:/jeu:ro" -v "$TRAV/runs:/runs:ro" -v "$EVAL:/scripts/evaluer.py:ro" \
      $IMAGE python /scripts/evaluer.py /runs/signatures/weights/best.pt ;;
  exporter) # modèle ONNX (sans carte graphique) pour le poste de traitement. Réseau autorisé seulement pour installer « onnx » :
    # ce conteneur ne voit que le modèle (aucune page, aucune donnée).
    docker run --rm $UTIL --cap-drop ALL --security-opt no-new-privileges -v "$TRAV/runs:/runs" -w /runs \
      $IMAGE sh -c 'pip install -q --target /tmp/lib onnx && PYTHONPATH=/tmp/lib yolo export model=/runs/signatures/weights/best.pt format=onnx imgsz=1280 simplify=False opset=17'
    ls -la "$TRAV/runs/signatures/weights/best.onnx"; exit 0 ;;
esac
ARCHIVE=${1:?indiquez le fichier .7z du jeu}; EPOQUES=${2:-120}
command -v 7z >/dev/null || { echo "Installez 7-Zip : sudo apt install p7zip-full"; exit 1; }
mkdir -p "$TRAV/poids" "$TRAV/runs"
if [ ! -d "$TRAV/jeu/images" ]; then
  printf "Mot de passe de l'archive : "; stty -echo; read -r MDP; stty echo; echo
  rm -rf "$TRAV/jeu.tmp"; mkdir -p "$TRAV/jeu.tmp"
  7z x -y -p"$MDP" -o"$TRAV/jeu.tmp" "$ARCHIVE" >/dev/null; unset MDP
  chmod -R u+rwX "$TRAV/jeu.tmp"   # 7-Zip extrait le .tar sans droit de lecture
  tar -xf "$TRAV/jeu.tmp/signatures.tar" -C "$TRAV/jeu.tmp"
  rm "$TRAV/jeu.tmp/signatures.tar"
  mv "$TRAV/jeu.tmp" "$TRAV/jeu"
fi
[ -d "$TRAV/jeu/images/train" ] || { echo "Jeu introuvable : extraction échouée"; exit 1; }
echo "Jeu : $(ls "$TRAV/jeu/images/train" | wc -l) pages d'apprentissage, $(ls "$TRAV/jeu/images/val" | wc -l) de validation"
# Les deux conteneurs tournent avec VOTRE utilisateur (pas root) : fichiers lisibles des deux côtés, aucune capacité nécessaire.
UTIL="--user $(id -u):$(id -g) -e HOME=/tmp -e YOLO_CONFIG_DIR=/tmp/yolo"
rm -f "$TRAV/poids/yolo11s.pt"
# Chemin du jeu tel qu'il est vu dans le conteneur (le chemin relatif du fichier d'origine n'est pas résolu au bon endroit)
printf 'path: /jeu\ntrain: images/train\nval: images/val\nnames:\n  0: signature\n  1: nom_en_ligne\n' > "$TRAV/jeu/signatures.yaml"
# 1) poids de départ (réseau autorisé, aucune donnée montée)
docker run --rm $UTIL -v "$TRAV/poids:/poids" -w /poids $IMAGE sh -c 'yolo settings sync=False >/dev/null 2>&1; python -c "from ultralytics import YOLO; YOLO(\"yolo11s.pt\")"'
# 2) entraînement : GPU, sans réseau
docker run --rm $UTIL --gpus all --network none --ipc=host --cap-drop ALL --security-opt no-new-privileges \
  -v "$TRAV/jeu:/jeu" -v "$TRAV/poids:/poids:ro" -v "$TRAV/runs:/runs" -e YOLO_OFFLINE=1 \
  $IMAGE sh -c "yolo settings sync=False >/dev/null 2>&1; yolo detect train model=/poids/yolo11s.pt data=/jeu/signatures.yaml imgsz=1280 epochs=$EPOQUES batch=4 workers=4 patience=30 fliplr=0 flipud=0 degrees=2 project=/runs name=signatures exist_ok=True"
echo
echo "Terminé. Modèle : $TRAV/runs/signatures/weights/best.pt ; courbes : $TRAV/runs/signatures/results.png"
echo "Pensez à supprimer le jeu : ./entrainer.sh nettoyer"
