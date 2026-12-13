import { getTranslations } from "next-intl/server";

import { caseStudyIds, projects } from "@/data/projects";
import { site } from "@/data/site";
import { allSkills, getSkillName } from "@/data/skills";
import type { KbEntry, Knowledge, Lang } from "@/lib/assistant/engine";
import { projectPath } from "@/lib/projectPath";

import { locales } from "../../../i18n";

/*
 * Base de connaissances de l'assistant, générée au build : /assistant/fr.json et /assistant/en.json.
 * Tout vient des données et des traductions du site : modifier un texte met l'assistant à jour.
 */

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ file: `${locale}.json` }));
}

type Item = { title: string; description: string; impact: string; role: string; metrics: { value: string; label: string }[]; caseStudy: { challenge: string; approach: string; result: string } };

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const lang = (await params).file.replace(/\.json$/, "") as Lang;
  const t = await getTranslations({ locale: lang });
  const raw = <T,>(key: string) => t.raw(key) as T;

  const info = raw<KbEntry[]>("recruiter.info");
  const categories = raw<Record<string, string>>("projects.categories");
  const services = raw<Record<string, { title: string; description: string }>>("services.items");
  const steps = raw<Record<string, { title: string; description: string; deliverable: string }>>("services.process.steps");
  const articles = raw<Record<string, { title: string; tag: string; date: string; url: string }>>("blog.items");
  const domains = raw<Record<string, { label: string }>>("skills.domains");

  const knowledge: Knowledge = {
    lang,
    name: site.name,
    role: t("about.role"),
    info: { contract: info[0], availability: info[1], location: info[2], languages: info[3] },
    response: t("about.facts.response.value"),
    achievement: { title: t("about.achievement.title"), description: t("about.achievement.description"), project: "anam-meteo-eval" },
    proofs: raw("recruiter.proofs"),
    stack: raw("recruiter.stack"),
    timeline: raw("recruiter.timeline"),
    services: Object.entries(services).map(([key, service]) => ({ key, title: service.title, description: service.description })),
    process: Object.values(steps),
    articles: Object.values(articles).map((article) => ({
      ...article,
      url: article.url.startsWith("#project-") ? projectPath(lang, article.url.slice("#project-".length)) : article.url
    })),
    domains: Object.fromEntries(Object.entries(domains).map(([key, domain]) => [key, domain.label])),
    skills: allSkills.map((skill) => ({ id: skill.id, name: getSkillName(skill, lang), domain: skill.domain, projects: skill.projects })),
    projects: projects.map((project) => {
      const item = raw<Item>(`projects.items.${project.id}`);
      return {
        id: project.id,
        title: item.title,
        short: item.title.split(/\s[-–—]\s/)[0],
        category: project.category,
        categoryLabel: categories[project.category],
        // Les tags sont communs aux deux langues ; seul « IA » se traduit
        tags: project.tags.map((tag) => (lang === "en" && tag === "IA" ? "AI" : tag)),
        description: item.description,
        impact: item.impact,
        role: item.role,
        metrics: item.metrics ?? [],
        challenge: item.caseStudy.challenge,
        approach: item.caseStudy.approach,
        result: item.caseStudy.result,
        path: projectPath(lang, project.id),
        image: project.image,
        liveUrl: project.liveUrl,
        codeUrl: project.codePrivate ? undefined : project.codeUrl,
        demoPath: project.demoPath ? `/${lang}${project.demoPath}/` : undefined,
        company: project.company,
        featured: Boolean(project.featured),
        caseStudy: (caseStudyIds as readonly string[]).includes(project.id),
        award: Boolean(project.award),
        client: Boolean(project.clientProject),
        wip: project.status === "wip"
      };
    }),
    links: {
      email: site.email,
      whatsapp: site.whatsapp,
      linkedin: site.linkedin,
      github: site.github,
      cv: `/cv/${site.cv[lang]}`,
      recruiter: `/${lang}/recruteur/`,
      contact: `/${lang}/#contact`,
      results: `/${lang}/#impact`,
      skills: `/${lang}/#skills`
    },
    answers: raw("assistant.answers"),
    labels: raw("assistant.labels"),
    suggest: raw("assistant.suggest")
  };

  return Response.json(knowledge);
}
