import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload an image using multipart form data." }, { status: 400 });
  }

  const image = form.get("image");
  if (!(image instanceof Blob)) {
    return NextResponse.json({ error: "Choose an image to classify." }, { status: 400 });
  }
  if (!image.size || image.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Choose an image smaller than 2 MB." }, { status: 413 });
  }

  const upstreamForm = new FormData();
  upstreamForm.append("image", image, image instanceof File ? image.name : "fruit.jpg");
  const backend = process.env.CLASSIFY_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000";

  try {
    const response = await fetch(`${backend}/classify/fruits`, {
      method: "POST",
      body: upstreamForm,
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Invalid classifier response");
    }
    if (!response.ok) {
      const detail = (payload as { detail?: unknown }).detail;
      return NextResponse.json(
        { error: typeof detail === "string" ? detail.slice(0, 300) : "Fruit classification failed." },
        { status: response.status },
      );
    }
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { error: "The fruit classifier is unavailable. Check the inference server and try again." },
      { status: 503 },
    );
  }
}
