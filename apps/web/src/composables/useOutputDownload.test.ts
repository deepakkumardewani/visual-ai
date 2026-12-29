import type { MediaAssetDto } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useOutputDownload } from '@/composables/useOutputDownload';

import { useAppStore } from '@/stores/app';

const downloadImage = vi.hoisted(() => vi.fn());
vi.mock('@/utils/helpers', async (original) => ({
  ...(await original<typeof import('@/utils/helpers')>()),
  downloadImage,
}));

const ASSET = { id: 'v1', type: 'video', url: 'https://cdn.test/v.mp4' } as MediaAssetDto;

beforeEach(() => {
  setActivePinia(createPinia());
  downloadImage.mockReset();
});

describe('useOutputDownload', () => {
  it('stays quiet when the file downloads', async () => {
    downloadImage.mockResolvedValue(true);
    await useOutputDownload().download(ASSET);
    expect(downloadImage).toHaveBeenCalledWith(undefined, ASSET.url);
    expect(useAppStore().snackbar).toBe(false);
  });

  it('says a download failed and retries the same file', async () => {
    downloadImage.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const appStore = useAppStore();
    await useOutputDownload().download(ASSET);
    expect(appStore.snackbar).toBe(true);
    expect(appStore.snackbarText).toBe('Could not download the file.');
    expect(appStore.snackbarDetail?.tone).toBeUndefined();
    expect(appStore.snackbarDetail?.action?.label).toBe('Try again');
    appStore.snackbarDetail?.action?.run();
    expect(downloadImage).toHaveBeenCalledTimes(2);
    expect(downloadImage).toHaveBeenLastCalledWith(undefined, ASSET.url);
  });
});
