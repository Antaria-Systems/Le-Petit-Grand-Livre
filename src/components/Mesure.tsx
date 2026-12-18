"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Mesure d'audience anonyme (sans cookie) : envoie le chemin de la page vue, jamais d'identifiant. */
export function Mesure() {
  const chemin = usePathname();
  const premier = useRef(true);
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    const referent = premier.current ? document.referrer : "";
    premier.current = false;
    fetch("/api/mesure", { method: "POST", body: JSON.stringify({ p: chemin, r: referent }), headers: { "Content-Type": "text/plain" }, keepalive: true }).catch(() => {});
  }, [chemin]);
  return null;
}
