import type { MediaAssetDto } from '@visual-ai/shared';

import { createLogger } from '@/utils/logger';

const log = createLogger('download-media');

/** Characters no desktop file system accepts in a name. */
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]+/g;

function fileNameOf(asset: MediaAssetDto): string {
  const extension = new URL(asset.url, window.location.origin).pathname.match(/\.\w+$/)?.[0] ?? '';
  return `${asset.title.replace(UNSAFE_FILE_CHARS, ' ').trim()}${extension}`;
}

/**
 * Saves one media file through a blob, so a batch never opens a tab per file (a cross-origin
 * link ignores `download`). Resolves to whether the file was saved.
 */
export async function downloadMediaFile(asset: MediaAssetDto): Promise<boolean> {
  try {
    const response = await fetch(asset.url);
    if (!response.ok) throw new Error(`Download answered ${response.status}`);
    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileNameOf(asset);
    link.click();
    URL.revokeObjectURL(objectUrl);
    return true;
  } catch (error) {
    log.warn('media download failed', { error, assetId: asset.id });
    return false;
  }
}
