"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * Bouton « haut de page », affiché après un écran de défilement.
 * Il se place au-dessus du bouton de l'assistant, centré sur lui.
 */
export default function BackToTop({ className }: { className?: string }) {
  const t = useTranslations("common");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(window.scrollY > window.innerHeight);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const toTop = () => {
    // Le défilement doux (ou instantané si les animations sont réduites) vient du CSS
    window.scrollTo({ top: 0 });
    // Le focus repart du haut de la page, comme le défilement
    document.querySelector<HTMLElement>("header a")?.focus({ preventScroll: true });
  };

  return (
    <AnimatePresence>
      {visible ? (
        <m.button
          type="button"
          onClick={toTop}
          aria-label={t("backToTop")}
          title={t("backToTop")}
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.9 }}
          transition={{ duration: 0.2 }}
          className={cn(
            "fixed bottom-[5.5rem] right-[1.375rem] z-[85] flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-lg backdrop-blur transition-colors hover:border-primary hover:text-primary sm:bottom-[6.25rem] sm:right-[1.875rem]",
            className
          )}
        >
          <ArrowUp className="h-4 w-4" aria-hidden />
        </m.button>
      ) : null}
    </AnimatePresence>
  );
}
