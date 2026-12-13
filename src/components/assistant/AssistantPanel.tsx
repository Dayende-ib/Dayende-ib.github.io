"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import { ArrowUpRight, FileDown, RotateCcw, SendHorizontal, Sparkles, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { trackEvent } from "@/components/Analytics";
import { downloadCv } from "@/components/CvDownload";
import { easeOutExpo } from "@/components/motion/easing";
import { answer, detectLanguage, type Context, type Knowledge, type Lang, type Reply, type ReplyLink } from "@/lib/assistant/engine";
import { launchConfetti } from "@/lib/confetti";
import { cn } from "@/lib/utils";

type Message = { id: number; role: "user"; text: string } | { id: number; role: "bot"; reply: Reply } | { id: number; role: "error" };

const STORAGE_KEY = "portfolio:assistant";
const MAX_LENGTH = 300;

/* Bases de connaissances, chargées à la demande et gardées pour toute la visite */
const knowledge = new Map<Lang, Promise<Knowledge>>();
const loadKnowledge = (lang: Lang) => {
  let request = knowledge.get(lang);
  if (!request) {
    request = fetch(`/assistant/${lang}.json`).then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<Knowledge>;
    });
    request.catch(() => knowledge.delete(lang));
    knowledge.set(lang, request);
  }
  return request;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Saved = { messages: Message[]; context: Context };

function restore(): Saved | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
    return saved?.messages?.length ? saved : null;
  } catch {
    return null;
  }
}

export default function AssistantPanel({
  open,
  onClose,
  question,
  onQuestionHandled
}: {
  open: boolean;
  onClose: () => void;
  question: string | null;
  onQuestionHandled: () => void;
}) {
  const t = useTranslations("assistant.ui");
  const locale = useLocale() as Lang;
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  /** Réponse en cours d'écriture, mot à mot */
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const contextRef = useRef<Context>({ lang: locale });
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  // Reprend la conversation après un changement de page
  useEffect(() => {
    const saved = restore();
    if (saved) {
      setMessages(saved.messages);
      contextRef.current = saved.context;
      nextId.current = Math.max(...saved.messages.map((message) => message.id)) + 1;
    }
    void loadKnowledge(locale).catch(() => undefined);
  }, [locale]);

  useEffect(() => {
    try {
      if (messages.length) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ messages, context: contextRef.current }));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // stockage indisponible : la conversation ne survivra pas à la navigation
    }
  }, [messages]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, [open]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  // Pendant l'écriture, on suit le texte, sauf si le visiteur est remonté lire plus haut
  const follow = useCallback(() => {
    const log = logRef.current;
    if (log && log.scrollHeight - log.scrollTop - log.clientHeight < 120) log.scrollTop = log.scrollHeight;
  }, []);

  const ask = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_LENGTH);
      if (!text || busy.current) return;
      busy.current = true;
      setStreamingId(null);
      setInput("");
      setTyping(true);
      setMessages((list) => [...list, { id: nextId.current++, role: "user", text }]);

      const started = performance.now();
      const lang = detectLanguage(text) ?? contextRef.current.lang ?? locale;
      try {
        const kb = await loadKnowledge(lang);
        const { reply, context } = answer(text, kb, contextRef.current);
        contextRef.current = context;
        // Un court temps de réflexion, puis la réponse s'écrit mot à mot
        const animate = !reducedMotion();
        if (animate) await wait(420 - (performance.now() - started));
        const id = nextId.current++;
        setMessages((list) => [...list, { id, role: "bot", reply }]);
        if (animate) setStreamingId(id);
        trackEvent("assistant-ask", { intent: reply.intent.split(/[:+]/)[0], lang });
        if (reply.confetti) launchConfetti();
      } catch {
        setMessages((list) => [...list, { id: nextId.current++, role: "error" }]);
      } finally {
        setTyping(false);
        busy.current = false;
      }
    },
    [locale]
  );

  // Question transmise par la palette ⌘K
  useEffect(() => {
    if (!open || !question) return;
    onQuestionHandled();
    void ask(question);
  }, [open, question, ask, onQuestionHandled]);

  const reset = () => {
    setStreamingId(null);
    setMessages([]);
    contextRef.current = { lang: locale };
    inputRef.current?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(input);
  };

  const lastBot = [...messages].reverse().find((message) => message.role === "bot");
  const suggestions = messages.length === 0 ? (t.raw("starters") as string[]) : lastBot?.role === "bot" ? lastBot.reply.suggestions : [];

  return (
    <AnimatePresence>
      {open ? (
        <m.section
          key="assistant"
          role="dialog"
          aria-modal="false"
          aria-labelledby="assistant-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
          }}
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.35, ease: easeOutExpo }}
          className="fixed inset-0 z-[95] flex flex-col overflow-hidden bg-background sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(640px,calc(100dvh-6rem))] sm:w-[400px] sm:rounded-3xl sm:border sm:border-border sm:shadow-2xl sm:shadow-black/30"
        >
          <header className="flex items-center gap-3 border-b border-border px-4 py-3">
            <span className="relative">
              <Image src="/logo-96.webp" alt="" width={36} height={36} className="h-9 w-9" />
              <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-signal" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="assistant-title" className="truncate font-display text-base font-semibold tracking-tight">
                {t("title")}
              </h2>
              <p className="truncate text-xs text-muted-foreground">{t("subtitle")}</p>
            </div>
            {messages.length ? (
              <button type="button" onClick={reset} aria-label={t("reset")} title={t("reset")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                <RotateCcw className="h-4 w-4" />
              </button>
            ) : null}
            <button type="button" onClick={onClose} aria-label={t("close")} title={t("close")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </header>

          <div ref={logRef} role="log" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5">
            <BotBubble>
              <p>{t("intro")}</p>
            </BotBubble>

            {messages.map((message) =>
              message.role === "user" ? (
                <m.div key={message.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
                  <p className="sr-only">{t("you")} :</p>
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                    {message.text}
                  </p>
                </m.div>
              ) : message.role === "error" ? (
                <BotBubble key={message.id}>
                  <p>{t("error")}</p>
                </BotBubble>
              ) : (
                <BotBubble
                  key={message.id}
                  lang={message.reply.lang === locale ? undefined : message.reply.lang}
                  onClick={message.id === streamingId ? () => setStreamingId(null) : undefined}
                >
                  <ReplyView
                    reply={message.reply}
                    onNavigate={onClose}
                    streaming={message.id === streamingId}
                    onProgress={follow}
                    onDone={() => setStreamingId((current) => (current === message.id ? null : current))}
                    understood={t("understood")}
                  />
                </BotBubble>
              )
            )}

            {typing ? (
              <div className="flex items-center gap-1 px-1" role="status" aria-label={t("typing")}>
                {[0, 1, 2].map((dot) => (
                  <m.span
                    key={dot}
                    className="h-2 w-2 rounded-full bg-muted-foreground/60"
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.15 }}
                  />
                ))}
              </div>
            ) : null}

            {!typing && streamingId === null && suggestions.length ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void ask(suggestion)}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={MAX_LENGTH}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              enterKeyHint="send"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-[16px] outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 sm:text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              aria-label={t("send")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
            >
              <SendHorizontal className="h-4 w-4" />
            </button>
          </form>
        </m.section>
      ) : null}
    </AnimatePresence>
  );
}

