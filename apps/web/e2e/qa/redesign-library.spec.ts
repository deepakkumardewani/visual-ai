import { mergeTests, type Page, type Route } from '@playwright/test';
import { CURRENT_INTRO_VERSION, FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { allFlags, stubFlags } from '../support/flagsMock';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const SHOT_DIR = 'test-results/qa/redesign-library';
const MEDIA_URL = `${E2E_WEB_ORIGIN}/e2e-media`;
const URL_BY_TYPE: Record<MediaAssetDto['type'], string> = {
  audio: `${MEDIA_URL}/sample.mp3`,
  video: `${MEDIA_URL}/placeholder.mp4`,
  image: `${MEDIA_URL}/placeholder.webp`,
};
const THEME_STORAGE_KEY = 'visual-ai-theme';
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];
const THEMES = ['light', 'dark'] as const;
const API_CORS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};

type AssetOptions = {
  title: string;
  feature: FeatureType;
  type?: MediaAssetDto['type'];
  /** Higher is older, so list order in a test reads newest to oldest. */
  age: number;
  durationSec?: number;
  favorite?: boolean;
};

function asset(options: AssetOptions): MediaAssetDto {
  const { title, feature, type = 'audio', age, durationSec = 30, favorite = false } = options;
  const id = `lib-${title.toLowerCase().replace(/\W+/g, '-')}`;
  return {
    id,
    type,
    feature,
    modelKey: 'E2E_STUB',
    title,
    prompt: `${title} prompt`,
    url: URL_BY_TYPE[type],
    durationSec,
    favorite,
    creditsCharged: 0,
    saved: true,
    createdAt: new Date(Date.UTC(2026, 0, 20 - age, 12)).toISOString(),
  };
}

const { MUSIC, SONG, SPEECH, VIDEO, WATERMARK_IMAGE, IMAGE } = FeatureType;

/** No songs on purpose: 3 images (2 generations + 1 tool output), 2 videos, 2 music, 1 speech. */
const MIXED_ASSETS: MediaAssetDto[] = [
  asset({ title: 'Watermarked Pier', feature: WATERMARK_IMAGE, type: 'image', age: 1 }),
  asset({ title: 'Kite Video', feature: VIDEO, type: 'video', age: 2 }),
  asset({ title: 'Tram Video', feature: VIDEO, type: 'video', age: 3 }),
  asset({ title: 'Harbor Theme', feature: MUSIC, age: 4 }),
  asset({ title: 'Night Theme', feature: MUSIC, age: 5 }),
  asset({ title: 'Welcome Voice', feature: SPEECH, age: 6 }),
];
const MIXED_IMAGE_PROMPTS = ['Lighthouse print', 'Orchard print'];
const MIXED_TOTAL = '8';
const TYPE_TAB_COUNTS = { images: 3, videos: 2, music: 2, speech: 1 };

/** Newest to oldest; every sort gives a different order of these four. */
const MUSIC_ASSETS: MediaAssetDto[] = [
  asset({ title: 'Cedar', feature: MUSIC, age: 1, durationSec: 60 }),
  asset({ title: 'Amber', feature: MUSIC, age: 2, durationSec: 40 }),
  asset({ title: 'Dune', feature: MUSIC, age: 3, durationSec: 20, favorite: true }),
  asset({ title: 'Birch', feature: MUSIC, age: 4, durationSec: 90 }),
];

async function fulfillJson(route: Route, body: unknown) {
  if (route.request().method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: API_CORS });
  }
  return route.fulfill({ status: 200, headers: API_CORS, json: body });
}

/** Legacy image generations come with the profile, not with /media/assets. */
function imageGeneration(prompt: string, index: number) {
  return {
    _id: `lib-generation-${index}`,
    userId: E2E_USER_ID,
    prompt,
    featureType: IMAGE,
    isFavorite: false,
    createdAt: new Date(Date.UTC(2026, 0, 10 - index, 12)).toISOString(),
    images: [
      {
        name: `lib-generation-${index}`,
        aiImageUrl: URL_BY_TYPE.image,
        resolution: '1x1',
        aspectRatio: '1:1',
        width: 1,
        height: 1,
        format: 'webp',
        bytes: 0,
      },
    ],
  };
}

