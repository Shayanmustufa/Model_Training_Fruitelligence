import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Ecosystem from "@/components/ecosystem/Ecosystem";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ecosystemPage");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function EcosystemPage() {
  return <Ecosystem growerAccess={process.env.OPERATIONS_LIVE === "1"}
    growerPreview={(process.env.NODE_ENV === "development" && process.env.OPERATIONS_PREVIEW === "1") ||
      (process.env.NODE_ENV === "production" && process.env.GEOFENCING_PUBLIC_PREVIEW === "1")} />;
}
