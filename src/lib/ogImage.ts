/** Image de partage des pages hors projets, générée au build par app/og/[locale]/[image]. */
export const siteOgImage = (locale: string) => ({
  url: `https://ibrahimdayende.me/og/${locale}/accueil.png`,
  width: 1200,
  height: 630,
  alt:
    locale === "fr"
      ? "Ibrahim Dayende OUGDA — Développeur Full-Stack Web & Mobile"
      : "Ibrahim Dayende OUGDA — Full-Stack Web & Mobile Developer"
});
