"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { m } from "framer-motion";
import { MessageCircleQuestion } from "lucide-react";
import { useTranslations } from "next-intl";

import { trackEvent } from "@/components/Analytics";
import { cn } from "@/lib/utils";

export const OPEN_ASSISTANT_EVENT = "portfolio:open-assistant";

/** Ouvre l'assistant, éventuellement avec une question déjà posée (palette ⌘K). */
export const openAssistant = (question?: string) =>
  window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT_EVENT, { detail: { question } }));

// Le panneau et le moteur ne sont chargés qu'à la première ouverture
const loadPanel = () => import("@/components/assistant/AssistantPanel");
const AssistantPanel = dynamic(loadPanel, { ssr: false });

export default function Assistant({ className }: { className?: string }) {
  const t = useTranslations("assistant.ui");
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const show = useCallback((initial?: string) => {
    setMounted(true);
    setOpen(true);
    if (initial) setQuestion(initial);
    trackEvent("assistant-open");
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => show((event as CustomEvent<{ question?: string }>).detail?.question);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, [show]);

  const hide = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
  }, []);

  return (
    <>
      {!open ? (
        <m.button
          ref={buttonRef}
          type="button"
          onClick={() => show()}
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
          aria-label={t("launcher")}
          initial={{ opacity: 0, y: 16, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: mounted ? 0 : 1.2, duration: 0.4 }}
          className={cn(
            "group fixed bottom-4 right-4 z-[90] flex h-14 items-center gap-2 rounded-full bg-primary pl-4 pr-4 text-primary-foreground shadow-xl shadow-primary/30 transition-[padding,transform] duration-300 hover:-translate-y-0.5 sm:bottom-6 sm:right-6 sm:pr-5",
            className
          )}
        >
          <MessageCircleQuestion className="h-6 w-6 shrink-0" />
          <span className="hidden text-sm font-medium sm:inline">{t("launcher")}</span>
        </m.button>
      ) : null}
      {mounted ? <AssistantPanel open={open} onClose={hide} question={question} onQuestionHandled={() => setQuestion(null)} /> : null}
    </>
  );
}
