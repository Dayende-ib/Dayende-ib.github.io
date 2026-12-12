"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { AnimatePresence, m } from "framer-motion";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { easeOutExpo } from "@/components/motion/easing";
import ProjectBadges from "@/components/projects/ProjectBadges";
import { useProjectModal } from "@/components/projects/ProjectProvider";
import { useProjectContent } from "@/components/projects/useProjectContent";
import { Button } from "@/components/ui/button";
import { caseStudyIds, projectsById } from "@/data/projects";
import { hideNavbar } from "@/components/Navbar";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";

/*
 * Études de cas racontées en trois temps : problème → solution → résultat.
 * Ordinateur : la molette fait avancer le récit uniquement quand le curseur est
 *   sur la carte ; ailleurs, la page défile normalement et passe la section.
 *   L'appareil à droite montre le vrai produit à chaque étape.
 * Mobile : carrousel horizontal, une carte par projet, avec onglets d'étape.
 */

const steps = ["challenge", "approach", "result"] as const;
type StepKey = (typeof steps)[number];

type Media =
  /** Capture déjà détourée avec son téléphone (PNG transparent) */
  | { kind: "phone-shot"; src: string }
  /** Vidéo affichée dans un cadre de téléphone */
  | { kind: "phone-video"; src: string; poster: string }
  /** Image ou vidéo affichée dans un cadre de navigateur */
  | { kind: "browser"; src: string; url: string; video?: boolean; poster?: string };

type Showcase = {
  /** Teinte d'accent du projet, au format "H S% L%" */
  accent: string;
  /** Un visuel par étape du récit */
  media: [Media, Media, Media];
};

const showcase: Record<string, Showcase> = {
  "adfa-market": {
    accent: "24 100% 52%",
    media: [
      { kind: "phone-shot", src: "/projects/adfa/step-1.png" },
      { kind: "phone-shot", src: "/projects/adfa/step-2.png" },
      { kind: "phone-shot", src: "/projects/adfa/step-3.png" }
    ]
  },
  "anam-meteo-eval": {
    accent: "199 89% 48%",
    media: [
      { kind: "browser", src: "/projects/anam_meteo.webp", url: "anam-meteo-eval · dashboard" },
      { kind: "browser", src: "/projects/anam_meteo.webp", url: "anam-meteo-eval · dashboard" },
      { kind: "browser", src: "/projects/anam_meteo.webp", url: "anam-meteo-eval · dashboard" }
    ]
  },
  mindease: {
    accent: "152 55% 42%",
    media: [
      { kind: "phone-video", src: "/mindease/mobile.mp4", poster: "/projects/mindease.webp" },
      { kind: "phone-video", src: "/mindease/whatsapp.mp4", poster: "/projects/mindease.webp" },
      { kind: "browser", src: "/mindease/web.mp4", url: "mindeasev1.vercel.app", video: true, poster: "/projects/mindease.webp" }
    ]
  },
  "meta-ads-conversations": {
    accent: "221 83% 55%",
    media: [
      { kind: "browser", src: "/projects/campagne_ads.webp", url: "Meta Ads Manager" },
      { kind: "browser", src: "/projects/campagne_ads.webp", url: "Meta Ads Manager" },
      { kind: "browser", src: "/projects/campagne_ads.webp", url: "Meta Ads Manager" }
    ]
  }
};

const fallbackShowcase = (image: string): Showcase => {
  const media: Media = { kind: "browser", src: image, url: "" };
  return { accent: "220 80% 50%", media: [media, media, media] };
};

const getShowcase = (id: string) => showcase[id] ?? fallbackShowcase(projectsById[id].image);

const accentStyle = (accent: string) => ({ "--case-accent": accent }) as CSSProperties;

const pad = (value: number) => String(value).padStart(2, "0");

/* ── Visuels ─────────────────────────────────────────────────────────────── */

