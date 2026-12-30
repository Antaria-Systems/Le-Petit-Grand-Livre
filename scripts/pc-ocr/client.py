#!/usr/bin/env python3
"""Poste de traitement déporté (OCR) : se connecte à la passerelle en HTTPS avec certificat client, reçoit des
images de pages, les lit avec Tesseract et renvoie le texte (TSV). Rien n'est écrit sur disque (tmpfs)."""
import base64
import http.client, io, json, os, signal, ssl, subprocess, sys, tempfile, threading, time

HOTE = os.environ.get("PASSERELLE_HOTE", "")
PORT = int(os.environ.get("PASSERELLE_PORT", "8443"))
FILS = int(os.environ.get("FILS", "4"))
CERTS = os.environ.get("CERTS", "/certs")
MODELE = os.environ.get("MODELE", "/modele/best.onnx")
SEUIL = float(os.environ.get("SEUIL", "0.10"))   # bas : un humain vérifie tout, mieux vaut proposer trop que trop peu
TAILLE = 1280
arret = threading.Event()
session = None
if os.path.exists(MODELE):
    import numpy as np
    import onnxruntime as ort
    ort.disable_telemetry_events()   # aucune télémétrie, quel que soit le réseau du conteneur
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 250_000_000
    opts = ort.SessionOptions(); opts.intra_op_num_threads = int(os.environ.get("FILS_MODELE", "2"))
    session = ort.InferenceSession(MODELE, sess_options=opts, providers=["CPUExecutionProvider"])
    ENTREE = session.get_inputs()[0].name


def signatures(png: bytes):
    """Détecteur de signatures (YOLO exporté en ONNX) : [{x, y, l, h, c}] en coordonnées relatives (0 → 1), coin haut-gauche."""
    im = Image.open(io.BytesIO(png)).convert("RGB")
    W, H = im.size
    k = min(TAILLE / W, TAILLE / H)
    nw, nh = round(W * k), round(H * k)
    ox, oy = (TAILLE - nw) // 2, (TAILLE - nh) // 2
    toile = np.full((TAILLE, TAILLE, 3), 114, np.uint8)
    toile[oy:oy + nh, ox:ox + nw] = np.asarray(im.resize((nw, nh), Image.BILINEAR))
    sortie = session.run(None, {ENTREE: toile.transpose(2, 0, 1)[None].astype(np.float32) / 255})[0][0]
    if sortie.shape[0] > sortie.shape[1]:
        sortie = sortie.T                      # (4 + classes, ancres)
    boites, scores = sortie[:4].T, sortie[4].T  # classe 0 = signature
    garde = scores >= SEUIL
    boites, scores = boites[garde], scores[garde]
    x0, y0 = boites[:, 0] - boites[:, 2] / 2, boites[:, 1] - boites[:, 3] / 2
    x1, y1 = x0 + boites[:, 2], y0 + boites[:, 3]
    ordre, retenues = scores.argsort()[::-1], []
    while len(ordre):                          # suppression des doublons (IoU > 0,7, comme à l'évaluation)
        i = ordre[0]; retenues.append(i)
        iw = np.maximum(0, np.minimum(x1[i], x1[ordre[1:]]) - np.maximum(x0[i], x0[ordre[1:]]))
        ih = np.maximum(0, np.minimum(y1[i], y1[ordre[1:]]) - np.maximum(y0[i], y0[ordre[1:]]))
        inter = iw * ih
        iou = inter / ((x1[i] - x0[i]) * (y1[i] - y0[i]) + (x1[ordre[1:]] - x0[ordre[1:]]) * (y1[ordre[1:]] - y0[ordre[1:]]) - inter + 1e-9)
        ordre = ordre[1:][iou <= 0.7]
    rel = lambda v, o, d, n: float(min(1, max(0, (v - o) / k / n)))
    res = []
    for i in retenues:
        a, b, c, d = rel(x0[i], ox, k, W), rel(y0[i], oy, k, H), rel(x1[i], ox, k, W), rel(y1[i], oy, k, H)
        if c > a and d > b:
            res.append({"x": round(a, 5), "y": round(b, 5), "l": round(c - a, 5), "h": round(d - b, 5), "c": round(float(scores[i]), 3)})
    return res


def contexte():
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_3
    ctx.verify_mode = ssl.CERT_REQUIRED
    ctx.check_hostname = True
    ctx.load_verify_locations(f"{CERTS}/ca.crt")  # seule notre autorité est reconnue (épinglage)
    ctx.load_cert_chain(f"{CERTS}/poste.crt", f"{CERTS}/poste.key")
    return ctx


