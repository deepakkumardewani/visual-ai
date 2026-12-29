import type { MediaAssetDto } from '@visual-ai/shared';

import { useAppStore } from '@/stores/app';

import type { IImageObject } from '@/types';

import { downloadImage, downloadItemImage } from '@/utils/helpers';

const FAILED_TEXT = 'Could not download the file.';
const RETRY_LABEL = 'Try again';

/** Downloads an output and, when that fails, says so with a way to retry. */
export function useOutputDownload() {
  const appStore = useAppStore();

  async function attempt(run: () => Promise<boolean>): Promise<void> {
    if (await run()) return;
    appStore.snackbarText = FAILED_TEXT;
    appStore.snackbarDetail = {
      action: { label: RETRY_LABEL, run: () => void attempt(run) },
    };
    appStore.snackbar = true;
  }

  const download = (asset: MediaAssetDto) => attempt(() => downloadImage(undefined, asset.url));

  /** For a result held as an image object, such as one that was delivered but not stored. */
  const downloadItem = (item: IImageObject) => attempt(() => downloadItemImage(undefined, item, 0));

  return { download, downloadItem };
}
