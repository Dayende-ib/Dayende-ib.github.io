"use client";

import { FileDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { trackEvent } from "@/components/Analytics";
import { toast } from "@/components/Toaster";
import { Button, type ButtonProps } from "@/components/ui/button";
import { site } from "@/data/site";
import { submitWeb3Forms } from "@/lib/web3forms";

/*
 * Téléchargement direct du CV (public/cv/).
 * Chaque téléchargement déclenche un email de notification via Web3Forms,
 * au plus une fois par session pour ne pas recevoir de doublons.
 */

export type CvSource = "hero" | "about" | "footer" | "palette" | "recruiter" | "assistant";

const NOTIFIED_KEY = "portfolio:cv-notified";

/** CV correspondant à la langue du site (français par défaut). */
export function getCvFile(locale: string) {
  const fileName = locale === "en" ? site.cv.en : site.cv.fr;
  return { fileName, path: `/cv/${fileName}` };
}

function alreadyNotified() {
  try {
    if (sessionStorage.getItem(NOTIFIED_KEY)) return true;
    sessionStorage.setItem(NOTIFIED_KEY, "1");
  } catch {
    // sessionStorage indisponible (navigation privée stricte) : on notifie quand même
  }
  return false;
}

function notifyDownload(source: CvSource, locale: string) {
  trackEvent("cv-download", { source, locale });
  if (alreadyNotified()) return;

  const when = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: site.timeZone
  }).format(new Date());
  const visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "inconnu";
  const device = window.matchMedia("(pointer: coarse)").matches ? "Mobile / tablette" : "Ordinateur";

  // Envoi en arrière-plan : un échec ne doit jamais bloquer le téléchargement
  void submitWeb3Forms(
    {
      subject: `📄 CV ${locale.toUpperCase()} téléchargé depuis le portfolio (${source})`,
      from_name: "Portfolio · CV",
      date: `${when} (heure de Ouagadougou)`,
      bouton: source,
      cv: getCvFile(locale).fileName,
      langue_du_site: locale,
      provenance: document.referrer || "Accès direct / inconnu",
      fuseau_horaire_visiteur: visitorTimeZone,
      langue_navigateur: navigator.language,
      appareil: device
    },
    { keepalive: true }
  ).catch(() => undefined);
}

/** Déclenche le téléchargement depuis du code (palette ⌘K). */
export function downloadCv(source: CvSource, locale: string) {
  notifyDownload(source, locale);
  const { path, fileName } = getCvFile(locale);
  const link = document.createElement("a");
  link.href = path;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}

function useCvLink(source: CvSource) {
  const t = useTranslations("cv");
  const locale = useLocale();
  const { path, fileName } = getCvFile(locale);
  return {
    label: t("button"),
    linkProps: {
      href: path,
      download: fileName,
      onClick: () => {
        notifyDownload(source, locale);
        toast(t("toast"));
      }
    }
  };
}

export function CvDownloadButton({
  source,
  className,
  ...props
}: { source: CvSource } & Omit<ButtonProps, "onClick" | "children" | "asChild">) {
  const { label, linkProps } = useCvLink(source);
  return (
    <Button asChild className={className} {...props}>
      <a {...linkProps}>
        <FileDown />
        {label}
      </a>
    </Button>
  );
}

/** Variante lien texte (pied de page). */
export function CvDownloadLink({ source, className }: { source: CvSource; className?: string }) {
  const { label, linkProps } = useCvLink(source);
  return (
    <a {...linkProps} className={className}>
      <FileDown className="h-4 w-4" />
      {label}
    </a>
  );
}
