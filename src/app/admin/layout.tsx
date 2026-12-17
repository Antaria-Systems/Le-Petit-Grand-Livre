import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/auth";
import { NavAdmin } from "@/components/admin/NavAdmin";
import { RechercheAdmin } from "@/components/admin/RechercheAdmin";
import { BoutonTheme } from "@/components/BoutonTheme";
import { LogoRegistre } from "@/components/Icones";
import { site } from "@/lib/config";
import { verifierAdminPage } from "@/lib/admin";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await verifierAdminPage();

  async function seDeconnecter() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <div className="admin">
      <nav className="liens-evitement" aria-label="Accès rapide">
        <ul>
          <li>
            <a href="#contenu">Contenu</a>
          </li>
        </ul>
      </nav>
      <aside className="admin-lateral">
        <Link href="/admin" className="admin-marque" title={`${site.nom} · administration`}>
          <LogoRegistre taille={30} />
          <span>
            <strong>{site.nom}</strong>
            <small>Administration</small>
          </span>
        </Link>
        <RechercheAdmin />
        <NavAdmin />
        <div className="admin-compte">
          <p className="admin-utilisateur" title={admin.mode === "oidc" ? admin.nom : undefined}>
            <span className="admin-pastille" aria-hidden="true">
              {admin.mode === "oidc" ? admin.nom.trim().charAt(0).toUpperCase() : "?"}
            </span>
            <span>{admin.mode === "oidc" ? admin.nom : "Accès provisoire par mot de passe"}</span>
          </p>
          <div className="admin-actions">
            <Link href="/" className="admin-site">
              Site public ↗
            </Link>
            <BoutonTheme />
            {admin.mode === "oidc" && (
              <form action={seDeconnecter}>
                <button type="submit" className="admin-deconnexion">
                  Se déconnecter
                </button>
              </form>
            )}
          </div>
        </div>
      </aside>
      <main id="contenu" className="admin-principal">{children}</main>
    </div>
  );
}
