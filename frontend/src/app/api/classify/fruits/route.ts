import { proxyClassification } from "@/lib/classifyProxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  return proxyClassification(request, "/classify/fruits");
}
