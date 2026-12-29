import { fillPaper, SKETCH_CANVAS_SIZE } from '@/composables/useSketchCanvas';

export const UNREADABLE_IMAGE_COPY = "Couldn't read this image";

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch (cause) {
    throw new Error(UNREADABLE_IMAGE_COPY, { cause });
  }
}

/** Centres the whole image on a square sheet of the sketch canvas size. */
function letterbox(bitmap: ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SKETCH_CANVAS_SIZE;
  canvas.height = SKETCH_CANVAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(UNREADABLE_IMAGE_COPY);
  // The bars beside a non-square upload match the paper of a drawn sketch.
  fillPaper(ctx);
  const scale = SKETCH_CANVAS_SIZE / Math.max(bitmap.width, bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const left = Math.round((SKETCH_CANVAS_SIZE - width) / 2);
  const top = Math.round((SKETCH_CANVAS_SIZE - height) / 2);
  ctx.drawImage(bitmap, left, top, width, height);
  return canvas;
}

/** The name follows the encoded type: the reference upload reads the extension before the MIME. */
function encode(canvas: HTMLCanvasElement, source: File): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error(UNREADABLE_IMAGE_COPY));
      const baseName = source.name.replace(/\.[^.]*$/, '');
      const extension = EXTENSION_BY_MIME[blob.type] ?? 'png';
      resolve(new File([blob], `${baseName}.${extension}`, { type: blob.type }));
    }, source.type);
  });
}

/**
 * Keeps an upload no larger than a drawn sketch. An image that already fits is returned as is;
 * a larger one is scaled down and letterboxed to the square sketch aspect.
 */
export async function downscaleImage(file: File): Promise<File> {
  const bitmap = await decode(file);
  try {
    const fits = bitmap.width <= SKETCH_CANVAS_SIZE && bitmap.height <= SKETCH_CANVAS_SIZE;
    return fits ? file : await encode(letterbox(bitmap), file);
  } finally {
    bitmap.close();
  }
}
