/** Visuels d'un projet, utilisés par les études de cas et la page projet. */

import { projectsById } from "@/data/projects";

export type Media =
  /** Capture déjà détourée avec son téléphone (PNG transparent) */
  | { kind: "phone-shot"; src: string }
  /** Vidéo affichée dans un cadre de téléphone */
  | { kind: "phone-video"; src: string; poster: string }
  /** Image ou vidéo affichée dans un cadre de navigateur */
  | { kind: "browser"; src: string; url: string; video?: boolean; poster?: string };

export type Showcase = {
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

export const getShowcase = (id: string) => showcase[id] ?? fallbackShowcase(projectsById[id].image);
