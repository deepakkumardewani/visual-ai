import { CLOUDINARY_ALPHA_TRANSFORM, CLOUDINARY_DEFAULT_TRANSFORM } from '@visual-ai/shared';

import type { IImage } from '@/types';
import { FeatureType } from '@/types';

const REMOTE_URL = /^https?:\/\//i;

function cloudinaryUrl(transform: string, publicId: string): string {
  return `${import.meta.env.VITE_CLOUDINARY_BASE_URL}/${transform}/${publicId}`;
}

/**
 * The stored "before" image once the API has uploaded it, or ''. While a job is still finishing
 * the original is only a server-local path, which the browser cannot load.
 */
export function getStoredOriginalUrl(image: IImage | undefined): string {
  if (!image) return '';
  // Foldered ids are real Cloudinary ids; bare multer filenames are not, so prefer the remote URL.
  if (image.originalPublicId?.includes('/')) {
    return cloudinaryUrl(CLOUDINARY_DEFAULT_TRANSFORM, image.originalPublicId);
  }
  if (image.originalImageUrl && REMOTE_URL.test(image.originalImageUrl)) {
    return image.originalImageUrl;
  }
  return '';
}

/** The "before" image for the viewer, falling back to a bare public id for legacy records. */
export function getOriginalImageUrl(image: IImage | undefined): string {
  const stored = getStoredOriginalUrl(image);
  if (stored || !image?.originalPublicId) return stored;
  return cloudinaryUrl(CLOUDINARY_DEFAULT_TRANSFORM, image.originalPublicId);
}

/** The "after" image of a transform result; remove-bg keeps its transparency. */
export function getEnhancedImageUrl(image: IImage | undefined, featureType?: string): string {
  if (!image) return '';
  if (image.enhancedPublicId) {
    const transform =
      featureType === FeatureType.REMOVE_BG
        ? CLOUDINARY_ALPHA_TRANSFORM
        : CLOUDINARY_DEFAULT_TRANSFORM;
    return cloudinaryUrl(transform, image.enhancedPublicId);
  }
  return image.enhancedImageUrl ?? '';
}
