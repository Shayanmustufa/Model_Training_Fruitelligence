import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Styleguide from "@/components/sections/Styleguide";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("styleguide");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: "noindex",
  };
}

export default function StyleguidePage() {
  return <Styleguide />;
}
