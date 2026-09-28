import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/classify
 *
 * Proxy that forwards the uploaded image to the Python FastAPI inference
 * server (running on Render in production, or localhost:8000 locally).
 *
 * Environment variables:
 *   CLASSIFY_API_URL — full URL of the inference backend
 *                      e.g. https://agrovisoon-classifier-api.onrender.com
 *                      Defaults to http://localhost:8000 for local dev.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60; // Allow up to 60s for Render cold starts

export async function POST(req: NextRequest) {
  // ── Forward the multipart form-data straight through ───────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid request — expected multipart/form-data with an 'image' field." },
      { status: 400 }
    );
  }

  const imageEntry = formData.get("image");
  if (!imageEntry || !(imageEntry instanceof Blob)) {
    return NextResponse.json(
      { error: "No image field found in the request." },
      { status: 400 }
    );
  }

  const classifyApiUrl =
    process.env.CLASSIFY_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000";

  // ── Call Python backend ────────────────────────────────────────────────
  try {
    const backendResponse = await fetch(`${classifyApiUrl}/classify`, {
      method: "POST",
      body: formData,
    });

    if (!backendResponse.ok) {
      const detail = await backendResponse.text();
      console.error("[/api/classify] Backend error:", backendResponse.status, detail);
      return NextResponse.json(
        { error: `Inference server error: ${detail}` },
        { status: backendResponse.status }
      );
    }

    const data = await backendResponse.json();
    return NextResponse.json(data);
  } catch (err) {
    // Network error — backend is unreachable
    console.error("[/api/classify] Backend unreachable:", err);
    return NextResponse.json(
      {
        error:
          "The AI classifier backend is currently offline. " +
          "Please ensure the inference server is running and try again.",
      },
      { status: 503 }
    );
  }
}
