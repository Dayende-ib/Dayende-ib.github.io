"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";

import { projectsById } from "@/data/projects";
import { projectPath } from "@/lib/projectPath";

const HASH_PREFIX = "#project-";

/** Les liens déjà partagés (/fr/#project-mindease) mènent à la page du projet. */
export default function LegacyProjectHash() {
  const locale = useLocale();
  const router = useRouter();

  useEffect(() => {
    const redirect = () => {
      const { hash } = window.location;
      if (!hash.startsWith(HASH_PREFIX)) return;
      const id = hash.slice(HASH_PREFIX.length);
      if (projectsById[id]) router.replace(projectPath(locale, id));
    };
    redirect();
    window.addEventListener("hashchange", redirect);
    return () => window.removeEventListener("hashchange", redirect);
  }, [locale, router]);

  return null;
}
