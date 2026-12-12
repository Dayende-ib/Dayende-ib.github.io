import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import sharp from "sharp";

import { projects } from "@/data/projects";
import { site } from "@/data/site";

import { locales } from "../../../../i18n";

/*
 * Images Open Graph générées au build : /og/<locale>/<id>.png pour chaque projet
 * et /og/<locale>/accueil.png pour le reste du site.
 * (l'extension fait partie du nom : GitHub Pages en déduit le type du fichier).
 */

export const dynamic = "force-static";
export const dynamicParams = false;

const SIZE = { width: 1200, height: 630 };
const VISUAL_WIDTH = 500;

export function generateStaticParams() {
  const images = ["accueil", ...projects.map((project) => project.id)];
  return locales.flatMap((locale) => images.map((id) => ({ locale, image: `${id}.png` })));
}

const asset = (file: string) => readFile(path.join(process.cwd(), file));

const loadFonts = async () => {
  const [display, sans] = await Promise.all([
    asset("src/assets/og/BricolageGrotesque-SemiBold.ttf"),
    asset("src/assets/og/Inter-Regular.ttf")
  ]);
  return [
    { name: "Bricolage", data: display, weight: 600 as const },
    { name: "Inter", data: sans, weight: 400 as const }
  ];
};

/** Le moteur de rendu ne lit pas le WebP : la couverture est recadrée puis convertie en JPEG. */
async function cover(file: string, position: "centre" | "left top") {
  const jpeg = await sharp(path.join(process.cwd(), "public", file))
    .resize(VISUAL_WIDTH, SIZE.height, { fit: "cover", position })
    .jpeg({ quality: 85 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

async function homeImage(locale: string) {
  const t = await getTranslations({ locale, namespace: "hero" });
  const words = t.raw("headline.words") as string[];
  const headline = [t("headline.before"), words[0], t("headline.lead"), t("headline.highlight"), t("headline.tail")]
    .filter(Boolean)
    .join(" ");
  const [fonts, portrait] = await Promise.all([loadFonts(), cover("profile-portrait.webp", "centre")]);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#090a10", color: "#f3f4f7" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: 60 }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, color: "#4b8cf7", letterSpacing: 4 }}>
            {t("role").toUpperCase()}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Bricolage", fontSize: headline.length > 58 ? 52 : 62, lineHeight: 1.12 }}>{headline}</div>
            <div style={{ display: "flex", alignItems: "center", marginTop: 32, fontFamily: "Inter", fontSize: 24, color: "#a0a5b5" }}>
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 999, background: "#34d399", marginRight: 14 }} />
              {t("status")}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Inter" }}>
            <div style={{ display: "flex", fontSize: 28 }}>{site.name}</div>
            <div style={{ display: "flex", fontSize: 22, color: "#a0a5b5", marginTop: 6 }}>ibrahimdayende.me</div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={portrait} alt="" width={VISUAL_WIDTH} height={SIZE.height} />
      </div>
    ),
    { ...SIZE, fonts }
  );
}

export async function GET(_: Request, { params }: { params: Promise<{ locale: string; image: string }> }) {
  const { locale, image } = await params;
  if (image === "accueil.png") return homeImage(locale);
  const project = projects.find((item) => `${item.id}.png` === image)!;
  const t = await getTranslations({ locale, namespace: "projects" });
  const title = t(`items.${project.id}.title`);

  const [fonts, visual] = await Promise.all([
    loadFonts(),
    cover(project.image, project.diagram ? "centre" : "left top")
  ]);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#090a10", color: "#f3f4f7" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: 60 }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, color: "#4b8cf7", letterSpacing: 4 }}>
            {t(`categories.${project.category}`).toUpperCase()}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Bricolage", fontSize: title.length > 45 ? 50 : 60, lineHeight: 1.12 }}>
              {title}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 32 }}>
              {project.tags.slice(0, 4).map((tag) => (
                <div
                  key={tag}
                  style={{ display: "flex", fontFamily: "Inter", fontSize: 22, color: "#a0a5b5", border: "1px solid #2a2e3b", borderRadius: 999, padding: "8px 18px" }}
                >
                  {tag}
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Inter" }}>
            <div style={{ display: "flex", fontSize: 28 }}>{site.name}</div>
            <div style={{ display: "flex", fontSize: 22, color: "#a0a5b5", marginTop: 6 }}>ibrahimdayende.me</div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={visual} alt="" width={VISUAL_WIDTH} height={SIZE.height} />
      </div>
    ),
    { ...SIZE, fonts }
  );
}
