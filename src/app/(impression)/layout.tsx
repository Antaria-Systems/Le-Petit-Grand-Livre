import type { Metadata } from "next";
import "./impression.css";

// Versions imprimables des documents de presse : la page Presse renvoie vers leurs PDF.
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function LayoutImpression({ children }: { children: React.ReactNode }) {
  return <div className="pr-presse-fond">{children}</div>;
}
