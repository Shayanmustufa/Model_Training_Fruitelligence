/** Leave room for multipart boundaries below Vercel's 4.5 MB request limit. */
export const MAX_INFERENCE_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_INFERENCE_REQUEST_BYTES = 4_400_000;
