-- Espace de validation par la mairie (accès protégé par mot de passe, avis document par document)
CREATE TYPE "DecisionMairie" AS ENUM ('VALIDE', 'REFUSE');

CREATE TABLE "AccesMairie" (
    "id" TEXT NOT NULL,
    "communeCode" TEXT NOT NULL,
    "hashMdp" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "revoqueLe" TIMESTAMP(3),
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "bloqueJusqua" TIMESTAMP(3),
    "derniereVisiteLe" TIMESTAMP(3),
    "commentaire" TEXT,

    CONSTRAINT "AccesMairie_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AvisMairie" (
    "id" TEXT NOT NULL,
    "accesId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "decision" "DecisionMairie" NOT NULL,
    "commentaire" TEXT,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AvisMairie_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AccesMairie_communeCode_idx" ON "AccesMairie"("communeCode");
CREATE UNIQUE INDEX "AvisMairie_accesId_documentId_key" ON "AvisMairie"("accesId", "documentId");

ALTER TABLE "AccesMairie" ADD CONSTRAINT "AccesMairie_communeCode_fkey" FOREIGN KEY ("communeCode") REFERENCES "Commune"("code") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AvisMairie" ADD CONSTRAINT "AvisMairie_accesId_fkey" FOREIGN KEY ("accesId") REFERENCES "AccesMairie"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AvisMairie" ADD CONSTRAINT "AvisMairie_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
