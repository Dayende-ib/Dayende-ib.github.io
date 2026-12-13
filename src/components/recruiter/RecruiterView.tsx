import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BookOpen, Github, Linkedin, Mail, MessageCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import Container from "@/components/Container";
import { CvDownloadButton } from "@/components/CvDownload";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ProjectLink from "@/components/projects/ProjectLink";
import ThemeToggle from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { projectsById } from "@/data/projects";
import { site } from "@/data/site";
import Assistant from "@/components/assistant/Assistant";

/** Projets mis en avant dans la vue recruteur, dans l'ordre d'affichage */
const keyProjectIds = ["adfa-market", "anam-meteo-eval", "mindease"] as const;

type Proof = { value: string; label: string };
type Row = { label: string; value: string };
type Step = { period: string; role: string; org: string; detail: string };

function SectionTitle({ children }: { children: string }) {
  return <h2 className="eyebrow mb-4">{children}</h2>;
}

export default async function RecruiterView({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "recruiter" });
  const hero = await getTranslations({ locale, namespace: "hero" });
  const projectsT = await getTranslations({ locale, namespace: "projects" });

  const proofs = t.raw("proofs") as Proof[];
  const stack = t.raw("stack") as Row[];
  const info = t.raw("info") as Row[];
  const timeline = t.raw("timeline") as Step[];
  const mailto = `mailto:${site.email}?subject=${encodeURIComponent(t("emailSubject"))}`;

  const contactLinks = [
    { href: mailto, label: "Email", icon: Mail, event: "recruiter-email" },
    { href: site.linkedin, label: "LinkedIn", icon: Linkedin, event: "recruiter-linkedin" },
    { href: site.whatsapp, label: "WhatsApp", icon: MessageCircle, event: "recruiter-whatsapp" },
    { href: site.github, label: "GitHub", icon: Github, event: "recruiter-github" }
  ];

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground lg:pb-0">
      {/* Barre supérieure */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
        <Container className="flex h-14 items-center justify-between gap-3">
          <Link
            href={`/${locale}/`}
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("back")}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden sm:flex" />
            <Suspense fallback={null}>
              <LanguageSwitcher />
            </Suspense>
            <CvDownloadButton source="recruiter" size="sm" className="hidden h-9 px-4 sm:inline-flex" />
          </div>
        </Container>
      </header>

      <main id="main">
        {/* Identité */}
        <section className="relative overflow-hidden border-b border-border">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-grid mask-fade-b" />
            <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] bg-[radial-gradient(closest-side,hsl(var(--primary)/0.16),transparent)]" />
          </div>
          <Container className="grid gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="space-y-5">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{t("eyebrow")}</p>
              <div>
                <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{site.name}</h1>
                <p className="mt-2 font-display text-xl text-muted-foreground sm:text-2xl">{t("title")}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="flex items-center gap-2 rounded-full bg-signal/10 px-3 py-1.5 font-medium text-signal">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-signal" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
                  </span>
                  {hero("status")}
                </span>
                <span className="rounded-full border border-border px-3 py-1.5 font-medium">{hero("engagement")}</span>
                <span className="rounded-full border border-border px-3 py-1.5 font-mono text-muted-foreground">
                  {hero("location")}
                </span>
              </div>

              <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">{t("pitch")}</p>

              <div className="flex flex-wrap items-center gap-2">
                <CvDownloadButton source="recruiter" size="lg" className="w-full sm:w-auto" />
                {contactLinks.map(({ href, label, icon: Icon, event }) => (
                  <Button key={label} asChild variant="outline" size="lg" className="flex-1 px-0 sm:flex-none sm:px-4">
                    <a
                      href={href}
                      target={href.startsWith("mailto:") ? undefined : "_blank"}
                      rel="noreferrer"
                      aria-label={label}
                      data-umami-event={event}
                    >
                      <Icon />
                      <span className="hidden sm:inline">{label}</span>
                    </a>
                  </Button>
                ))}
              </div>
            </div>

            <div className="relative mx-auto hidden w-56 overflow-hidden rounded-[2rem] border border-border shadow-2xl shadow-primary/10 sm:block lg:w-64">
              <Image
                src="/profile-portrait.webp"
                alt={t("photoAlt")}
                width={900}
                height={1125}
                priority
                sizes="256px"
                className="h-auto w-full"
              />
            </div>
          </Container>
        </section>

        {/* Chiffres clés */}
        <Container className="py-10">
          <SectionTitle>{t("proofsTitle")}</SectionTitle>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border lg:grid-cols-4">
            {proofs.map((proof) => (
              <div key={proof.label} className="flex flex-col-reverse gap-1 bg-background p-4 sm:p-6">
                <dt className="text-sm leading-5 text-muted-foreground">{proof.label}</dt>
                <dd className="font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">{proof.value}</dd>
              </div>
            ))}
          </dl>
        </Container>

        <Container className="grid gap-10 pb-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {/* Projets clés */}
          <section>
            <SectionTitle>{t("projectsTitle")}</SectionTitle>
            <ul className="space-y-3">
              {keyProjectIds.map((id) => {
                const project = projectsById[id];
                return (
                  <li
                    key={id}
                    className="group grid overflow-hidden rounded-3xl border border-border bg-card sm:grid-cols-[200px_minmax(0,1fr)]"
                  >
                    <div className="relative aspect-[16/9] bg-muted sm:aspect-auto">
                      <Image
                        src={project.image}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 100vw, 200px"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </div>
                    <div className="flex flex-col gap-2 p-4 sm:p-5">
                      <h3 className="font-display text-lg font-semibold leading-snug">
                        {projectsT(`items.${id}.title`)}
                      </h3>
                      <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">
                        {projectsT(`items.${id}.description`)}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {project.tags.slice(0, 4).map((tag) => (
                          <span key={tag} className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] text-muted-foreground">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="secondary">
                          <ProjectLink id={id}>
                            <BookOpen />
                            {t("caseLink")}
                          </ProjectLink>
                        </Button>
                        {project.liveUrl ? (
                          <Button asChild size="sm" variant="outline">
                            <a href={project.liveUrl} target="_blank" rel="noreferrer">
                              {t("liveLink")}
                              <ArrowUpRight />
                            </a>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="space-y-10">
            {/* Stack */}
            <section>
              <SectionTitle>{t("stackTitle")}</SectionTitle>
              <dl className="divide-y divide-border rounded-3xl border border-border bg-card px-5">
                {stack.map((row) => (
                  <div key={row.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-3 text-sm">
                    <dt className="font-medium">{row.label}</dt>
                    <dd className="text-muted-foreground">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Infos pratiques */}
            <section>
              <SectionTitle>{t("infoTitle")}</SectionTitle>
              <dl className="divide-y divide-border rounded-3xl border border-border bg-card px-5">
                {info.map((row) => (
                  <div key={row.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-3 text-sm">
                    <dt className="font-medium">{row.label}</dt>
                    <dd className="text-muted-foreground">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </Container>

        {/* Parcours */}
        <Container className="pb-12">
          <SectionTitle>{t("timelineTitle")}</SectionTitle>
          <ol className="relative space-y-6 border-l border-border pl-6">
            {timeline.map((step, index) => (
              <li key={`${step.period}-${step.org}`} className="relative">
                <span
                  aria-hidden
                  className={
                    index === 0
                      ? "absolute -left-[1.92rem] top-1.5 h-3 w-3 rounded-full bg-signal ring-4 ring-signal/20"
                      : "absolute -left-[1.85rem] top-1.5 h-2.5 w-2.5 rounded-full bg-border"
                  }
                />
                <p className="font-mono text-xs text-muted-foreground">{step.period}</p>
                <p className="mt-1 font-medium">
                  {step.role} · <span className="text-primary">{step.org}</span>
                </p>
                <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{step.detail}</p>
              </li>
            ))}
          </ol>
        </Container>

        {/* Appel à l'action final */}
        <Container className="pb-16">
          <div className="flex flex-col items-start gap-5 rounded-[2rem] border border-border bg-card p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{t("ctaTitle")}</h2>
              <p className="mt-2 text-muted-foreground">{t("ctaText")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <CvDownloadButton source="recruiter" size="lg" />
              <Button asChild size="lg" variant="outline">
                <a href={mailto} data-umami-event="recruiter-email">
                  <Mail />
                  {site.email}
                </a>
              </Button>
            </div>
          </div>
          <p className="mt-6 text-center">
            <Link href={`/${locale}/`} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t("fullPortfolio")}
            </Link>
          </p>
        </Container>
      </main>

      {/* Barre d'action fixe sur mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 p-3 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-md gap-2">
          <CvDownloadButton source="recruiter" className="flex-1" />
          <Button asChild variant="outline" className="flex-1">
            <a href={site.whatsapp} target="_blank" rel="noreferrer" data-umami-event="recruiter-whatsapp">
              <MessageCircle />
              WhatsApp
            </a>
          </Button>
        </div>
      </div>
      <Assistant className="bottom-24 lg:bottom-6" />
    </div>
  );
}
