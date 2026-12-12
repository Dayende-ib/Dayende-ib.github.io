"use client";

import { forwardRef, type ComponentProps } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";

import { trackEvent } from "@/components/Analytics";
import { projectPath } from "@/lib/projectPath";

type ProjectLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { id: string };

/** Lien vers la page d'un projet, avec le suivi "project-open". */
const ProjectLink = forwardRef<HTMLAnchorElement, ProjectLinkProps>(function ProjectLink(
  { id, onClick, ...props },
  ref
) {
  const locale = useLocale();

  return (
    <Link
      ref={ref}
      href={projectPath(locale, id)}
      onClick={(event) => {
        trackEvent("project-open", { id });
        onClick?.(event);
      }}
      {...props}
    />
  );
});

export default ProjectLink;
