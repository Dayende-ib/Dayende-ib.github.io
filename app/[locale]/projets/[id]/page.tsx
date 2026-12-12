import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import ProjectPageView from "@/components/projects/ProjectPageView";
import { projects, projectsById } from "@/data/projects";
import { site } from "@/data/site";
import { projectPath } from "@/lib/projectPath";

import { defaultLocale, locales, type Locale } from "../../../../i18n";

type ProjectPageProps = {
  params: Promise<{ locale: string; id: string }>;
};

/** Longueur au-delà de laquelle les moteurs coupent la description */
const DESCRIPTION_LENGTH = 160;

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((project) => ({ id: project.id }));
}

const resolveLocale = (locale: string): Locale =>
  locales.includes(locale as Locale) ? (locale as Locale) : defaultLocale;

const truncate = (text: string) =>
  text.length <= DESCRIPTION_LENGTH
    ? text
    : `${text.slice(0, text.lastIndexOf(" ", DESCRIPTION_LENGTH - 1)).replace(/[\s,;:.–-]+$/, "")}…`;

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { locale: rawLocale, id } = await params;
  if (!projectsById[id]) return {};
  const locale = resolveLocale(rawLocale);
  const t = await getTranslations({ locale, namespace: "projects" });
  const title = t(`items.${id}.title`);
  const description = truncate(t(`items.${id}.description`));
  const image = { url: `/og/${locale}/${id}.png`, width: 1200, height: 630, alt: title };

  return {
    title: `${title} | ${site.shortName}`,
    description,
    alternates: {
      canonical: projectPath(locale, id),
      languages: {
        fr: projectPath("fr", id),
        en: projectPath("en", id),
        "x-default": projectPath(defaultLocale, id)
      }
    },
    openGraph: {
      title,
      description,
      type: "article",
      url: projectPath(locale, id),
      locale: locale === "fr" ? "fr_FR" : "en_US",
      siteName: "Ibrahim Dayende OUGDA",
      images: [image]
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] }
  };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { locale: rawLocale, id } = await params;
  const locale = resolveLocale(rawLocale);
  if (!projectsById[id]) notFound();
  setRequestLocale(locale);
  return <ProjectPageView locale={locale} id={id} />;
}
