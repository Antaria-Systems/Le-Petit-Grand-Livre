-- Mesure d'audience anonyme : compteurs agrégés par jour, aucune donnée individuelle
CREATE TABLE "StatJour" (
    "jour" DATE NOT NULL,
    "vues" INTEGER NOT NULL DEFAULT 0,
    "visiteurs" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StatJour_pkey" PRIMARY KEY ("jour")
);
CREATE TABLE "StatPage" (
    "jour" DATE NOT NULL,
    "chemin" TEXT NOT NULL,
    "vues" INTEGER NOT NULL DEFAULT 0,
    "visiteurs" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StatPage_pkey" PRIMARY KEY ("jour","chemin")
);
CREATE TABLE "StatSource" (
    "jour" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "visites" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StatSource_pkey" PRIMARY KEY ("jour","source")
);
