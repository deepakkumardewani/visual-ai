import type { MediaAssetDto } from '@visual-ai/shared';

import type { IImageObject } from '@/types';

/** The provider deletes a file that was not stored about an hour after making it. */
export const DOWNLOAD_WINDOW_MS = 60 * 60 * 1000;

const DEADLINE_FORMAT = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
/** With seconds: two image runs can finish within a minute and share a title. */
const MADE_AT_FORMAT = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

/** What tells one unsaved result from another, e.g. "made 3:42:10 PM". */
export const madeAtLabel = (madeAt: number) => `made ${MADE_AT_FORMAT.format(madeAt)}`;

export const downloadDeadline = (madeAt: number) =>
  DEADLINE_FORMAT.format(madeAt + DOWNLOAD_WINDOW_MS);

export const isDownloadExpired = (madeAt: number, now: number) =>
  now - madeAt >= DOWNLOAD_WINDOW_MS;

/** A media asset in the shape `UnsavedResultNotice` takes; it only reads the url, to download it. */
export function toUnsavedResult(asset: MediaAssetDto): IImageObject {
  return {
    userId: '',
    prompt: asset.prompt ?? asset.title,
    featureType: asset.feature,
    images: [
      {
        name: asset.title,
        aiImageUrl: asset.url,
        resolution: '',
        aspectRatio: '',
        width: asset.width ?? 0,
        height: asset.height ?? 0,
        format: asset.format ?? '',
        bytes: asset.bytes ?? 0,
      },
    ],
  };
}
