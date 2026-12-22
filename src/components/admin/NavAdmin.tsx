"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const trait = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icone = ({ children }: { children: ReactNode }) => (
  <svg className="admin-icone" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...trait}>
    {children}
  </svg>
);

const LIENS: { href: string; libelle: string; icone: ReactNode; exact?: boolean }[] = [
  { href: "/admin", libelle: "Tableau de bord", exact: true, icone: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></> },
  { href: "/admin/regions", libelle: "Territoires", icone: <><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></> },
  { href: "/admin/explorer", libelle: "Explorer", icone: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></> },
  { href: "/admin/demandes", libelle: "Demandes", icone: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></> },
  { href: "/admin/courriels", libelle: "Courriels", icone: <><path d="M4 4h16v12H5.2L4 17.2z" /><path d="M8 9h8M8 12h5" /></> },
  { href: "/admin/documents", libelle: "Documents", icone: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></> },
  { href: "/admin/statistiques", libelle: "Audience", icone: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></> },
  { href: "/admin/depot", libelle: "Déposer", icone: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></> },
];

/** Navigation d'administration : la page courante est repérée (aria-current) et mise en avant. */
export function NavAdmin() {
  const chemin = usePathname();
  return (
    <nav className="admin-nav" aria-label="Administration">
      <ul>
        {LIENS.map((l) => {
          const actif = l.exact ? chemin === l.href : chemin === l.href || chemin.startsWith(`${l.href}/`);
          return (
            <li key={l.href}>
              <Link href={l.href} aria-current={actif ? "page" : undefined} className={actif ? "actif" : undefined}>
                <Icone>{l.icone}</Icone>
                <span>{l.libelle}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
