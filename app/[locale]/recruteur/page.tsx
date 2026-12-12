import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import RecruiterView from "@/components/recruiter/RecruiterView";

import { defaultLocale, locales, type Locale } from "../../../i18n";

type RecruiterPageProps = {
  params: Promise<{ locale: string }>;
};

const resolveLocale = (locale: string): Locale =>
  locales.includes(locale as Locale) ? (locale as Locale) : defaultLocale;

export async function generateMetadata({ params }: RecruiterPageProps): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "recruiter" });

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: {
      canonical: `/${locale}/recruteur`,
      languages: {
        fr: "/fr/recruteur",
        en: "/en/recruteur",
        "x-default": "/recruteur"
      }
    },
    openGraph: {
      title: t("metaTitle"),
      description: t("metaDescription"),
      type: "profile",
      url: `/${locale}/recruteur`
    }
  };
}

export default async function RecruiterPage({ params }: RecruiterPageProps) {
  const locale = resolveLocale((await params).locale);
  setRequestLocale(locale);
  return <RecruiterView locale={locale} />;
}
