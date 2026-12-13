import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Github, MessageSquare, PlayCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import Assistant from "@/components/assistant/Assistant";
import BackToTop from "@/components/BackToTop";
import Container from "@/components/Container";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import CopyLinkButton from "@/components/projects/CopyLinkButton";
import MediaView from "@/components/projects/MediaView";
import ProjectBadges from "@/components/projects/ProjectBadges";
import ProjectLink from "@/components/projects/ProjectLink";
import ThemeToggle from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { projects, projectsById } from "@/data/projects";
import { getShowcase } from "@/data/showcase";
import { cn } from "@/lib/utils";

const steps = ["challenge", "approach", "result"] as const;

type Metric = { value: string; label: string };

const pad = (value: number) => String(value).padStart(2, "0");

export default async function ProjectPageView({ locale, id }: { locale: string; id: string }) {
  const t = await getTranslations({ locale, namespace: "projects" });
  const common = await getTranslations({ locale, namespace: "common" });

  const project = projectsById[id];
  const key = `items.${id}`;
  const title = t(`${key}.title`);
  const metrics = t.has(`${key}.metrics`) ? (t.raw(`${key}.metrics`) as Metric[]) : [];

  const position = projects.findIndex((item) => item.id === id);
  const previous = projects[(position - 1 + projects.length) % projects.length];
  const next = projects[(position + 1) % projects.length];

  // Un visuel par étape seulement quand le projet en a de différents (sinon la couverture suffit)
  const { media } = getShowcase(id);
  const stepMedia = new Set(media.map((item) => item.src)).size > 1;

  const contactHref = `/${locale}/?projet=${id}#contact`;
  const requestLabel = project.clientProject && project.codePrivate ? t("cta.requestDemo") : t("cta.similar");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
        <Container className="flex h-14 items-center justify-between gap-3">
          <Link
            href={`/${locale}/#projects`}
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("page.back")}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Suspense fallback={null}>
              <LanguageSwitcher />
            </Suspense>
          </div>
        </Container>
      </header>

      <main id="main">
        <article>
          {/* Présentation */}
          <section className="relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
              <div className="absolute inset-0 bg-grid mask-fade-b" />
              <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] bg-[radial-gradient(closest-side,hsl(var(--primary)/0.16),transparent)]" />
            </div>
            <Container className="space-y-8 py-10 sm:py-14">
              <div className="space-y-5">
                <p className="font-mono text-xs text-muted-foreground">
                  <span className="text-foreground">{pad(position + 1)}</span> / {pad(projects.length)}
                </p>
                <ProjectBadges project={project} />
                <h1 className="max-w-3xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">{title}</h1>
                <p className="max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
                  {t(`${key}.description`)}
                </p>
                <p className="text-sm">
                  <span className="eyebrow mr-3">{common("roleLabel")}</span>
                  {t(`${key}.role`)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {project.liveUrl ? (
                    <Button asChild size="lg">
                      <a href={project.liveUrl} target="_blank" rel="noreferrer" data-umami-event="project-live" data-umami-event-id={id}>
                        {t("cta.viewProject")}
                        <ArrowUpRight />
                      </a>
                    </Button>
                  ) : null}
                  {project.demoPath ? (
                    <Button asChild size="lg" variant="outline">
                      <a href={`/${locale}${project.demoPath}/`}>
                        <PlayCircle />
                        {t("cta.viewDemo")}
                      </a>
                    </Button>
                  ) : null}
                  {project.codeUrl ? (
                    <Button asChild size="lg" variant="outline">
                      <a href={project.codeUrl} target="_blank" rel="noreferrer">
                        <Github />
                        {t("cta.viewCode")}
                      </a>
                    </Button>
                  ) : null}
                  <Button asChild size="lg" variant={project.liveUrl ? "outline" : "default"}>
                    <Link href={contactHref}>
                      <MessageSquare />
                      {requestLabel}
                    </Link>
                  </Button>
                  <CopyLinkButton />
                </div>
              </div>

              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[2rem] border border-border bg-muted">
                <Image
                  src={project.image}
                  alt={title}
                  fill
                  sizes="(max-width: 1280px) 100vw, 1232px"
                  // Une capture d'écran se recadre par le bas pour garder son en-tête
                  className={cn("object-cover", !project.diagram && "object-top")}
                  priority
                />
              </div>
            </Container>
          </section>

          {metrics.length ? (
            <Container className="pb-10">
              <h2 className="eyebrow mb-4">{t("page.metrics")}</h2>
              <dl
                className={cn(
                  "grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border",
                  // Une métrique seule en fin de ligne occupe toute la largeur
                  "[&>*:last-child:nth-child(odd)]:col-span-2",
                  metrics.length === 3 && "sm:grid-cols-3 sm:[&>*:last-child:nth-child(odd)]:col-span-1",
                  metrics.length >= 4 && "lg:grid-cols-4"
                )}
              >
                {metrics.map((metric) => (
                  <div key={metric.label} className="flex flex-col-reverse justify-end gap-1 bg-background p-4 sm:p-6">
                    <dt className="text-sm leading-5 text-muted-foreground">{metric.label}</dt>
                    <dd className="font-display text-3xl font-semibold tracking-tight text-signal sm:text-4xl">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Container>
          ) : null}

          {/* Récit : problème → solution → résultat */}
          {t.has(`${key}.caseStudy`) ? (
            <Container className="py-6">
              <h2 className="sr-only">{t("page.story")}</h2>
              <ol className={cn("space-y-5", !stepMedia && "lg:grid lg:grid-cols-3 lg:gap-5 lg:space-y-0")}>
                {steps.map((step, index) => (
                  <li
                    key={step}
                    className={cn(
                      "rounded-3xl border border-border bg-card p-5 sm:p-7",
                      stepMedia && "grid items-center gap-6 lg:grid-cols-2 lg:gap-10"
                    )}
                  >
                    <div>
                      <p className="flex items-baseline gap-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                        <span className={step === "result" ? "text-signal" : "text-primary"}>{pad(index + 1)}</span>
                        {t(`caseStory.steps.${step}`)}
                      </p>
                      <p className={cn("mt-3 leading-7 text-foreground/90", stepMedia && "text-lg leading-8")}>
                        {t(`${key}.caseStudy.${step}`)}
                      </p>
                    </div>
                    {stepMedia ? (
                      <div
                        className={cn(
                          "flex items-center justify-center overflow-hidden rounded-2xl bg-muted/40 p-6 sm:p-10",
                          media[index].kind === "browser" ? "" : "h-[460px] sm:h-[560px]"
                        )}
                      >
                        <MediaView media={media[index]} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            </Container>
          ) : null}

          <Container className="space-y-10 py-10">
            <section>
              <h2 className="eyebrow mb-4">Stack</h2>
              <div className="flex flex-wrap gap-2">
                {project.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="px-3 py-1.5 text-sm font-normal">
                    {tag}
                  </Badge>
                ))}
              </div>
              {t.has(`${key}.microcopy`) ? (
                <p className="mt-4 text-sm text-muted-foreground">{t(`${key}.microcopy`)}</p>
              ) : null}
            </section>

            <section className="flex flex-col items-start gap-5 rounded-[2rem] border border-border bg-card p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{t("ctaPrompt")}</h2>
                <p className="mt-2 text-muted-foreground">{t("ctaDescription")}</p>
              </div>
              <Button asChild size="lg">
                <Link href={contactHref}>
                  <MessageSquare />
                  {requestLabel}
                </Link>
              </Button>
            </section>
          </Container>
        </article>

        {/* Projet précédent / suivant */}
        <Container className="pb-16">
          <nav aria-label={t("page.others")} className="grid gap-4 sm:grid-cols-2">
            {[
              { item: previous, label: t("prev"), icon: ArrowLeft, reverse: false },
              { item: next, label: t("next"), icon: ArrowRight, reverse: true }
            ].map(({ item, label, icon: Icon, reverse }) => (
              <ProjectLink
                key={label}
                id={item.id}
                className={cn(
                  "spotlight-card group flex items-center gap-4 rounded-3xl border border-border bg-card p-4 transition-colors hover:border-foreground/20",
                  reverse && "sm:flex-row-reverse sm:text-right"
                )}
              >
                <span className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">
                  <Image src={item.image} alt="" fill sizes="96px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("flex items-center gap-2 eyebrow text-[10px]", reverse && "sm:justify-end")}>
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </span>
                  <span className="mt-1 line-clamp-2 font-display font-semibold leading-snug">
                    {t(`items.${item.id}.title`)}
                  </span>
                </span>
              </ProjectLink>
            ))}
          </nav>
          <p className="mt-6 text-center">
            <Link
              href={`/${locale}/#projects`}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {t("page.allProjects")}
            </Link>
          </p>
        </Container>
      </main>
      <BackToTop />
      <Assistant />
    </div>
  );
}
