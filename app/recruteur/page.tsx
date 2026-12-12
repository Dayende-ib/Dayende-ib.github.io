import EnglishRedirect from "@/components/EnglishRedirect";
import LocaleProviders from "@/components/LocaleProviders";

import { defaultLocale } from "../../i18n";
import RecruiterPage, { generateMetadata as generateRecruiterMetadata } from "../[locale]/recruteur/page";

/* Raccourci à partager : ibrahimdayende.me/recruteur (français, ou anglais selon le navigateur) */
const params = Promise.resolve({ locale: defaultLocale });

export const generateMetadata = () => generateRecruiterMetadata({ params });

export default function RecruiterRootPage() {
  return (
    <>
      <EnglishRedirect path="recruteur/" />
      <LocaleProviders locale={defaultLocale}>
        <RecruiterPage params={params} />
      </LocaleProviders>
    </>
  );
}