function MediaView({ media }: { media: Media }) {
  if (media.kind === "phone-shot") {
    return (
      <Image
        src={media.src}
        alt=""
        width={520}
        height={1000}
        sizes="420px"
        className="h-full w-auto scale-[1.18] object-contain drop-shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
      />
    );
  }

  if (media.kind === "phone-video") {
    return (
      <div className="relative aspect-[9/19] h-[94%] overflow-hidden rounded-[2.6rem] border-[10px] border-neutral-900 bg-black shadow-[0_30px_60px_rgba(0,0,0,0.35)]">
        <span aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
        <video
          src={media.src}
          poster={media.poster}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-background shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-2.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </span>
        {media.url ? (
          <span className="mx-auto truncate rounded-full bg-background px-3 py-1 font-mono text-[11px] text-muted-foreground">
            {media.url}
          </span>
        ) : null}
      </div>
      <div className="relative aspect-[16/10] bg-muted">
        {media.video ? (
          <video
            src={media.src}
            poster={media.poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <Image src={media.src} alt="" fill sizes="640px" className="object-cover object-left-top" />
        )}
      </div>
    </div>
  );
}

/* ── Ordinateur : récit piloté par la molette, seulement sous le curseur ──── */

/** Délai minimal entre deux étapes : évite que l'inertie d'un pavé tactile saute tout le récit */
const STEP_COOLDOWN_MS = 550;
/** Défilement cumulé nécessaire pour changer d'étape */
const WHEEL_THRESHOLD = 40;
/** Part de la carte qui doit être visible pour que la molette pilote le récit */
const MIN_VISIBLE_RATIO = 0.85;
/** Mouvement de molette en dessous duquel on ne réagit pas (px) */
const MIN_WHEEL_DELTA = 4;

function CaseStory() {
  const t = useTranslations("projects");
  const getContent = useProjectContent();
  const { openProject } = useProjectModal();
  const stageRef = useRef<HTMLDivElement>(null);
  const total = caseStudyIds.length;
  const lastCursor = total * steps.length - 1;

  // Curseur unique : projet × étape (0 → total × 3 − 1)
  const [cursor, setCursor] = useState(0);
  const cursorRef = useRef(0);
  cursorRef.current = cursor;

  const moveTo = useCallback(
    (next: number) => setCursor(Math.max(0, Math.min(lastCursor, next))),
    [lastCursor]
  );

  /*
   * La molette ne pilote le récit que si le curseur est sur la carte (l'écouteur est posé sur elle)
   * et que la carte est presque entièrement visible ; sinon la page défile normalement.
   * Aux extrémités, on quitte le récit et la page continue de défiler ; la carte n'est plus
   * recapturée tant qu'elle n'est pas sortie à moitié de l'écran (rebonds d'inertie).
   */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let lockedUntil = 0;
    let accumulated = 0;
    // Sortie par une extrémité du récit : plus de capture tant que la carte reste en vue
    let released = false;

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      // Micro-mouvements (rebond d'inertie d'un pavé tactile) : ignorés
      if (Math.abs(event.deltaY) < MIN_WHEEL_DELTA) return;
      const direction = event.deltaY > 0 ? 1 : -1;
      const current = cursorRef.current;
      const now = performance.now();

      const rect = stage.getBoundingClientRect();
      const offset = rect.top + rect.height / 2 - window.innerHeight / 2;

      // La carte est sortie à plus de moitié de l'écran : on peut de nouveau y entrer
      if (released && Math.abs(offset) > rect.height / 2) released = false;
      if (released) return;

      // Récit terminé dans ce sens : on le quitte, la page continue de défiler
      if ((direction > 0 && current >= lastCursor) || (direction < 0 && current <= 0)) {
        if (now >= lockedUntil) released = true;
        return;
      }

      // Carte trop peu visible : la page défile normalement
      const visible = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
      if (visible < rect.height * MIN_VISIBLE_RATIO) return;

      event.preventDefault();
      if (now < lockedUntil) return;

      hideNavbar(STEP_COOLDOWN_MS + 300);
      if (Math.sign(accumulated) !== direction) accumulated = 0;
      accumulated += event.deltaY;
      if (Math.abs(accumulated) < WHEEL_THRESHOLD) return;

      accumulated = 0;
      lockedUntil = now + STEP_COOLDOWN_MS;
      setCursor((value) => Math.max(0, Math.min(lastCursor, value + direction)));
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [lastCursor]);

  const position = { index: Math.floor(cursor / steps.length), step: cursor % steps.length };
  const jumpTo = (index: number, step = 0) => moveTo(index * steps.length + step);

  const id = caseStudyIds[position.index];
  const project = projectsById[id];
  const content = getContent(id);
  const { accent, media } = getShowcase(id);
  const currentMedia = media[position.step];
  const mediaKey = `${id}-${currentMedia.src}`;

  return (
    <div className="space-y-3">
        <div
          ref={stageRef}
          style={accentStyle(accent)}
          className="relative grid h-[min(700px,calc(100vh-3rem))] min-h-[560px] w-full grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] overflow-hidden rounded-[2rem] border border-border bg-card"
        >
          {/* Halo d'accent du projet */}
          <div
            aria-hidden
            className="pointer-events-none absolute -right-32 -top-32 h-[560px] w-[560px] rounded-full opacity-60 blur-3xl transition-colors duration-700"
            style={{ background: "radial-gradient(closest-side, hsl(var(--case-accent) / 0.35), transparent)" }}
          />

          {/* Récit */}
          <div className="relative flex min-h-0 flex-col px-8 py-7 xl:px-10">
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-xs text-muted-foreground">
                <span className="text-foreground">{pad(position.index + 1)}</span> / {pad(total)}
              </span>
              <div className="flex items-center gap-1.5" role="group" aria-label={t("caseStory.navLabel")}>
                <button
                  type="button"
                  onClick={() => moveTo(cursor - 1)}
                  disabled={cursor === 0}
                  aria-label={t("caseStory.prev")}
                  className="mr-1 flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {caseStudyIds.map((caseId, index) => (
                  <button
                    key={caseId}
                    type="button"
                    data-no-ripple
                    onClick={() => jumpTo(index)}
                    aria-label={getContent(caseId).title}
                    aria-current={index === position.index ? "step" : undefined}
                    className={cn(
                      "h-2 rounded-full transition-all duration-500",
                      index === position.index ? "w-8 bg-[hsl(var(--case-accent))]" : "w-2 bg-border hover:bg-muted-foreground"
                    )}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => moveTo(cursor + 1)}
                  disabled={cursor === lastCursor}
                  aria-label={t("caseStory.next")}
                  className="ml-1 flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4, ease: easeOutExpo }}
                className="mt-4"
              >
                <ProjectBadges project={project} />
                <h3 className="mt-3 font-display text-[1.6rem] font-semibold leading-tight tracking-tight xl:text-[1.85rem]">
                  {content.title}
                </h3>
              </m.div>
            </AnimatePresence>

            {/* Les trois temps du récit */}
            <ol className="mt-4 min-h-0 flex-1 space-y-0.5 overflow-hidden">
              {steps.map((step: StepKey, index) => {
                const active = index === position.step;
                const text = content.caseStudy?.[step] ?? (step === "result" ? content.impact : content.description);
                return (
                  <li key={step}>
                    <button
                      type="button"
                      data-no-ripple
                      onClick={() => jumpTo(position.index, index)}
                      className={cn(
                        "w-full rounded-2xl border-l-2 py-2 pl-4 pr-2 text-left transition-all duration-500",
                        active ? "border-[hsl(var(--case-accent))] opacity-100" : "border-transparent opacity-40 hover:opacity-70"
                      )}
                    >
                      <span className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-[0.18em]">
                        <span className={active ? "text-[hsl(var(--case-accent))]" : undefined}>{pad(index + 1)}</span>
                        {t(`caseStory.steps.${step}`)}
                      </span>
                      <span
                        className={cn(
                          "mt-1 block leading-6 text-muted-foreground transition-all duration-500",
                          active ? "line-clamp-5 text-foreground/85" : "line-clamp-1"
                        )}
                      >
                        {text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {content.metrics.length ? (
              <dl className="mt-3 grid grid-cols-3 gap-4">
                {content.metrics.slice(0, 3).map((metric) => (
                  <div key={metric.label} className="flex flex-col-reverse justify-end">
                    <dt className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{metric.label}</dt>
                    <dd
                      className={cn(
                        "font-display text-2xl font-semibold tracking-tight transition-colors duration-500 xl:text-3xl",
                        position.step === steps.length - 1 ? "text-[hsl(var(--case-accent))]" : "text-foreground/50"
                      )}
                    >
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => openProject(id)}>
                <BookOpen />
                {t("cta.readCase")}
              </Button>
              {project.liveUrl ? (
                <Button asChild variant="outline">
                  <a href={project.liveUrl} target="_blank" rel="noreferrer">
                    {t("cta.viewProject")}
                    <ArrowUpRight />
                  </a>
                </Button>
              ) : null}
            </div>

            {/* Avancement dans le projet en cours */}
            <div aria-hidden className="absolute inset-x-8 bottom-0 h-0.5 overflow-hidden rounded-full bg-border/60 xl:inset-x-10">
              <div
                className="h-full bg-[hsl(var(--case-accent))] transition-[width] duration-500"
                style={{ width: `${((position.step + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Preuve : le produit réel */}
          <div className="relative m-3 flex min-h-0 items-center justify-center overflow-hidden rounded-[1.5rem] bg-muted/40 p-8">
            <div aria-hidden className="absolute inset-0 bg-grid opacity-60 mask-fade-b" />
            <AnimatePresence mode="popLayout" initial={false}>
              <m.div
                key={mediaKey}
                initial={{ opacity: 0, y: 40, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -30, scale: 0.97 }}
                transition={{ duration: 0.6, ease: easeOutExpo }}
                className="relative flex h-full w-full items-center justify-center"
              >
                <MediaView media={currentMedia} />
              </m.div>
            </AnimatePresence>
          </div>
        </div>
      <p className="text-center font-mono text-[11px] text-muted-foreground">{t("caseStory.wheelHint")}</p>
    </div>
  );
}

/* ── Mobile : carrousel horizontal ───────────────────────────────────────── */

function MobileCase({ id, index, total }: { id: string; index: number; total: number }) {
  const t = useTranslations("projects");
  const getContent = useProjectContent();
  const { openProject } = useProjectModal();
  const [step, setStep] = useState<StepKey>("challenge");
  const project = projectsById[id];
  const content = getContent(id);
  const { accent } = getShowcase(id);
  const text = content.caseStudy?.[step] ?? (step === "result" ? content.impact : content.description);

  return (
    <article
      style={accentStyle(accent)}
      className="flex w-[86vw] max-w-md shrink-0 snap-center flex-col overflow-hidden rounded-3xl border border-border bg-card"
    >
      <button
        type="button"
        onClick={() => openProject(id)}
        aria-label={`${t("cta.readCase")} : ${content.title}`}
        className="relative aspect-[16/10] bg-muted"
      >
        <Image src={project.image} alt="" fill sizes="86vw" className="object-cover" />
        <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur">
          {pad(index + 1)} / {pad(total)}
        </span>
      </button>

      <div className="flex flex-1 flex-col p-5">
        <ProjectBadges project={project} />
        <h3 className="mt-3 font-display text-xl font-semibold leading-snug tracking-tight">{content.title}</h3>

        <div role="tablist" aria-label={t("caseStory.navLabel")} className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {steps.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={step === key}
              onClick={() => setStep(key)}
              className={cn(
                "rounded-full px-2 py-1.5 text-xs font-medium transition-colors",
                step === key ? "bg-[hsl(var(--case-accent))] text-white" : "text-muted-foreground"
              )}
            >
              {t(`caseStory.tabs.${key}`)}
            </button>
          ))}
        </div>

        <p role="tabpanel" className="mt-3 min-h-[9rem] text-sm leading-6 text-muted-foreground">
          {text}
        </p>

        {content.metrics.length ? (
          <dl className="mt-3 grid grid-cols-2 gap-3">
            {content.metrics.slice(0, 2).map((metric) => (
              <div key={metric.label} className="flex flex-col-reverse justify-end">
                <dt className="mt-0.5 text-xs leading-5 text-muted-foreground">{metric.label}</dt>
                <dd className="font-display text-2xl font-semibold tracking-tight text-[hsl(var(--case-accent))]">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <Button size="sm" onClick={() => openProject(id)}>
            <BookOpen />
            {t("cta.readCase")}
          </Button>
          {project.liveUrl ? (
            <Button asChild size="sm" variant="outline">
              <a href={project.liveUrl} target="_blank" rel="noreferrer">
                {t("cta.viewProject")}
                <ArrowUpRight />
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function CaseCarousel() {
  const t = useTranslations("projects");
  return (
    <div>
      <div className="-mx-3 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:-mx-5 sm:px-5 [&::-webkit-scrollbar]:hidden">
        {caseStudyIds.map((id, index) => (
          <MobileCase key={id} id={id} index={index} total={caseStudyIds.length} />
        ))}
      </div>
      <p className="mt-2 text-center font-mono text-[11px] text-muted-foreground">{t("caseStory.swipeHint")}</p>
    </div>
  );
}

export default function CaseStudies() {
  const desktop = useMediaQuery("(min-width: 1024px)");
  return desktop ? <CaseStory /> : <CaseCarousel />;
}
