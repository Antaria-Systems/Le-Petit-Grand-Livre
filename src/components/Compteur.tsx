"use client";

import { useEffect, useRef } from "react";

/**
 * Nombre qui monte jusqu'à sa valeur quand il entre dans la fenêtre.
 * Le serveur rend déjà la valeur finale (lecteurs d'écran, moteurs, sans JavaScript) ; le script ne
 * touche au texte que si les animations sont permises, et le remet toujours à la valeur exacte à la fin.
 */
export function Compteur({ valeur, texte, className }: { valeur: number; texte: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || valeur < 10 || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const nombre = new Intl.NumberFormat("fr-FR");
    const final = texte;
    const sep = texte.match(/\D/)?.[0] ?? " ";
    const format = { format: (n: number) => nombre.format(n).replace(/\s/g, sep) };
    let raf = 0;

    const io = new IntersectionObserver(
      ([entree]) => {
        if (!entree.isIntersecting) return;
        io.disconnect();
        const debut = performance.now();
        const duree = 1100;
        const pas = (t: number) => {
          const p = Math.min(1, (t - debut) / duree);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = p < 1 ? format.format(Math.round(valeur * eased)) : final;
          if (p < 1) raf = requestAnimationFrame(pas);
        };
        el.textContent = format.format(0);
        raf = requestAnimationFrame(pas);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = final;
    };
  }, [valeur, texte]);

  return (
    <span ref={ref} className={className} aria-label={texte}>
      {texte}
    </span>
  );
}
