import { ArrowUpRight, Linkedin } from "lucide-react";
import { getTranslations } from "next-intl/server";

import AnimatedSection from "@/components/AnimatedSection";
import { Button } from "@/components/ui/button";
import { site } from "@/data/site";
import { projectPath } from "@/lib/projectPath";

const articleKeys = ["a1", "a2", "a3", "a4", "a5"] as const;

/** Liste compacte des articles publiés, affichée au bas de la section « À propos ». */
export default async function Publications({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "blog" });

  return (
    <AnimatedSection>
      <div id="blog" className="scroll-mt-28 rounded-3xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow">{t("eyebrow")}</p>
            <h3 className="mt-1 font-display text-xl font-semibold tracking-tight sm:text-2xl">{t("title")}</h3>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={site.linkedin} target="_blank" rel="noreferrer">
              <Linkedin />
              {t("ctaLabel")}
            </a>
          </Button>
        </div>

        <ul className="mt-4 divide-y divide-border border-t border-border">
          {articleKeys.map((key) => {
            const rawUrl = t(`items.${key}.url`);
            // Lien interne (#project-…) : mène à la page du projet au lieu d'un article externe
            const internal = rawUrl.startsWith("#project-");
            const url = internal ? projectPath(locale, rawUrl.slice("#project-".length)) : rawUrl;
            return (
              <li key={key}>
                <a
                  href={url}
                  target={internal ? undefined : "_blank"}
                  rel={internal ? undefined : "noreferrer"}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
                >
                  <span className="col-span-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground sm:col-span-1">
                    {t(`items.${key}.tag`)} · {t(`items.${key}.date`)}
                  </span>
                  <span className="text-sm font-medium leading-6 transition-colors group-hover:text-primary">
                    {t(`items.${key}.title`)}
                  </span>
                  <ArrowUpRight
                    aria-hidden
                    className="h-4 w-4 text-muted-foreground transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </AnimatedSection>
  );
}
