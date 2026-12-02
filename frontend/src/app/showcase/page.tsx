import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Showcase from "@/components/showcase/Showcase";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("showcasePage");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function ShowcasePage() {
  return <Showcase />;
}