def lire(png: bytes, dpi: int):
    """Retourne (tsv, None) ou (None, message d'erreur)."""
    with tempfile.NamedTemporaryFile(suffix=".png", dir="/tmp") as f:
        f.write(png)
        f.flush()
        try:
            r = subprocess.run(
                ["tesseract", f.name, "stdout", "-l", "fra", "--dpi", str(dpi), "tsv"],
                capture_output=True, timeout=150, env={**os.environ, "OMP_THREAD_LIMIT": "1"},
            )
        except subprocess.TimeoutExpired:
            return None, "tesseract : délai dépassé"
    if r.returncode != 0:
        return None, ("tesseract : " + r.stderr.decode("utf8", "replace"))[:300]
    return r.stdout.decode("utf8", "replace"), None


def lire_pdf(jpg: bytes, dpi: int):
    """Page déjà occultée → PDF d'une page avec couche de texte invisible (même moteur que le serveur). Retourne (base64, None) ou (None, erreur)."""
    with tempfile.TemporaryDirectory(dir="/tmp") as d:
        entree = os.path.join(d, "page.jpg")
        with open(entree, "wb") as f:
            f.write(jpg)
        try:
            r = subprocess.run(["tesseract", entree, os.path.join(d, "sortie"), "-l", "fra", "--dpi", str(dpi), "pdf"],
                               capture_output=True, timeout=150, env={**os.environ, "OMP_THREAD_LIMIT": "1"})
        except subprocess.TimeoutExpired:
            return None, "tesseract : délai dépassé"
        if r.returncode != 0:
            return None, ("tesseract : " + r.stderr.decode("utf8", "replace"))[:300]
        with open(os.path.join(d, "sortie.pdf"), "rb") as f:
            return base64.b64encode(f.read()).decode("ascii"), None


def boucle(numero: int):
    ctx = contexte()
    pause = 2
    while not arret.is_set():
        try:
            c = http.client.HTTPSConnection(HOTE, PORT, context=ctx, timeout=40)
            c.request("GET", "/v1/tache")
            r = c.getresponse()
            corps = r.read()
            if r.status == 204:
                c.close(); pause = 2; continue
            if r.status != 200:
                print(f"[{numero}] passerelle : {r.status}", flush=True); c.close(); time.sleep(10); continue
            tache, dpi, mode = r.getheader("X-Tache"), int(r.getheader("X-Dpi") or 300), r.getheader("X-Mode") or "texte"
            c.close()
            t0 = time.time()
            if mode == "pdf":
                tsv, erreur = lire_pdf(corps, dpi)
            else:
                tsv, erreur = lire(corps, dpi)
            if mode != "pdf" and not erreur and session is not None:
                try:
                    tsv = json.dumps({"tsv": tsv, "signatures": signatures(corps)}, separators=(",", ":"))
                except Exception as e:                 # le détecteur ne doit jamais empêcher l'OCR : texte seul
                    print(f"[{numero}] détecteur de signatures : {type(e).__name__} {str(e)[:100]}", flush=True)
            c = http.client.HTTPSConnection(HOTE, PORT, context=ctx, timeout=40)
            c.request("POST", f"/v1/resultat/{tache}", body=(erreur if erreur else tsv).encode("utf8"),
                      headers={"X-Erreur": "1"} if erreur else {})
            c.getresponse().read(); c.close()
            print(f"[{numero}] page lue en {time.time() - t0:.1f} s" + (f" (ERREUR : {erreur})" if erreur else ""), flush=True)
            pause = 2
        except Exception as e:  # réseau coupé, serveur redémarré, certificat refusé…
            print(f"[{numero}] connexion impossible : {type(e).__name__} {str(e)[:120]} (nouvel essai dans {pause} s)", flush=True)
            arret.wait(pause)
            pause = min(pause * 2, 60)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "essai":   # python3 client.py essai <image> : affiche les signatures trouvées
        print(json.dumps(signatures(open(sys.argv[2], "rb").read()), indent=1)); return
    signal.signal(signal.SIGTERM, lambda *_: arret.set())
    signal.signal(signal.SIGINT, lambda *_: arret.set())
    print(f"Poste de traitement : {FILS} fils vers {HOTE}:{PORT} ; détecteur de signatures : {'actif (seuil ' + str(SEUIL) + ')' if session else 'absent'}", flush=True)
    fils = [threading.Thread(target=boucle, args=(i + 1,), daemon=True) for i in range(FILS)]
    for t in fils:
        t.start()
    while not arret.is_set():
        arret.wait(1)
    sys.exit(0)


main()
