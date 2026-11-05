export const SITE_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const SITE_IMAGE_MAX_INPUT = 15 * 1024 * 1024;

/** Resizes a photo in the browser (max side `maxDim`) and re-encodes as WebP/JPEG to keep uploads light. */
export async function compressImage(file: File, maxDim = 1920, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, quality));
  const webp = await encode("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("Não foi possível processar a imagem.");
  return jpeg;
}

export function validateSiteImage(file: File): string | null {
  if (!SITE_IMAGE_TYPES.includes(file.type)) return "Envie uma imagem PNG, JPG ou WEBP.";
  if (file.size > SITE_IMAGE_MAX_INPUT) return "A imagem deve ter no máximo 15 MB.";
  return null;
}
