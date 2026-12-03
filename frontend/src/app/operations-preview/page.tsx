import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import OperationsPreview from "@/components/operations/OperationsPreview";

export default async function OperationsPreviewPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  if (process.env.NODE_ENV !== "development" || process.env.OPERATIONS_PREVIEW !== "1") notFound();
  const request = await headers();
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.get("host") ?? "")) notFound();
  if ((await searchParams).box === "fast-box") redirect("/fast-box-trace.html");
  return <OperationsPreview />;
}
