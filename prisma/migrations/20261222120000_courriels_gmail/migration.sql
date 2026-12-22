-- Connexion Gmail en lecture seule et courriels de la plateforme synchronisés
CREATE TABLE "ConnexionGmail" (
    "id" TEXT NOT NULL DEFAULT 'principale',
    "email" TEXT NOT NULL,
    "jetonChiffre" TEXT NOT NULL,
    "portees" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "derniereSyncLe" TIMESTAMP(3),
    "derniereErreur" TEXT,
    CONSTRAINT "ConnexionGmail_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Courriel" (
    "id" TEXT NOT NULL,
    "gmailId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "de" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "cc" TEXT NOT NULL DEFAULT '',
    "sujet" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "corps" TEXT NOT NULL,
    "libelles" TEXT[],
    "sortant" BOOLEAN NOT NULL DEFAULT false,
    "pieces" JSONB NOT NULL DEFAULT '[]',
    "communeCode" TEXT,
    "traite" BOOLEAN NOT NULL DEFAULT false,
    "traiteLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Courriel_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Courriel_gmailId_key" ON "Courriel"("gmailId");
CREATE INDEX "Courriel_date_idx" ON "Courriel"("date");
CREATE INDEX "Courriel_communeCode_date_idx" ON "Courriel"("communeCode", "date");
CREATE INDEX "Courriel_threadId_idx" ON "Courriel"("threadId");

ALTER TABLE "Courriel" ADD CONSTRAINT "Courriel_communeCode_fkey" FOREIGN KEY ("communeCode") REFERENCES "Commune"("code") ON DELETE SET NULL ON UPDATE CASCADE;
