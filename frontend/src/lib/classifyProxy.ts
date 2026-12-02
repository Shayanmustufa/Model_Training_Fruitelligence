import "server-only";
import { NextResponse } from "next/server";
import { BackendConfigurationError, getBackendBaseUrl } from "@/lib/backend";
import { MAX_INFERENCE_IMAGE_BYTES, MAX_INFERENCE_REQUEST_BYTES } from "@/lib/uploadLimits";

class UploadTooLargeError extends Error {}

/** Enforce the multipart limit even when the caller omits Content-Length. */
async function readBoundedForm(request: Request): Promise<FormData> {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_INFERENCE_REQUEST_BYTES) throw new UploadTooLargeError();
  if (!request.body) throw new Error("Missing request body");
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_INFERENCE_REQUEST_BYTES) {
        await reader.cancel();
        throw new UploadTooLargeError();
      }
      chunks.push(new Uint8Array(value));
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Blob(chunks), {
    headers: { "content-type": request.headers.get("content-type") || "" },
  }).formData();
}

export async function proxyClassification(request: Request, endpoint: "/classify" | "/classify/fruits") {
  let form: FormData;
  try {
    form = await readBoundedForm(request);
  } catch (error) {
    return NextResponse.json({ error: error instanceof UploadTooLargeError
      ? "The image is too large. Please choose an image smaller than 4 MB."
      : "Invalid request - expected multipart/form-data with an 'image' field." },
      { status: error instanceof UploadTooLargeError ? 413 : 400 });
  }
  const image = form.get("image");
  if (!(image instanceof Blob)) {
    return NextResponse.json({ error: "No image field found in the request." }, { status: 400 });
  }
  if (image.size > MAX_INFERENCE_IMAGE_BYTES) {
    return NextResponse.json({ error: "The image is too large. Please choose an image smaller than 4 MB." }, { status: 413 });
  }
  // Forward the existing backend contract only; do not forward arbitrary fields.
  const upstreamForm = new FormData();
  upstreamForm.append("image", image, image instanceof File ? image.name : "inference.jpg");
  try {
    const response = await fetch(`${getBackendBaseUrl()}${endpoint}`, {
      method: "POST", body: upstreamForm, cache: "no-store", signal: AbortSignal.timeout(55_000),
    });
    let data: unknown;
    try { data = await response.json(); } catch (error) {
      if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) throw error;
      return NextResponse.json({ error: "The inference server returned an invalid response. Please try again." }, { status: 502 });
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return NextResponse.json({ error: "The inference server returned an invalid response. Please try again." }, { status: 502 });
    }
    const headers = new Headers();
    const timing = response.headers.get("Server-Timing");
    if (timing) headers.set("Server-Timing", timing);
    if (!response.ok) {
      // Preserve useful backend JSON messages without reflecting raw HTML or internal URLs.
      const payload = data as Record<string, unknown>;
      const detail = typeof payload.error === "string" ? payload.error :
        typeof payload.detail === "string" ? payload.detail : "Inference server error. Please try again.";
      const safeDetail = /https?:\/\/|<[^>]+>/.test(detail)
        ? "Inference server error. Please try again." : detail.slice(0, 500);
      return NextResponse.json({ error: safeDetail }, { status: response.status, headers });
    }
    return NextResponse.json(data, { status: response.status, headers });
  } catch (error) {
    if (error instanceof BackendConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    return NextResponse.json({ error: timedOut
      ? "The inference server took too long to respond. Please try again."
      : "The AI classifier backend is currently offline. Please ensure the inference server is running and try again." },
      { status: timedOut ? 504 : 503 });
  }
}
