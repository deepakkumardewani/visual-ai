import type { Page, Route } from '@playwright/test';

import { expect, test } from './fixtures/base';

import type {
  CollectionListItem,
  IImage,
  IImageObject,
  MediaAssetDto,
  MediaAssetListResponse,
} from '@visual-ai/shared';
import { CURRENT_INTRO_VERSION, FeatureType } from '@visual-ai/shared';

import { stubEmptyMediaAssets } from './support/emptyMediaAssets';
import { E2E_WEB_ORIGIN } from './support/env';
import { allFlags, stubFlags } from './support/flagsMock';

const USER_PROFILE_URL = /\/users\/user_/;
const E2E_USER_ID = process.env.E2E_CLERK_USER_ID ?? 'user_e2e';
const FIXTURE_IMAGE_URL = `${E2E_WEB_ORIGIN}/e2e-fixture.png`;
const FIXTURE_DOWNLOAD_URL = `${FIXTURE_IMAGE_URL}?download=1`;
const FIXTURE_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const API_CORS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};

function historyItem(
  id: string,
  prompt: string,
  overrides: Partial<IImageObject> = {},
): IImageObject {
  return {
    _id: id,
    userId: E2E_USER_ID,
    prompt,
    featureType: FeatureType.IMAGE,
    isFavorite: false,
    createdAt: new Date('2026-01-15T12:00:00.000Z'),
    images: [
      {
        name: 'e2e-fixture',
        aiImageUrl: FIXTURE_IMAGE_URL,
        resolution: '1x1',
        aspectRatio: '16:9',
        width: 1,
        height: 1,
        format: 'png',
        bytes: 0,
      } satisfies IImage,
    ],
    ...overrides,
  } as IImageObject;
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    headers: { ...API_CORS, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function gotoSignedIn(page: Page, path: string) {
  await Promise.all([page.waitForResponse(USER_PROFILE_URL), page.goto(path)]);
}

async function stubFixtureImage(page: Page) {
  await page.route('**/e2e-fixture.png**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from(FIXTURE_IMAGE_BASE64, 'base64'),
    }),
  );
}

/** Registered after `stubEmptyMediaAssets`, so this answers the list instead of the empty stub. */
async function stubMediaAssets(page: Page, items: MediaAssetDto[]) {
  const list: MediaAssetListResponse = { items, nextCursor: null };
  await page.route('**/media/assets?**', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return fulfillJson(route, list);
  });
}

type AssetsMockOptions = {
  history?: IImageObject[];
  collections?: CollectionListItem[];
};

async function stubAssetsApi(page: Page, options: AssetsMockOptions = {}) {
  let history = [...(options.history ?? [])];
  let collections = [...(options.collections ?? [])];
  await stubEmptyMediaAssets(page);

  const userPayload = () => ({
    userId: E2E_USER_ID,
    userName: 'e2e_user',
    firstName: 'E2E',
    lastName: 'User',
    fullName: 'E2E User',
    email: process.env.E2E_CLERK_USER_EMAIL ?? 'e2e@example.com',
    credits: 100,
    dailyCredits: 10,
    referralCode: 'E2E',
    // Without this the V2 intro modal auto-opens and its backdrop blocks every tile interaction.
    seenIntroVersion: CURRENT_INTRO_VERSION,
    referrals: [],
    payments: [],
    history,
    favorites: [],
    activities: [],
  });

  await page.route(`**/users/${E2E_USER_ID}`, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    if (route.request().method() !== 'GET') {
      return route.continue();
    }
    return fulfillJson(route, userPayload());
  });

  // Downloads resolve their URL through the plan-aware endpoint (GET /images/:id/download).
  await page.route('**/images/*/download**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    return fulfillJson(route, { url: FIXTURE_DOWNLOAD_URL });
  });

  await page.route('**/collections**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    const url = route.request().url();
    if (route.request().method() === 'GET' && url.includes('/collections?')) {
      return fulfillJson(route, { success: true, collections });
    }
    return route.continue();
  });

  await page.route('**/image/delete**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    const body = route.request().postDataJSON() as {
      image?: IImageObject;
      imageIds?: string[];
    };
    if (route.request().method() === 'DELETE' && body.imageIds?.length) {
      history = history.filter((item) => !body.imageIds!.includes(item._id ?? ''));
      return fulfillJson(route, {
        success: true,
        message: 'Images deleted successfully',
      });
    }
    if (route.request().method() === 'DELETE' && body.image?._id) {
      history = history.filter((item) => item._id !== body.image!._id);
      return fulfillJson(route, {
        success: true,
        image: body.image,
        message: 'Image deleted successfully',
      });
    }
    return route.continue();
  });

  await page.route('**/image/favorite**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    const body = route.request().postDataJSON() as {
      imageId?: string;
      imageIds?: string[];
    };
    if (body.imageIds?.length) {
      history = history.map((item) =>
        body.imageIds!.includes(item._id ?? '') ? { ...item, isFavorite: true } : item,
      );
      return fulfillJson(route, { success: true });
    }
    if (body.imageId) {
      let nextFavorite = false;
      history = history.map((item) => {
        if (item._id === body.imageId) {
          nextFavorite = !item.isFavorite;
          return { ...item, isFavorite: nextFavorite };
        }
        return item;
      });
      return fulfillJson(route, { success: true, isFavorite: nextFavorite });
    }
    return route.continue();
  });

  return {
    getHistory: () => history,
    setCollections: (next: CollectionListItem[]) => {
      collections = next;
    },
  };
}