async function stubAccount(page: Page, imagePrompts: string[]) {
  await stubFlags(page, allFlags(true));
  await page.route(`**/users/${E2E_USER_ID}`, (route) => {
    if (!['GET', 'OPTIONS'].includes(route.request().method())) return route.fallback();
    return fulfillJson(route, {
      userId: E2E_USER_ID,
      userName: 'e2e_user',
      firstName: 'E2E',
      lastName: 'User',
      fullName: 'E2E User',
      email: 'e2e@example.com',
      credits: 100,
      dailyCredits: 10,
      referralCode: 'E2E',
      // Otherwise the intro modal opens over the page.
      seenIntroVersion: CURRENT_INTRO_VERSION,
      referrals: [],
      payments: [],
      history: imagePrompts.map(imageGeneration),
      favorites: [],
      activities: [],
    });
  });
  await page.route('**/collections?**', (route) =>
    fulfillJson(route, { success: true, collections: [] }),
  );
}

const panel = (page: Page) => page.getByTestId('dashboard-assets-panel');
const libraryTabs = (page: Page) => page.getByRole('tablist', { name: 'Library type' });
const tabNamed = (page: Page, name: string) =>
  libraryTabs(page).getByRole('tab', { name: new RegExp(`^${name}( \\d+)?$`) });
const search = (page: Page) => panel(page).getByLabel('Search your library');
const sortTrigger = (page: Page) => panel(page).getByRole('button', { name: /^Sort: / });
const sortList = (page: Page) => page.getByRole('listbox', { name: 'Sort' });
const sortOption = (page: Page, name: string) =>
  sortList(page).getByRole('option', { name, exact: true });

/** The pill names the current sort, and the list ticks that one alone. */
async function expectSort(page: Page, label: string) {
  await expect(sortTrigger(page)).toHaveAccessibleName(`Sort: ${label}`);
  await sortTrigger(page).click();
  await expect(sortList(page).getByRole('option', { selected: true })).toHaveText([label]);
  await expect(sortOption(page, label)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sortList(page)).toHaveCount(0);
  await expect(sortTrigger(page)).toBeFocused();
}
const trackTitles = (page: Page) => panel(page).getByTestId('track-row-title');
const prints = (page: Page) => panel(page).getByTestId('visual-grid-print');

async function expectListLoaded(page: Page) {
  await expect(page.getByTestId('library-view')).toHaveAttribute('data-state', 'list');
}

