"use client";

import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { toast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";

export default function CopyLinkButton() {
  const t = useTranslations("projects");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast(t("linkCopied"));
    } catch {
      // Presse-papiers refusé : rien à faire
    }
  };

  return (
    <Button type="button" variant="ghost" size="lg" onClick={copy}>
      <Link2 />
      {t("copyLink")}
    </Button>
  );
}
