"""Rappel et précision du détecteur sur les pages de validation, à plusieurs seuils de confiance (IoU >= 0,5).
Un seuil bas propose plus de zones (dont des fausses à écarter) et en retrouve davantage : utile quand un humain vérifie tout."""
import glob, os, sys
from ultralytics import YOLO

JEU, MODELE = "/jeu", sys.argv[1]
NOMS = {0: "signature", 1: "nom_en_ligne"}

def iou(a, b):
    ax0, ay0, ax1, ay1 = a[0]-a[2]/2, a[1]-a[3]/2, a[0]+a[2]/2, a[1]+a[3]/2
    bx0, by0, bx1, by1 = b[0]-b[2]/2, b[1]-b[3]/2, b[0]+b[2]/2, b[1]+b[3]/2
    w, h = max(0, min(ax1, bx1)-max(ax0, bx0)), max(0, min(ay1, by1)-max(ay0, by0))
    i = w*h
    return i / (a[2]*a[3] + b[2]*b[3] - i + 1e-9)

verite = {}
for f in glob.glob(f"{JEU}/labels/val/*.txt"):
    n = os.path.basename(f)[:-4]
    verite[n] = [(int(l.split()[0]), [float(x) for x in l.split()[1:]]) for l in open(f) if l.strip()]
model = YOLO(MODELE)
preds = {}
for r in model.predict([f"{JEU}/images/val/{n}.jpg" for n in verite], imgsz=1280, conf=0.03, verbose=False, stream=True):
    n = os.path.basename(r.path)[:-4]
    preds[n] = [(int(c), float(s), xywh) for c, s, xywh in zip(r.boxes.cls.tolist(), r.boxes.conf.tolist(), r.boxes.xywhn.tolist())]

print(f"{'classe':14} {'seuil':>6} {'rappel':>7} {'précision':>10} {'fausses/page':>13}")
for cl in (0, 1):
    for seuil in (0.03, 0.05, 0.10, 0.25, 0.40):
        vp = fn = fp = 0
        for n, gts in verite.items():
            ps = [p for p in preds.get(n, []) if p[0] == cl and p[1] >= seuil]
            pris = set()
            for c, gt in gts:
                if c != cl: continue
                ok = [i for i, p in enumerate(ps) if i not in pris and iou(gt, p[2]) >= 0.5]
                if ok: vp += 1; pris.add(ok[0])
                else: fn += 1
            fp += len(ps) - len(pris)
        r = vp / max(1, vp+fn); p = vp / max(1, vp+fp)
        print(f"{NOMS[cl]:14} {seuil:>6.2f} {r:>7.0%} {p:>10.0%} {fp/len(verite):>13.2f}")