/** Waits for every finite animation, so a screenshot never catches the list cross-fade. */
async function shoot(page: Page, name: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

const locationOf = (page: Page) => {
  const { pathname, search: query, hash } = new URL(page.url());
  return `${pathname}${query}${hash}`;
};

test.afterEach(async ({ mediaGenerationStub }) => {
  // Mock-only guard: browsing the library never reaches a paid generate endpoint.
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});

test(
  '/assets and /assets?x=1#h redirect to /library with query and hash',
  { tag: ['@critical'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page, []);
    await mediaGenerationStub.stubLibrary(MUSIC_ASSETS);

    await page.goto('/assets');
    await expectListLoaded(page);
    expect(locationOf(page)).toBe('/library');
    await expect(trackTitles(page)).toHaveText(['Cedar', 'Amber', 'Dune', 'Birch']);

    await page.goto('/assets?x=1#h');
    await expectListLoaded(page);
    await expect(trackTitles(page)).toHaveCount(4);
    expect(locationOf(page)).toBe('/library?x=1#h');
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
    await shoot(page, 'redirect-from-assets');
  },
);

test(
  '/library?tab=songs&q=lofi&sort=title restores all three',
  { tag: ['@critical'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page, []);
    await mediaGenerationStub.stubLibrary([
      asset({ title: 'Lofi Zephyr', feature: SONG, age: 1 }),
      asset({ title: 'Ocean Waltz', feature: SONG, age: 2 }),
      asset({ title: 'Lofi Anchor', feature: SONG, age: 3 }),
      asset({ title: 'Lofi Music Loop', feature: MUSIC, age: 4 }),
    ]);
    const expectRestored = async () => {
      await expectListLoaded(page);
      await expect(tabNamed(page, 'Songs')).toHaveAttribute('aria-selected', 'true');
      await expect(search(page)).toHaveValue('lofi');
      await expectSort(page, 'Title A-Z');
      await expect(trackTitles(page)).toHaveText(['Lofi Anchor', 'Lofi Zephyr']);
      expect(locationOf(page)).toBe('/library?tab=songs&q=lofi&sort=title');
    };

    await page.goto('/library?tab=songs&q=lofi&sort=title');
    await expectRestored();
    await shoot(page, 'deep-link-songs-lofi-title');

    await page.reload();
    await expectRestored();
  },
);

test(
  '/library?tab=bogus shows All with no console error',
  { tag: ['@critical'] },
  async ({ page, mediaGenerationStub }) => {
    // The console guard (qa fixture) fails this test on any console.error.
    await stubAccount(page, MIXED_IMAGE_PROMPTS);
    await mediaGenerationStub.stubLibrary(MIXED_ASSETS);

    await page.goto('/library?tab=bogus');
    await expectListLoaded(page);

    await expect(tabNamed(page, 'All')).toHaveAttribute('aria-selected', 'true');
    await expect(libraryTabs(page).locator('[aria-selected="true"]')).toHaveCount(1);
    await expect(page.getByTestId('library-count')).toHaveText(`${MIXED_TOTAL} things you made`);
    await expect(trackTitles(page)).toHaveText(['Harbor Theme', 'Night Theme', 'Welcome Voice']);
    await expect(prints(page)).toHaveCount(5);
    await shoot(page, 'bogus-tab-shows-all');
  },
);

test(
  'tab arrow-key navigation and ARIA',
  { tag: ['@high'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page, MIXED_IMAGE_PROMPTS);
    await mediaGenerationStub.stubLibrary(MIXED_ASSETS);
    await page.goto('/library');
    await expectListLoaded(page);

    const tabs = libraryTabs(page).getByRole('tab');
    const tabpanel = panel(page).getByRole('tabpanel');
    await expect(tabs).toHaveText([
      'All 8',
      'Images 3',
      'Videos 2',
      'Music 2',
      'Songs',
      'Speech 1',
    ]);

    const expectActive = async (name: string) => {
      const active = tabNamed(page, name);
      await expect(active).toBeFocused();
      await expect(active).toHaveAttribute('aria-selected', 'true');
      await expect(active).toHaveAttribute('tabindex', '0');
      await expect(libraryTabs(page).locator('[aria-selected="true"]')).toHaveCount(1);
      await expect(libraryTabs(page).locator('[tabindex="-1"]')).toHaveCount(5);
      await expect(active).toHaveAttribute('aria-controls', (await tabpanel.getAttribute('id'))!);
      await expect(tabpanel).toHaveAttribute('aria-labelledby', (await active.getAttribute('id'))!);
    };

    await tabNamed(page, 'All').focus();
    await expectActive('All');
    await page.keyboard.press('ArrowRight');
    await expectActive('Images');
    await expect(prints(page)).toHaveCount(TYPE_TAB_COUNTS.images);
    await expect(trackTitles(page)).toHaveCount(0);
    await page.keyboard.press('ArrowLeft');
    await expectActive('All');
    await page.keyboard.press('ArrowLeft');
    await expectActive('Speech');
    await expect(trackTitles(page)).toHaveText(['Welcome Voice']);
    await shoot(page, 'tabs-keyboard-speech');
    await page.keyboard.press('ArrowRight');
    await expectActive('All');
    await page.keyboard.press('End');
    await expectActive('Speech');
    await page.keyboard.press('Home');
    await expectActive('All');
  },
);

test(
  'a deep-linked Speech tab is in view at 375 without scrolling the page',
  { tag: ['@high'] },
  async ({ page, mediaGenerationStub }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await stubAccount(page, MIXED_IMAGE_PROMPTS);
    await mediaGenerationStub.stubLibrary(MIXED_ASSETS);

    await page.goto('/library?tab=speech');
    await expectListLoaded(page);
    await expect(page.getByTestId('library-tab-count-speech')).toBeVisible();

    await expect(tabNamed(page, 'Speech')).toHaveAttribute('aria-selected', 'true');
    await expect(tabNamed(page, 'Speech')).toBeInViewport({ ratio: 1 });
    // The page scrolls inside the panel, so window.scrollY would always read 0.
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeInViewport({
      ratio: 1,
    });
    await shoot(page, 'deep-link-speech-375');

    await page.goto('/library');
    await expectListLoaded(page);
    await expect(tabNamed(page, 'All')).toBeInViewport({ ratio: 1 });
  },
);

test(
  'search narrows and each sort reorders',
  { tag: ['@high'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page, []);
    await mediaGenerationStub.stubLibrary(MUSIC_ASSETS);
    await page.goto('/library?tab=music');
    await expectListLoaded(page);
    const newest = ['Cedar', 'Amber', 'Dune', 'Birch'];
    await expect(trackTitles(page)).toHaveText(newest);

    await search(page).fill('amb');
    await expect(trackTitles(page)).toHaveText(['Amber']);
    await expect(page).toHaveURL(/[?&]q=amb(&|$)/);
    await shoot(page, 'search-narrows');
    await panel(page).getByRole('button', { name: 'Clear search' }).click();
    await expect(trackTitles(page)).toHaveText(newest);

    const sorts = [
      { label: 'Oldest', titles: ['Birch', 'Dune', 'Amber', 'Cedar'] },
      { label: 'Title A-Z', titles: ['Amber', 'Birch', 'Cedar', 'Dune'] },
      { label: 'Longest', titles: ['Birch', 'Cedar', 'Amber', 'Dune'] },
      { label: 'Favorites first', titles: ['Dune', 'Cedar', 'Amber', 'Birch'] },
      { label: 'Newest', titles: newest },
    ];
    for (const { label, titles } of sorts) {
      await test.step(label, async () => {
        await sortTrigger(page).click();
        await sortOption(page, label).click();
        await expect(sortList(page)).toHaveCount(0);
        await expect(sortTrigger(page)).toBeFocused();
        await expect(trackTitles(page)).toHaveText(titles);
        if (label === 'Longest') await shoot(page, 'sort-longest');
      });
    }
    await expectSort(page, 'Newest');

    await test.step('keyboard only', async () => {
      await page.keyboard.press('Enter');
      await expect(sortOption(page, 'Newest')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await expect(sortOption(page, 'Title A-Z')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(trackTitles(page)).toHaveText(['Amber', 'Birch', 'Cedar', 'Dune']);
      await expect(sortTrigger(page)).toBeFocused();
      await expectSort(page, 'Title A-Z');
    });
  },
);

test(
  'empty Songs tab shows no count and header total equals the sum of tab counts at 1440 and 375',
  { tag: ['@high'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page, MIXED_IMAGE_PROMPTS);
    await mediaGenerationStub.stubLibrary(MIXED_ASSETS);
    await page.goto('/library');
    await expectListLoaded(page);
    const sum = Object.values(TYPE_TAB_COUNTS).reduce((total, count) => total + count, 0);
    expect(String(sum)).toBe(MIXED_TOTAL);

    const countOf = (id: string) => page.getByTestId(`library-tab-count-${id}`);
    for (const viewport of VIEWPORTS) {
      for (const theme of THEMES) {
        await test.step(`${viewport.width} ${theme}`, async () => {
          await page.setViewportSize(viewport);
          await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
            THEME_STORAGE_KEY,
            String(theme === 'dark'),
          ] as const);
          await page.goto('/library');
          await expectListLoaded(page);
          await expect(page.locator('html')).toHaveClass(
            theme === 'dark' ? /(^|\s)tw-dark(\s|$)/ : /^(?!.*tw-dark)/,
          );

          await expect(page.getByTestId('library-count')).toHaveText(
            `${MIXED_TOTAL} things you made`,
          );
          await expect(countOf('all')).toHaveText(MIXED_TOTAL);
          await expect(countOf('images')).toHaveText(String(TYPE_TAB_COUNTS.images));
          await expect(countOf('videos')).toHaveText(String(TYPE_TAB_COUNTS.videos));
          await expect(countOf('music')).toHaveText(String(TYPE_TAB_COUNTS.music));
          await expect(countOf('speech')).toHaveText(String(TYPE_TAB_COUNTS.speech));
          await expect(countOf('songs')).toHaveCount(0);
          await expect(tabNamed(page, 'Songs')).toHaveText('Songs');

          await tabNamed(page, 'Songs').click();
          await expect(page.getByTestId('library-view')).toHaveAttribute('data-state', 'empty');
          const empty = panel(page).getByTestId('library-empty');
          await expect(empty).toBeVisible();
          await expect(
            empty.getByRole('heading', { name: 'No songs on the shelf yet.' }),
          ).toBeVisible();
          await expect(empty.getByText('Make a song')).toBeVisible();
          await expect(countOf('songs')).toHaveCount(0);
          await expect(page.getByTestId('library-count')).toHaveText(
            `${MIXED_TOTAL} things you made`,
          );
          await shoot(page, `empty-songs-${viewport.width}-${theme}`);
        });
      }
    }
  },
);
