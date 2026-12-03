"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ResultatRecherche } from "@/lib/recherche";

/**
 * Recherche de commune dans la barre d'administration (Ctrl+K) : ouvre la fiche d'administration.
 * Dernière option : chercher dans toutes les communes de France (aperçu en direct, /admin/explorer).
 */
export function RechercheAdmin() {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    const raccourci = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        champ.current?.focus();
        champ.current?.select();
      }
    };
    window.addEventListener("keydown", raccourci);
    return () => window.removeEventListener("keydown", raccourci);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) return setResultats([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/communes?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((r: ResultatRecherche[]) => {
          setResultats(r);
          setActif(0);
        })
        .catch(() => {});
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const code = (r: ResultatRecherche) => r.slug.split("-").pop()!.toUpperCase();
  const terme = q.trim();
  const nbOptions = ouvert && terme.length >= 2 ? resultats.length + 1 : 0;
  const aller = (i: number) => {
    setQ("");
    setResultats([]);
    setOuvert(false);
    router.push(i < resultats.length ? `/admin/communes/${code(resultats[i])}` : `/admin/explorer?q=${encodeURIComponent(terme)}`);
  };

  return (
    <div className="recherche-admin">
      <label htmlFor="recherche-admin" className="sr-only">
        Ouvrir une commune dans l&apos;administration
      </label>
      <input
        ref={champ}
        id="recherche-admin"
        type="search"
        placeholder="Commune… (Ctrl+K)"
        autoComplete="off"
        role="combobox"
        aria-expanded={nbOptions > 0}
        aria-controls="recherche-admin-liste"
        aria-activedescendant={nbOptions ? `recherche-admin-${Math.min(actif, nbOptions - 1)}` : undefined}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOuvert(true);
        }}
        onFocus={() => setOuvert(true)}
        onKeyDown={(e) => {
          if (!nbOptions) return;
          if (e.key === "ArrowDown") setActif((a) => (Math.min(a, nbOptions - 1) + 1) % nbOptions);
          else if (e.key === "ArrowUp") setActif((a) => (Math.min(a, nbOptions - 1) - 1 + nbOptions) % nbOptions);
          else if (e.key === "Enter") aller(Math.min(actif, nbOptions - 1));
          else if (e.key === "Escape") setOuvert(false);
          else return;
          e.preventDefault();
        }}
        onBlur={() => setTimeout(() => setOuvert(false), 150)}
      />
      {nbOptions > 0 && (
        <ul id="recherche-admin-liste" role="listbox" className="recherche-admin-liste">
          {resultats.map((r, i) => (
            <li
              key={r.slug}
              id={`recherche-admin-${i}`}
              role="option"
              aria-selected={i === actif}
              onMouseDown={(e) => {
                e.preventDefault();
                aller(i);
              }}
            >
              <strong>{r.nom}</strong> <span className="discret">{r.departement}</span>
            </li>
          ))}
          <li
            id={`recherche-admin-${resultats.length}`}
            role="option"
            aria-selected={Math.min(actif, nbOptions - 1) === resultats.length}
            className="recherche-admin-france"
            onMouseDown={(e) => {
              e.preventDefault();
              aller(resultats.length);
            }}
          >
            Chercher « {terme} » dans toute la France →
          </li>
        </ul>
      )}
    </div>
  );
}