function BotBubble({ children, lang, onClick }: { children: React.ReactNode; lang?: string; onClick?: () => void }) {
  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      lang={lang}
      onClick={onClick}
      className="max-w-[92%] space-y-2.5 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 text-sm leading-6"
    >
      {children}
    </m.div>
  );
}

/** Nombre de mots affichés : de 0 au total, à la manière d'une réponse qui s'écrit. */
function useReveal(total: number, streaming: boolean, onProgress: () => void, onDone: () => void) {
  const [shown, setShown] = useState(streaming ? 0 : total);
  const callbacks = useRef({ onProgress, onDone });
  callbacks.current = { onProgress, onDone };

  useEffect(() => {
    if (!streaming) {
      setShown(total);
      return;
    }
    // Environ 2 secondes au plus, quelle que soit la longueur
    const step = Math.max(1, Math.ceil(total / 75));
    let count = 0;
    const timer = window.setInterval(() => {
      count = Math.min(total, count + step + (Math.random() < 0.35 ? 1 : 0));
      setShown(count);
      callbacks.current.onProgress();
      if (count >= total) {
        window.clearInterval(timer);
        callbacks.current.onDone();
      }
    }, 28);
    return () => window.clearInterval(timer);
  }, [streaming, total]);

  return streaming ? shown : total;
}

const words = (text: string) => text.split(/(?<=\s)/);

