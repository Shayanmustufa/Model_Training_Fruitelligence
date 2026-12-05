import { redirect } from "next/navigation";
import ShowcaseLegacyRedirect from "@/components/operations/ShowcaseLegacyRedirect";

export default function ShowcasePage() {
  const available = (process.env.NODE_ENV === "development" && process.env.OPERATIONS_PREVIEW === "1") ||
    (process.env.NODE_ENV === "production" && process.env.GEOFENCING_PUBLIC_PREVIEW === "1");
  if (!available) redirect("/ecosystem");
  return <ShowcaseLegacyRedirect />;
}
