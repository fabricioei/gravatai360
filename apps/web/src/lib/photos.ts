import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE, PHOTO_TYPES } from "@g360/shared";

export class PhotoError extends Error {}

/**
 * Regrava a foto: corrige a rotação, reduz para no máximo 1600 px e salva em WebP.
 * O sharp não copia metadados por padrão, então EXIF, GPS, modelo do aparelho e data
 * da câmera são descartados. O arquivo original nunca é guardado.
 */
export async function sanitizePhoto(file: File) {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type))
    throw new PhotoError("Envie uma foto JPG, PNG ou WebP.");
  if (file.size > PHOTO_MAX_BYTES) throw new PhotoError("A foto passa de 8 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  try {
    const body = await sharp(input, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({
        width: PHOTO_MAX_SIDE,
        height: PHOTO_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
    return { body, key: `reports/${randomBytes(16).toString("hex")}.webp` };
  } catch {
    throw new PhotoError("Não foi possível ler a imagem. Tente outra foto.");
  }
}
