import { resolveCloudinaryImageUrl } from '@visual-ai/shared';

import type { IImage } from '@/types';

import { getEnhancedImageUrl } from '@/utils/transformImageUrls';

/**
 * The delivery URL of a history image. The stored Cloudinary URL wins over a public id rebuilt
 * with this environment's cloud, which 404s for rows uploaded to another cloud. Tool results
 * (no generated image) fall back to their enhanced output. Returns '' when nothing is loadable.
 */
export function getStoredImageUrl(image: IImage | undefined, featureType?: string): string {
  if (!image) return '';
  const generated = resolveCloudinaryImageUrl({
    url: image.aiImageUrl,
    publicId: image.aiImagePublicId,
    baseUrl: import.meta.env.VITE_CLOUDINARY_BASE_URL,
  });
  return generated || getEnhancedImageUrl(image, featureType);
}
