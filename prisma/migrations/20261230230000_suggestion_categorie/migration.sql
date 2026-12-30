-- Suggestion automatique de catégorie (modèle appris sur le texte du document)
ALTER TABLE "Document" ADD COLUMN "categorieSuggeree" "CategorieDocument",
ADD COLUMN "categorieScore" DOUBLE PRECISION;
