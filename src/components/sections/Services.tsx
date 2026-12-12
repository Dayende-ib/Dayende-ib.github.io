import { ArrowUpRight, Bot, Code2, Megaphone, Smartphone } from "lucide-react";
import { getTranslations } from "next-intl/server";

import AnimatedSection from "@/components/AnimatedSection";
import Container from "@/components/Container";
import Magnetic from "@/components/motion/Magnetic";
import Process from "@/components/sections/Process";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";

const services = [
  { key: "web", icon: Code2 },
  { key: "mobile", icon: Smartphone },
  { key: "ai", icon: Bot },
  { key: "ads", icon: Megaphone }
] as const;

export default async function Services({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "services" });

  return (
    <section id="services" className="py-14 sm:py-20">
      <Container className="space-y-8 sm:space-y-10">
        <SectionHeading
          index="03"
          eyebrow={t("eyebrow")}
          title={t("title")}
          description={t("description")}
          aside={
            <Magnetic>
              <Button asChild variant="outline">
                <a href="#contact">
                  {t("cta")}
                  <ArrowUpRight />
                </a>
              </Button>
            </Magnetic>
          }
        />

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {services.map(({ key, icon: Icon }, index) => (
            <AnimatedSection key={key} delay={index * 0.08} className="h-full">
              <article className="spotlight-card group flex h-full flex-col rounded-3xl border border-border bg-card p-5 transition-colors duration-300 hover:border-foreground/20">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border bg-background transition-all duration-500 group-hover:-rotate-6 group-hover:scale-110 group-hover:border-primary/40 group-hover:text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {String(index + 1).padStart(2, "0")} — {t(`items.${key}.tag`)}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold leading-snug tracking-tight">{t(`items.${key}.title`)}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(`items.${key}.description`)}</p>
                <p className="mt-auto pt-4 font-mono text-[11px] leading-5 text-muted-foreground">{t(`items.${key}.proof`)}</p>
              </article>
            </AnimatedSection>
          ))}
        </div>

        <div className="rounded-3xl border border-border bg-card p-5 sm:p-6">
          <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="eyebrow">{t("process.eyebrow")}</p>
            <h3 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{t("process.title")}</h3>
          </div>
          <Process />
        </div>
      </Container>
    </section>
  );
}
