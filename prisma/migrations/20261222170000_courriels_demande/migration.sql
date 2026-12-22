-- Lien entre les courriels et la demande CRPA de la commune (la plus récente)
ALTER TABLE "Courriel" ADD COLUMN "demandeId" TEXT;
CREATE INDEX "Courriel_demandeId_idx" ON "Courriel"("demandeId");
ALTER TABLE "Courriel" ADD CONSTRAINT "Courriel_demandeId_fkey" FOREIGN KEY ("demandeId") REFERENCES "Demande"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "Courriel" c SET "demandeId" = (
  SELECT d."id" FROM "Demande" d WHERE d."communeCode" = c."communeCode" ORDER BY d."annee" DESC LIMIT 1
) WHERE c."communeCode" IS NOT NULL;
