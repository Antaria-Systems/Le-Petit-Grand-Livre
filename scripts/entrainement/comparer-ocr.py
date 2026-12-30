"""Compare des moteurs de lecture (OCR) sur le jeu de test : temps par page, et part des zones validées (coordonnées
personnelles, données bancaires) dont le texte lu ressemble à ce qu'elles contiennent.
  python comparer-ocr.py tesseract  <jeu> <sortie.json>     (image du poste : Tesseract « best », processeur)
  python comparer-ocr.py doctr      <jeu> <sortie.json>     (image Ultralytics + python-doctr, carte graphique)
  python comparer-ocr.py comparer   <jeu> <a.json> <b.json> (rapport)
Un « mot » = {t: texte, x, y, l, h} en coordonnées relatives (0 → 1, coin haut-gauche)."""
import json, os, re, subprocess, sys, tempfile, time

MODE, JEU = sys.argv[1], sys.argv[2]
META = json.load(open(f"{JEU}/zones.json"))

def tesseract():
    res = {}
    for m in META:
        img = f"{JEU}/pages/{m['n']}.png"
        t0 = time.time()
        tsv = subprocess.run(["tesseract", img, "stdout", "-l", "fra", "--dpi", "300", "tsv"], capture_output=True, text=True, env={**os.environ, "OMP_THREAD_LIMIT": "1"}).stdout
        dt = time.time() - t0
        L = H = 1
        mots = []
        rows = [l.split("\t") for l in tsv.split("\n")[1:] if l.count("\t") >= 11]
        for c in rows:
            if c[0] == "1": L, H = float(c[8]), float(c[9])
        for c in rows:
            if c[0] == "5" and c[11].strip():
                mots.append({"t": c[11].strip(), "x": int(c[6]) / L, "y": int(c[7]) / H, "l": int(c[8]) / L, "h": int(c[9]) / H})
        res[m["n"]] = {"s": dt, "mots": mots}
        print(f"tesseract page {m['n']}: {dt:.1f} s, {len(mots)} mots", flush=True)
    return res

def doctr():
    import torch
    from doctr.io import DocumentFile
    from doctr.models import ocr_predictor
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    modele = ocr_predictor(det_arch="db_resnet50", reco_arch="crnn_vgg16_bn", pretrained=True).to(dev)
    print("docTR sur", dev, flush=True)
    res = {}
    modele(DocumentFile.from_images(f"{JEU}/pages/{META[0]['n']}.png"))   # échauffement (chargement CUDA)
    for m in META:
        img = DocumentFile.from_images(f"{JEU}/pages/{m['n']}.png")
        torch.cuda.synchronize() if dev == "cuda" else None
        t0 = time.time()
        r = modele(img)
        torch.cuda.synchronize() if dev == "cuda" else None
        dt = time.time() - t0
        mots = []
        for bloc in r.pages[0].blocks:
            for ligne in bloc.lines:
                for w in ligne.words:
                    (x0, y0), (x1, y1) = w.geometry
                    mots.append({"t": w.value, "x": x0, "y": y0, "l": x1 - x0, "h": y1 - y0})
        res[m["n"]] = {"s": dt, "mots": mots}
        print(f"doctr page {m['n']}: {dt:.2f} s, {len(mots)} mots", flush=True)
    return res

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
def chiffres(t): return re.sub(r"\D", "", t)
def plausible(motif, texte):
    """Le texte lu dans la zone ressemble-t-il à ce qu'elle est censée contenir ?"""
    t = texte.replace(" ", "")
    if motif == "DONNEES_BANCAIRES":
        return len(re.sub(r"[^A-Za-z0-9]", "", t)) >= 14 and len(chiffres(t)) >= 8
    return bool(EMAIL.search(texte)) or len(chiffres(texte)) >= 9 or bool(re.search(r"\b\d{1,3}\s*(bis|ter)?\s*,?\s*(rue|avenue|av|chemin|impasse|route|place|all[ée]e|bd|boulevard)\b", texte, re.I))

def lu(mots, z):
    """Texte des mots dont le centre tombe dans la zone (marge de 1 %), dans l'ordre de lecture."""
    dedans = [w for w in mots if z["x"] - 0.01 <= w["x"] + w["l"] / 2 <= z["x"] + z["l"] + 0.01 and z["y"] - 0.01 <= w["y"] + w["h"] / 2 <= z["y"] + z["h"] + 0.01]
    dedans.sort(key=lambda w: (round(w["y"], 2), w["x"]))
    return " ".join(w["t"] for w in dedans)

def comparer(fichiers):
    moteurs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in fichiers}
    print(f"{'moteur':12} {'s/page':>7} {'mots/page':>10}   zones retrouvées : manuelles   automatiques")
    for nom, r in moteurs.items():
        sec = sum(v["s"] for v in r.values()) / len(r)
        mots = sum(len(v["mots"]) for v in r.values()) / len(r)
        stat = {"MANUEL": [0, 0], "AUTO": [0, 0]}
        for m in META:
            for z in m["zones"]:
                stat[z["source"]][1] += 1
                if plausible(z["motif"], lu(r[str(m["n"])]["mots"], z)): stat[z["source"]][0] += 1
        f = lambda s: f"{s[0]}/{s[1]} ({100*s[0]//max(1,s[1])} %)"
        print(f"{nom:12} {sec:>7.2f} {mots:>10.0f}                    {f(stat['MANUEL']):>16} {f(stat['AUTO']):>16}")
    # Les moteurs font des erreurs différentes : la zone compte comme retrouvée si l'un OU l'autre la lit bien
    stat = {"MANUEL": [0, 0], "AUTO": [0, 0]}
    for m in META:
        for z in m["zones"]:
            stat[z["source"]][1] += 1
            if any(plausible(z["motif"], lu(r[str(m["n"])]["mots"], z)) for r in moteurs.values()): stat[z["source"]][0] += 1
    f = lambda s: f"{s[0]}/{s[1]} ({100*s[0]//max(1,s[1])} %)"
    print(f"{'les deux':12} {'':>7} {'':>10}                    {f(stat['MANUEL']):>16} {f(stat['AUTO']):>16}   (zone lue par l'un ou l'autre)")

if MODE == "comparer": comparer(sys.argv[3:])
else:
    json.dump({"tesseract": tesseract, "doctr": doctr}[MODE](), open(sys.argv[3], "w"))
