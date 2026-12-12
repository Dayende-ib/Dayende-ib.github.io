import type { MetadataRoute } from "next";

import { projects } from "@/data/projects";
import { projectPath } from "@/lib/projectPath";

import { locales } from "../i18n";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://ibrahimdayende.me";

  return [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1
    },
    {
      url: `${baseUrl}/fr`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9
    },
    {
      url: `${baseUrl}/en`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9
    },
    {
      url: `${baseUrl}/fr/recruteur`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8
    },
    {
      url: `${baseUrl}/en/recruteur`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8
    },
    ...projects.flatMap((project) =>
      locales.map((locale) => ({
        url: `${baseUrl}${projectPath(locale, project.id)}`,
        lastModified: new Date(),
        changeFrequency: "monthly" as const,
        priority: 0.7,
        alternates: {
          languages: {
            fr: `${baseUrl}${projectPath("fr", project.id)}`,
            en: `${baseUrl}${projectPath("en", project.id)}`
          }
        }
      }))
    )
  ];
}
