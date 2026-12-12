"use client";

import { useEffect } from "react";

/** Éléments qui déclenchent l'onde de clic. */
const INTERACTIVE = 'a[href], button:not(:disabled), [role="button"], [role="tab"], label, summary, input[type="checkbox"], input[type="radio"]';

/**
 * Onde de clic : un cercle s'étend et s'efface au point de contact,
 * sur tout élément cliquable. Couche fixe hors du flux : aucun impact sur la mise en page.
 * Désactivée si l'utilisateur préfère réduire les animations.
 */
export default function ClickEffects() {
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const onPointerDown = (event: PointerEvent) => {
      if (reduceMotion.matches || event.button !== 0) return;
      const target = event.target as Element | null;
      if (!target?.closest(INTERACTIVE) || target.closest("[data-no-ripple]")) return;

      const burst = document.createElement("span");
      burst.className = "click-burst";
      burst.setAttribute("aria-hidden", "true");
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      burst.addEventListener("animationend", () => burst.remove(), { once: true });
      document.body.append(burst);
      // Sécurité si l'animation ne se termine pas (onglet masqué…)
      window.setTimeout(() => burst.remove(), 1000);
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}
