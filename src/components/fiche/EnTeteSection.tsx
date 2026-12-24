import { Ico, type NomIco } from "@/components/Icones";

const PAR_ID: Record<string, NomIco> = {
  "titre-essentiel": "etoile",
  "titre-budget": "euro",
  "titre-elus": "personnes",
  "titre-travaux": "marteau",
  "titre-documents": "fichier",
  "titre-origine": "livre",
  "titre-alentours": "carte",
};

export function EnTeteSection({
  id,
  surtitre,
  titre,
  description,
  children,
}: {
  id: string;
  surtitre: string;
  titre: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="section-entete">
      <div>
        <p className="surtitre">{surtitre}</p>
        <h2 id={id}>{PAR_ID[id] && <Ico nom={PAR_ID[id]} />}{titre}</h2>
        {description && <p className="section-description">{description}</p>}
      </div>
      {children && <div className="section-actions">{children}</div>}
    </header>
  );
}
