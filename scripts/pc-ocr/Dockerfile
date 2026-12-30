# Poste de traitement déporté : Tesseract (modèle précis « tessdata_best ») + client de la passerelle.
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr python3 python3-venv ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
# Détecteur de signatures : exécution du modèle ONNX sur processeur (aucune carte graphique nécessaire)
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir onnxruntime numpy pillow
# Modèle français précis (empreinte vérifiée), à la place du modèle rapide fourni par Debian
RUN curl -fsSL -o /usr/share/tesseract-ocr/5/tessdata/fra.traineddata https://github.com/tesseract-ocr/tessdata_best/raw/4.1.0/fra.traineddata \
 && echo "907743d98915c91a3906dfbf6e48b97598346698fe53aaa797e1a064ffcac913  /usr/share/tesseract-ocr/5/tessdata/fra.traineddata" | sha256sum -c -
COPY client.py /usr/local/bin/client.py
RUN chmod 755 /usr/local/bin/client.py
ENTRYPOINT ["/opt/venv/bin/python", "/usr/local/bin/client.py"]
