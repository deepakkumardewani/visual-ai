import type { MediaAssetListResponse } from '@visual-ai/shared';
import type { Page } from '@playwright/test';

import { E2E_WEB_ORIGIN } from './env';

const MEDIA_ASSETS_GLOB = '**/media/assets?**';
const EMPTY_LIST: MediaAssetListResponse = { items: [], nextCursor: null };

/**
 * The shared e2e account accumulates real media assets from the song/video suites, and the
 * assets panel lists them beside image history. Image-history specs stub that list empty so
 * they assert only what they seed.
 */
export async function stubEmptyMediaAssets(page: Page): Promise<void> {
  await page.route(MEDIA_ASSETS_GLOB, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
        'Access-Control-Allow-Credentials': 'true',
      },
      json: EMPTY_LIST,
    });
  });
}
