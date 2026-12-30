"""Modèle de suggestion de catégorie d'un document, à partir de son texte (TF-IDF + régression logistique).
Entrée : un dossier de textes (<id>.txt) et index.txt (« id|commune|catégorie »). Sortie : modele-categorie.json,
lu par src/lib/traitement/categorie.ts (même découpage en mots, même formules : voir ce fichier).
Évaluation : validation croisée par commune (la commune testée n'est jamais dans l'apprentissage)."""
import collections, json, re, sys
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

ENTREE, SORTIE = sys.argv[1], sys.argv[2]
MOT = r"[a-zàâäçéèêëîïôöùûüÿœæ0]{2,}"
def prep(t):
    return re.sub(r"\d+", "0", t.lower())
def tete(t):
    return " ".join(l.strip() for l in t.splitlines() if l.strip())[:500]
def vecteur(extrait, max_features):
    return TfidfVectorizer(preprocessor=lambda t: prep(extrait(t)), token_pattern=MOT, ngram_range=(1, 2), sublinear_tf=True, min_df=2, max_features=max_features)

docs = []
for l in open(f"{ENTREE}/index.txt"):
    i, commune, cat = l.strip().split("|")
    t = open(f"{ENTREE}/{i}.txt", errors="ignore").read()
    if len(t.strip()) >= 40: docs.append((commune, cat, t))
y = np.array([d[1] for d in docs]); g = np.array([d[0] for d in docs]); textes = [d[2] for d in docs]

def entrainer(idx):
    corps, haut = vecteur(lambda t: t, 8000), vecteur(tete, 2000)
    X = np.hstack([corps.fit_transform([textes[i] for i in idx]).toarray(), haut.fit_transform([textes[i] for i in idx]).toarray()])
    m = LogisticRegression(C=20, max_iter=3000, class_weight="balanced").fit(X, y[idx])
    return corps, haut, m

def predire(corps, haut, m, idx):
    X = np.hstack([corps.transform([textes[i] for i in idx]).toarray(), haut.transform([textes[i] for i in idx]).toarray()])
    p = m.predict_proba(X); return m.classes_[p.argmax(1)], p.max(1)

pred = np.empty(len(docs), dtype=object); conf = np.zeros(len(docs))
for tr, te in GroupKFold(n_splits=6).split(y, y, g):
    pred[te], conf[te] = predire(*entrainer(tr), te)
print(f"documents : {len(docs)} ; exactitude sur communes jamais vues : {np.mean(pred == y):.0%}")
for s in (0.4, 0.5, 0.6):
    k = conf >= s; print(f"  seuil {s}: suggestion pour {k.mean():.0%} des documents, exacte dans {np.mean(pred[k] == y[k]):.0%} des cas")

corps, haut, m = entrainer(np.arange(len(docs)))   # modèle final : tous les documents
def exporter(v):
    idf = v.idf_
    return {"termes": {t: [int(i), round(float(idf[i]), 4)] for t, i in v.vocabulary_.items()}, "n": len(v.vocabulary_)}
json.dump({
    "classes": list(m.classes_), "mot": MOT,
    "corps": exporter(corps), "tete": exporter(haut),
    "coef": [[round(float(x), 4) for x in row] for row in m.coef_], "biais": [round(float(x), 4) for x in m.intercept_],
}, open(SORTIE, "w"), ensure_ascii=False, separators=(",", ":"))
print("modèle écrit :", SORTIE)

# Contrôle de parité avec l'implémentation TypeScript (mêmes documents, mêmes probabilités)
ids = [l.split("|")[0] for l in open(f"{ENTREE}/index.txt")]
echant = list(range(0, len(docs), max(1, len(docs) // 12)))[:12]
X = np.hstack([corps.transform([textes[i] for i in echant]).toarray(), haut.transform([textes[i] for i in echant]).toarray()])
p = m.predict_proba(X)
json.dump([[ids[i], str(m.classes_[p[k].argmax()]), round(float(p[k].max()), 4)] for k, i in enumerate(echant)], open(SORTIE + ".parite", "w"))