function assetsPanel(page: Page) {
  return page.getByTestId('dashboard-assets-panel');
}

function assetTiles(page: Page) {
  return assetsPanel(page).getByTestId('visual-grid-print');
}

function assetImage(page: Page, name: RegExp | string) {
  return assetsPanel(page).getByRole('img', { name });
}

async function openAssets(page: Page) {
  await gotoSignedIn(page, '/library');
  await expect(page.getByRole('tab', { name: 'Library', selected: true })).toBeVisible();
  await expect(assetsPanel(page)).toBeVisible();
}

function librarySearch(page: Page) {
  return assetsPanel(page).getByLabel('Search your library');
}

async function hoverFirstTile(page: Page) {
  const tile = assetTiles(page).first();
  await tile.hover();
  return tile;
}

async function openFirstTileMenu(page: Page) {
  const tile = await hoverFirstTile(page);
  await tile.getByTestId('visual-grid-more').click();
}

async function setStaleCollectionSelection(page: Page, collectionId: string) {
  await page.evaluate((id) => {
    const root = document.querySelector('#app') as HTMLElement & {
      __vue_app__?: { _context: { provides: Record<symbol, unknown> } };
    };
    const app = root.__vue_app__;
    if (!app) throw new Error('Vue app unavailable');
    for (const sym of Object.getOwnPropertySymbols(app._context.provides)) {
      const candidate = app._context.provides[sym] as {
        _s?: Map<string, { selectedCollectionId: string | null; collections: unknown[] }>;
      };
      if (candidate?._s?.get) {
        const store = candidate._s.get('collections');
        if (store) {
          store.selectedCollectionId = id;
          store.collections = [];
          return;
        }
      }
    }
    throw new Error('collections store unavailable');
  }, collectionId);
}