function ReplyView({
  reply,
  onNavigate,
  streaming = false,
  onProgress = () => undefined,
  onDone = () => undefined,
  understood
}: {
  reply: Reply;
  onNavigate: () => void;
  streaming?: boolean;
  onProgress?: () => void;
  onDone?: () => void;
  understood: string;
}) {
  // Le texte se découpe en mots : paragraphes, puces, puis conclusion
  const blocks = [
    ...reply.paragraphs.map((text) => ({ kind: "p" as const, words: words(text) })),
    ...(reply.bullets ?? []).map((text) => ({ kind: "li" as const, words: words(text) })),
    ...(reply.after ? [{ kind: "after" as const, words: words(reply.after) }] : [])
  ];
  const total = blocks.reduce((sum, block) => sum + block.words.length, 0);
  const shown = useReveal(total, streaming, onProgress, onDone);
  const done = shown >= total;

  let budget = shown;
  const visible = blocks.map((block) => {
    const text = block.words.slice(0, Math.max(0, budget)).join("");
    budget -= block.words.length;
    return { ...block, text };
  });
  const paragraphs = visible.filter((block) => block.kind === "p" && block.text);
  const bullets = visible.filter((block) => block.kind === "li" && block.text);
  const after = visible.find((block) => block.kind === "after" && block.text);
  const caret = !done ? <span aria-hidden className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-primary/70" /> : null;
  const lastIndex = [...paragraphs, ...bullets, ...(after ? [after] : [])].length - 1;
  let index = -1;
  const withCaret = (text: string) => {
    index += 1;
    return (
      <>
        {text}
        {index === lastIndex ? caret : null}
      </>
    );
  };

  return (
    <>
      {reply.trace?.length ? (
        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          <Sparkles aria-hidden className="h-3 w-3 text-primary" />
          {understood} : {reply.trace.join(" · ")}
        </p>
      ) : null}
      {/* Le texte entier pour les lecteurs d'écran, lu une seule fois ; la version qui s'écrit est visuelle */}
      <div className="sr-only">
        {reply.paragraphs.map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
        {reply.bullets?.length ? (
          <ul>
            {reply.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        ) : null}
        {reply.after ? <p>{reply.after}</p> : null}
      </div>
      <div aria-hidden className="space-y-2.5">
        {paragraphs.map((block, i) => (
          <p key={i}>{withCaret(block.text)}</p>
        ))}
        {bullets.length ? (
          <ul className="space-y-1.5">
            {bullets.map((block, i) => (
              <li key={i} className="flex gap-2 text-[13px] leading-5 text-muted-foreground">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                <span>{withCaret(block.text)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {after ? <p className="text-[13px] leading-5 text-muted-foreground">{withCaret(after.text)}</p> : null}
      </div>
      {done && reply.projects?.length ? (
        <m.ul initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 pt-1">
          {reply.projects.map((project) => (
            <li key={project.id}>
              <Link
                href={project.path}
                onClick={() => trackEvent("project-open", { id: project.id })}
                className="group flex items-center gap-3 rounded-xl border border-border bg-background p-2 pr-3 transition-colors hover:border-primary/50"
              >
                <Image src={project.image} alt="" width={64} height={44} className="h-11 w-16 shrink-0 rounded-lg object-cover object-top" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{project.title}</span>
                  <span className="block text-xs text-muted-foreground">{project.category}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </m.ul>
      ) : null}
      {done && reply.links?.length ? (
        <m.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap gap-2 pt-1">
          {reply.links.map((link) => (
            <ReplyLinkView key={link.href} link={link} lang={reply.lang} onNavigate={onNavigate} />
          ))}
        </m.div>
      ) : null}
    </>
  );
}

const pill =
  "inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:border-primary/50 hover:text-primary";

function ReplyLinkView({ link, lang, onNavigate }: { link: ReplyLink; lang: Lang; onNavigate: () => void }) {
  if (link.kind === "cv") {
    return (
      <button type="button" className={pill} onClick={() => downloadCv("assistant", lang)}>
        <FileDown className="h-3.5 w-3.5 shrink-0" />
        {link.label}
      </button>
    );
  }
  if (link.kind === "internal") {
    // Une ancre de la page courante : on ferme le panneau pour laisser voir la section
    return (
      <a href={link.href} className={pill} onClick={onNavigate}>
        <span className="truncate">{link.label}</span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
      </a>
    );
  }
  return (
    <a href={link.href} className={pill} target={link.kind === "external" ? "_blank" : undefined} rel={link.kind === "external" ? "noreferrer" : undefined}>
      <span className="truncate">{link.label}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
    </a>
  );
}
