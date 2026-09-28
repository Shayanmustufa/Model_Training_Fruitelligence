export const INFERENCE_INPUT_SIZE = 224;
const JPEG_QUALITY = 0.9;

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("canvas.toBlob returned null"));
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

function drawStretched(
  source: CanvasImageSource,
  width: number,
  height: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = INFERENCE_INPUT_SIZE;
  canvas.height = INFERENCE_INPUT_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not get 2d canvas context");
  }
  ctx.drawImage(source, 0, 0, width, height, 0, 0, INFERENCE_INPUT_SIZE, INFERENCE_INPUT_SIZE);
  return canvas;
}

async function resizeWithCreateImageBitmap(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    resizeWidth: INFERENCE_INPUT_SIZE,
    resizeHeight: INFERENCE_INPUT_SIZE,
    resizeQuality: "high",
    imageOrientation: "from-image",
  });
  try {
    const canvas = drawStretched(bitmap, bitmap.width, bitmap.height);
    return await canvasToJpegBlob(canvas);
  } finally {
    bitmap.close();
  }
}

function resizeWithHtmlImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const canvas = drawStretched(image, image.naturalWidth, image.naturalHeight);
        canvasToJpegBlob(canvas).then(resolve).catch(reject);
      } catch (err) {
        reject(err);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image for resize"));
    };
    image.src = url;
  });
}

/**
 * Stretch-resize to 224×224 JPEG to match training Resize((224, 224)).
 * Preview should continue to use the original file.
 */
export async function resizeImageForInference(file: File): Promise<Blob> {
  try {
    return await resizeWithCreateImageBitmap(file);
  } catch {
    return await resizeWithHtmlImage(file);
  }
}