test.describe('My library', () => {
  test.beforeEach(async ({ page, context }) => {
    await stubFixtureImage(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  });

  test('empty library explains that nothing has been created yet', async ({ page }) => {
    await stubAssetsApi(page, { history: [] });
    await openAssets(page);

    await test.step('empty copy', async () => {
      const shelf = assetsPanel(page).getByTestId('library-empty');
      await expect(shelf.getByRole('heading', { name: 'Nothing on the shelf yet.' })).toBeVisible();
      await expect(shelf.getByRole('link', { name: 'Make an image' })).toBeVisible();
      await expect(page.getByText('Nothing here yet')).toHaveCount(0);
    });

    await test.step('nothing to count or select', async () => {
      await expect(assetsPanel(page).getByTestId('library-count')).toHaveText('0 things you made');
      await expect(page.getByTestId('library-tab-count-all')).toHaveCount(0);
      await expect(page.getByTestId('library-select-toggle')).toBeDisabled();
      await expect(assetTiles(page)).toHaveCount(0);
    });
  });

  test('library lists my generations', async ({ page }) => {
    const item = historyItem('e2e-asset-1', 'e2e library lighthouse prompt');
    await stubAssetsApi(page, { history: [item] });
    await openAssets(page);

    await test.step('generation visible', async () => {
      await expect(assetImage(page, /e2e library lighthouse/)).toBeVisible();
    });

    await test.step('search and filters available', async () => {
      await expect(librarySearch(page)).toBeVisible();
      await expect(page.getByTestId('library-tabs')).toBeVisible();
      await expect(page.getByTestId('library-sort')).toBeVisible();
      await expect(page.getByTestId('library-favorites-filter')).toBeVisible();
    });
  });

  test('search narrows the library to matching prompts', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [
        historyItem('e2e-search-a', 'e2e unique alpha lantern'),
        historyItem('e2e-search-b', 'e2e beta harbor sunset'),
      ],
    });
    await openAssets(page);

    await librarySearch(page).fill('unique alpha');
    await expect(assetImage(page, /unique alpha lantern/)).toBeVisible();
    await expect(assetImage(page, /beta harbor/)).toHaveCount(0);
  });

  test('type tabs show one type of result', async ({ page }) => {
    await stubFlags(page, allFlags(true));
    await stubAssetsApi(page, {
      history: [
        historyItem('e2e-type-img', 'e2e text to image fox', {
          featureType: FeatureType.IMAGE,
        }),
        historyItem('e2e-type-up', 'e2e upscale mountain', {
          featureType: FeatureType.UPSCALE,
          images: [
            {
              name: 'e2e-upscale',
              enhancedImageUrl: FIXTURE_IMAGE_URL,
              resolution: '1x1',
              aspectRatio: '16:9',
              width: 1,
              height: 1,
              format: 'png',
              bytes: 0,
            } satisfies IImage,
          ],
        }),
      ],
    });
    await stubMediaAssets(page, [
      {
        id: 'e2e-type-track',
        type: 'audio',
        feature: FeatureType.MUSIC,
        modelKey: 'LYRIA_2',
        title: 'e2e harbour theme',
        url: `${E2E_WEB_ORIGIN}/e2e-fixture.mp3`,
        prompt: 'e2e harbour theme',
        durationSec: 30,
        creditsCharged: 0,
        saved: true,
        createdAt: '2026-01-15T12:00:00.000Z',
      },
    ]);
    await openAssets(page);
    const track = assetsPanel(page).getByText('e2e harbour theme').first();
    await expect(assetTiles(page)).toHaveCount(2);
    await expect(track).toBeVisible();

    await test.step('images include tool outputs and exclude audio', async () => {
      await page.getByTestId('library-tab-images').click();
      await expect(assetImage(page, /upscale mountain/)).toBeVisible();
      await expect(assetImage(page, /text to image fox/)).toBeVisible();
      await expect(assetTiles(page)).toHaveCount(2);
      await expect(track).toHaveCount(0);
    });

    await test.step('music excludes images', async () => {
      await page.getByTestId('library-tab-music').click();
      await expect(track).toBeVisible();
      await expect(assetImage(page, /upscale mountain/)).toHaveCount(0);
      await expect(assetTiles(page)).toHaveCount(0);
    });
  });

  test('filters that match nothing explain the empty result', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-filter-empty', 'e2e visible prompt')],
    });
    await openAssets(page);

    await librarySearch(page).fill('no-such-prompt-xyz');
    await expect(
      page.getByRole('heading', {
        name: 'Nothing matches “no-such-prompt-xyz”',
      }),
    ).toBeVisible();
    await assetsPanel(page).getByTestId('library-clear-search').click();
    await expect(librarySearch(page)).toBeFocused();
    await expect(assetTiles(page)).toHaveCount(1);
  });

  test('search survives a reload and resets on a fresh visit', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [
        historyItem('e2e-reload-a', 'e2e reload alpha'),
        historyItem('e2e-reload-b', 'e2e reload beta'),
      ],
    });
    await openAssets(page);

    await librarySearch(page).fill('alpha');
    await expect(assetImage(page, /reload beta/)).toHaveCount(0);
    await expect(page).toHaveURL(/[?&]q=alpha/);

    await test.step('the URL restores the search', async () => {
      await Promise.all([page.waitForResponse(USER_PROFILE_URL), page.reload()]);
      await expect(librarySearch(page)).toHaveValue('alpha');
      await expect(assetImage(page, /reload alpha/)).toBeVisible();
      await expect(assetImage(page, /reload beta/)).toHaveCount(0);
    });

    await test.step('a fresh visit starts unfiltered', async () => {
      await openAssets(page);
      await expect(librarySearch(page)).toHaveValue('');
      await expect(assetImage(page, /reload alpha/)).toBeVisible();
      await expect(assetImage(page, /reload beta/)).toBeVisible();
    });
  });

  test('download saves the selected image', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-dl-1', 'e2e download prompt')],
    });
    await openAssets(page);
    await openFirstTileMenu(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^Download/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^image-.*\.png$/);
  });

  test('copy link copies the image file address', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [
        historyItem('e2e-link-1', 'e2e copy link prompt', {
          images: [
            {
              name: 'e2e-link',
              aiImageUrl: FIXTURE_DOWNLOAD_URL,
              resolution: '1x1',
              aspectRatio: '16:9',
              width: 1,
              height: 1,
              format: 'png',
              bytes: 0,
            } satisfies IImage,
          ],
        }),
      ],
    });
    await openAssets(page);
    await assetsPanel(page).getByRole('button', { name: 'Open e2e copy link prompt' }).click();

    await page.getByRole('button', { name: 'More actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Copy link' }).click();
    await expect(page.getByText('Link copied')).toBeVisible();

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('e2e-fixture.png');
  });

  test('delete asks for confirmation and removes the image', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-del-1', 'e2e delete me prompt')],
    });
    await openAssets(page);
    await openFirstTileMenu(page);

    await page.getByRole('menuitem', { name: /^Delete/ }).click();
    await expect(page.getByRole('heading', { name: 'Delete image' })).toBeVisible();
    await page.getByTestId('library-delete-confirm').click();
    await expect(assetImage(page, /delete me prompt/)).toHaveCount(0);
  });

  test('dismissing delete keeps the image', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-keep-1', 'e2e keep after cancel')],
    });
    await openAssets(page);
    await openFirstTileMenu(page);

    await page.getByRole('menuitem', { name: /^Delete/ }).click();
    await page.getByRole('button', { name: 'Keep', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Delete image' })).toHaveCount(0);
    await expect(assetImage(page, /keep after cancel/)).toBeVisible();
  });

  test('bulk delete removes every selected image', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [
        historyItem('e2e-bulk-a', 'e2e bulk delete alpha'),
        historyItem('e2e-bulk-b', 'e2e bulk delete beta'),
      ],
    });
    await openAssets(page);

    await page.getByTestId('library-select-toggle').click();
    await assetsPanel(page)
      .getByRole('checkbox', { name: /bulk delete alpha/ })
      .click();
    await assetsPanel(page)
      .getByRole('checkbox', { name: /bulk delete beta/ })
      .click();
    await expect(page.getByTestId('library-bulk-count')).toHaveText('2 selected');
    await page.getByTestId('library-bulk-delete').click();
    await expect(page.getByRole('heading', { name: 'Delete 2 items?' })).toBeVisible();
    await page.getByTestId('library-bulk-delete-confirm').click();

    await expect(assetImage(page, /bulk delete alpha/)).toHaveCount(0);
    await expect(assetImage(page, /bulk delete beta/)).toHaveCount(0);
  });

  test('a missing album reads as empty and explains how to fill it', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-missing-col', 'e2e collection missing prompt')],
    });
    await openAssets(page);
    await setStaleCollectionSelection(page, 'col_deleted');

    await expect(page.getByText('this album is empty')).toBeVisible();
    await expect(
      page.getByText('Select images in your library, then add them to this album.'),
    ).toBeVisible();
  });

  test('favorite marks an image', async ({ page }) => {
    await stubAssetsApi(page, {
      history: [historyItem('e2e-fav-1', 'e2e favorite prompt', { isFavorite: false })],
    });
    await openAssets(page);
    const tile = await hoverFirstTile(page);
    const heart = tile.getByRole('button', { name: 'Favorite e2e favorite prompt' });

    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
  });
});
