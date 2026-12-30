#!/usr/bin/env python3
"""Poste de traitement déporté (OCR) : se connecte à la passerelle en HTTPS avec certificat client, reçoit des
images de pages, les lit avec Tesseract et renvoie le texte (TSV). Rien n'est écrit sur disque (tmpfs)."""
import http.client, os, signal, ssl, subprocess, sys, tempfile, threading, time

HOTE = os.environ["PASSERELLE_HOTE"]
PORT = int(os.environ.get("PASSERELLE_PORT", "8443"))
FILS = int(os.environ.get("FILS", "4"))
CERTS = os.environ.get("CERTS", "/certs")
arret = threading.Event()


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
            tache, dpi = r.getheader("X-Tache"), int(r.getheader("X-Dpi") or 300)
            c.close()
            t0 = time.time()
            tsv, erreur = lire(corps, dpi)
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
    signal.signal(signal.SIGTERM, lambda *_: arret.set())
    signal.signal(signal.SIGINT, lambda *_: arret.set())
    print(f"Poste de traitement : {FILS} fils vers {HOTE}:{PORT}", flush=True)
    fils = [threading.Thread(target=boucle, args=(i + 1,), daemon=True) for i in range(FILS)]
    for t in fils:
        t.start()
    while not arret.is_set():
        arret.wait(1)
    sys.exit(0)


main()
