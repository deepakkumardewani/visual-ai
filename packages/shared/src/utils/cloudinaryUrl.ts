const CLOUDINARY_HOST = 'res.cloudinary.com';
const IMAGE_UPLOAD_SEGMENT = '/image/upload/';

/** Default delivery transform: automatic quality and format. */
export const CLOUDINARY_DEFAULT_TRANSFORM = 'q_auto,f_auto';
/** f_auto can flatten a cut-out to JPEG (black matte); PNG keeps the alpha channel. */
export const CLOUDINARY_ALPHA_TRANSFORM = 'q_auto,f_png';

/** A transformation segment, e.g. `q_auto,f_auto` or `w_400,c_limit` (versions are `v123…`). */
const TRANSFORM_SEGMENT = /^[a-z]{1,3}_[^,/]+(,[a-z]{1,3}_[^,/]+)*$/;

export function isCloudinaryImageUrl(url: string | null | undefined): url is string {
  return Boolean(url && url.includes(CLOUDINARY_HOST) && url.includes(IMAGE_UPLOAD_SEGMENT));
}

/**
 * Inserts `transform` right after `/image/upload/` of a Cloudinary image URL.
 * URLs that already carry a transformation, and non-Cloudinary URLs, are returned unchanged.
 */
export function withCloudinaryTransform(url: string, transform: string): string {
  if (!isCloudinaryImageUrl(url)) return url;

  const insertAt = url.indexOf(IMAGE_UPLOAD_SEGMENT) + IMAGE_UPLOAD_SEGMENT.length;
  const firstSegment = url.slice(insertAt).split('/')[0] ?? '';
  if (TRANSFORM_SEGMENT.test(firstSegment)) return url;

  return `${url.slice(0, insertAt)}${transform}/${url.slice(insertAt)}`;
}

export type CloudinaryImageSource = {
  /** The URL stored when the asset was saved (Cloudinary `secure_url`, or a raw provider URL). */
  url?: string | null;
  publicId?: string | null;
  /** `https://res.cloudinary.com/<cloud>/image/upload` of the current environment. */
  baseUrl?: string | null;
  transform?: string;
};

/**
 * The delivery URL for a stored image. The stored Cloudinary URL is the source of truth because
 * it names the cloud the asset was uploaded to; rebuilding from the public id and this
 * environment's cloud breaks for rows uploaded elsewhere (e.g. prod rows copied to staging).
 * The public id is only used when no Cloudinary URL was stored; a raw provider URL is the last resort.
 */
export function resolveCloudinaryImageUrl({
  url,
  publicId,
  baseUrl,
  transform = CLOUDINARY_DEFAULT_TRANSFORM,
}: CloudinaryImageSource): string {
  if (isCloudinaryImageUrl(url)) return withCloudinaryTransform(url, transform);
  if (publicId && baseUrl) return `${baseUrl.replace(/\/+$/, '')}/${transform}/${publicId}`;
  return url ?? '';
}
