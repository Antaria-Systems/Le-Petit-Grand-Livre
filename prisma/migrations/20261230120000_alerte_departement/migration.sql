-- Alerte « prévenez-moi quand mon département sera couvert »
CREATE TABLE "InscriptionDepartement" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "departementCode" TEXT NOT NULL,
    "jeton" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmationEnvoyeeLe" TIMESTAMP(3),
    "confirmeLe" TIMESTAMP(3),

    CONSTRAINT "InscriptionDepartement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InscriptionDepartement_jeton_key" ON "InscriptionDepartement"("jeton");
CREATE UNIQUE INDEX "InscriptionDepartement_email_departementCode_key" ON "InscriptionDepartement"("email", "departementCode");
CREATE INDEX "InscriptionDepartement_departementCode_confirmeLe_idx" ON "InscriptionDepartement"("departementCode", "confirmeLe");

ALTER TABLE "InscriptionDepartement" ADD CONSTRAINT "InscriptionDepartement_departementCode_fkey" FOREIGN KEY ("departementCode") REFERENCES "Departement"("code") ON DELETE CASCADE ON UPDATE CASCADE;
