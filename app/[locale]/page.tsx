import { setRequestLocale } from "next-intl/server";

import Assistant from "@/components/assistant/Assistant";
import BackToTop from "@/components/BackToTop";
import CommandPalette from "@/components/CommandPalette";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import LegacyProjectHash from "@/components/projects/LegacyProjectHash";
import About from "@/components/sections/About";
import Contact from "@/components/sections/Contact";
import Hero from "@/components/sections/Hero";
import Impact from "@/components/sections/Impact";
import Projects from "@/components/sections/Projects";
import Services from "@/components/sections/Services";
import Skills from "@/components/sections/Skills";

export default async function HomePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <LegacyProjectHash />
      <Navbar />
      <CommandPalette />
      <main id="main">
        <Hero locale={locale} />
        <Impact />
        <Skills />
        <Services locale={locale} />
        <Projects locale={locale} />
        <About locale={locale} />
        <Contact locale={locale} />
      </main>
      <Footer locale={locale} />
      <BackToTop />
      <Assistant />
    </div>
  );
}
