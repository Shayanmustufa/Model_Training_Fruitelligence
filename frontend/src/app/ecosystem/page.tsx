import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Ecosystem from "@/components/ecosystem/Ecosystem";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ecosystemPage");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function EcosystemPage() {
  return <Ecosystem />;
}
