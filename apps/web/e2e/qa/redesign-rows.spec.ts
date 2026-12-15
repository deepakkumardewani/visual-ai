import { mergeTests, type Locator, type Page } from '@playwright/test';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { requireEnv } from '../support/env';
import {
  FAILING_AUDIO_TITLE,
  LONG_TITLE,
  seedFixtureLibrary,
  type SeededFixtureLibrary,
} from '../support/mediaAssetSeed';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const USER_PROFILE_URL = /\/users\/user_/;
const LIBRARY_PATH = '/dev/library';
const SHOT_DIR = 'test-results/qa/redesign-rows';
// The seeded failing-audio row's waveform fetches its 404 URL on every load, so the browser logs it.
const MISSING_AUDIO_LOG = /Failed to load resource: the server responded with a status of 404/;
// The player logs the rejected play() of the dead URL; that is the failure the row reports.
const DEAD_AUDIO_LOG = new RegExp(`${MISSING_AUDIO_LOG.source}|Audio playback failed`);
const SAMPLE_AUDIO_GLOB = '**/e2e-media/sample.mp3';
const MISSING_AUDIO_PATTERN = /\/e2e-media\/missing\//;
const PEAKS_TIMEOUT_MS = 15_000;

const MONSOON = { key: 'fixture-monsoon-over-pune', title: 'Monsoon over Pune' };
const SMALL_ROOMS = { key: 'fixture-small-rooms-ep-14', title: 'Small Rooms ep. 14' };
const LAST_TRAIN = { key: 'fixture-last-train-home', title: 'Last Train Home' };

test.use({ expectedConsoleErrors: [MISSING_AUDIO_LOG] });

let library: SeededFixtureLibrary;

// mediaGenerationStub is requested here so its routes exist before the test body runs.
test.beforeEach(async ({ mediaGenerationStub }, testInfo) => {
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  const token = `${testInfo.workerIndex}-${Date.now().toString(36)}-${testInfo.repeatEachIndex}`;
  library = await seedFixtureLibrary({ userId: E2E_USER_ID, token });
});

test.afterEach(async ({ mediaGenerationStub }) => {
  await library.cleanup();
  // Mock-only guard: nothing in these scenarios may reach a paid generate endpoint.
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});

const shot = (name: string) => `${SHOT_DIR}/${name}.png`;

async function gotoLibrary(page: Page) {
  await page.goto('about:blank');
  const profileOk = page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok());
  await page.goto(LIBRARY_PATH, { waitUntil: 'domcontentloaded' });
  await profileOk;
  await expect(page.getByTestId('library-view')).toHaveAttribute('data-state', 'list');
}

/**
 * Waits until the element is visible and every finite animation on it, inside it or on an ancestor
 * (the enter transition sits on the wrapping list item) has finished.
 */
async function settled(target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  await target.evaluate((element) => {
    const running = document.getAnimations().filter((animation) => {
      const node = (animation.effect as KeyframeEffect | null)?.target;
      const finite = animation.effect?.getComputedTiming().endTime !== Infinity;
      return finite && node instanceof Node && (node.contains(element) || element.contains(node));
    });
    return Promise.all(running.map((animation) => animation.finished));
  });
}

function rowOf(page: Page, fixtureKey: string): Locator {
  const { id } = library.byFixtureId[fixtureKey];
  return page.getByTestId('track-row').and(page.locator(`[data-asset-id="${id}"]`));
}

const coverSrcOf = (scope: Locator) => scope.locator('img').first().getAttribute('src');

test(
  'Clicking play on a row loads it in the player and exactly one row has aria-current matching the player title',
  { tag: ['@critical'] },
  async ({ page, snap }) => {
    await gotoLibrary(page);
    const current = page.getByTestId('track-row').and(page.locator('[aria-current="true"]'));
    await expect(current).toHaveCount(0);

    await rowOf(page, MONSOON.key).getByTestId('track-row-play').click();
    await expect(page.getByTestId('mini-player-title')).toHaveText(MONSOON.title);
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-asset-id', library.byFixtureId[MONSOON.key].id);
    await expect(current.getByTestId('track-row-title')).toHaveText(MONSOON.title);
    await snap('first-row-playing');
    await page.screenshot({ path: shot('row-playing-aria-current') });

    await rowOf(page, SMALL_ROOMS.key).getByTestId('track-row-play').click();
    await expect(page.getByTestId('mini-player-title')).toHaveText(SMALL_ROOMS.title);
    await expect(current).toHaveCount(1);
    await expect(current.getByTestId('track-row-title')).toHaveText(SMALL_ROOMS.title);
    await expect(rowOf(page, MONSOON.key)).not.toHaveAttribute('aria-current', 'true');
  },
);

test.describe('failing audio', () => {
  test.use({ expectedConsoleErrors: [DEAD_AUDIO_LOG] });

  test(
    'A failing audio URL shows "Couldn\'t load audio" with Retry',
    { tag: ['@critical'] },
    async ({ page }) => {
      let missingRequests = 0;
      page.on('request', (request) => {
        if (MISSING_AUDIO_PATTERN.test(request.url())) missingRequests += 1;
      });
      await gotoLibrary(page);
      const failing = page
        .getByTestId('track-row')
        .filter({ has: page.getByRole('button', { name: FAILING_AUDIO_TITLE, exact: true }) });

      await expect(failing.getByTestId('track-row-error')).toHaveCount(0);
      await failing.getByTestId('track-row-play').click();
      const error = failing.getByTestId('track-row-error');
      await expect(error).toContainText("Couldn't load audio");
      const retry = error.getByRole('button', { name: 'Retry' });
      await expect(retry).toBeVisible();
      // The player never sits on a broken track.
      await expect(page.getByTestId('mini-player')).toHaveCount(0);
      await expect(failing).not.toHaveAttribute('aria-current', 'true');
      await page.screenshot({ path: shot('row-audio-error-retry') });

      const attemptsBefore = missingRequests;
      await retry.click();
      await expect.poll(() => missingRequests).toBeGreaterThan(attemptsBefore);
      await expect(error).toContainText("Couldn't load audio");
    },
  );
});

test(
  'The waveform shows a placeholder, then real peaks for the fixture MP3',
  { tag: ['@high'] },
  async ({ page }) => {
    // Hold the fixture MP3 so the placeholder state is observable before the decode lands.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(SAMPLE_AUDIO_GLOB, async (route) => {
      await gate;
      await route.fallback();
    });
    await gotoLibrary(page);
    const strip = rowOf(page, MONSOON.key).getByTestId('waveform-strip');

    await expect(strip).toHaveAttribute('data-placeholder', 'true');
    const placeholderHeights = await barScales(strip);
    await page.screenshot({ path: shot('waveform-placeholder') });

    release();
    await expect(strip).not.toHaveAttribute('data-placeholder', 'true', {
      timeout: PEAKS_TIMEOUT_MS,
    });
    expect(await barScales(strip)).not.toEqual(placeholderHeights);
    await page.screenshot({ path: shot('waveform-real-peaks') });
  },
);

async function barScales(strip: Locator): Promise<string[]> {
  return strip
    .locator('> span > *')
    .evaluateAll((bars) => bars.map((bar) => (bar as HTMLElement).style.transform));
}

test(
  'A long title ellipsizes with the full text in the title attribute',
  { tag: ['@high'] },
  async ({ page }) => {
    await gotoLibrary(page);
    const title = rowOf(page, 'long-title').getByTestId('track-row-title');

    await expect(title).toHaveAttribute('title', LONG_TITLE);
    await expect(title).toHaveText(LONG_TITLE);
    await expect(title).toHaveCSS('text-overflow', 'ellipsis');
    await expect(title).toHaveCSS('white-space', 'nowrap');
    const isClipped = await title.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(isClipped).toBe(true);
    await title.scrollIntoViewIfNeeded();
    await page.screenshot({ path: shot('long-title-ellipsis') });
  },
);

test(
  'Row menu actions work and focus returns to the opening control',
  { tag: ['@high'] },
  async ({ page }) => {
    await gotoLibrary(page);
    const row = rowOf(page, LAST_TRAIN.key);
    const more = row.getByTestId('track-row-more');
    const menu = page.getByTestId('row-menu');

    await more.click();
    await expect(menu).toBeVisible();
    await expect(page.getByTestId('row-menu-play')).toBeFocused();
    await page.screenshot({ path: shot('row-menu-open') });

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();

    await more.click();
    await page.keyboard.press('Tab');
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();

    await more.click();
    await page.getByTestId('row-menu-play').click();
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();
    await expect(page.getByTestId('mini-player-title')).toHaveText(LAST_TRAIN.title);
    await expect(row).toHaveAttribute('aria-current', 'true');

    // Last Train Home starts favorited in the fixture data; the menu action flips it.
    const favorite = row.getByTestId('track-row-favorite');
    await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await more.click();
    await page.getByTestId('row-menu-favorite').click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'false');
    await expect(more).toBeFocused();
  },
);

test(
  'Each fixture track has an identical sleeve in the row, detail panel and player',
  { tag: ['@high'] },
  async ({ page }) => {
    await gotoLibrary(page);
    const sleeves: string[] = [];

    for (const fixture of [MONSOON, SMALL_ROOMS, LAST_TRAIN]) {
      const row = rowOf(page, fixture.key);
      const rowSleeve = await coverSrcOf(row.getByTestId('cover-art'));
      expect(rowSleeve, `${fixture.title} row sleeve`).toMatch(/^data:image\//);

      await row.getByTestId('track-row-play').click();
      await expect(page.getByTestId('mini-player-title')).toHaveText(fixture.title);
      expect(await page.getByTestId('mini-player-cover').getAttribute('src')).toBe(rowSleeve);

      await row.getByTestId('track-row-title').click();
      const detail = page.getByTestId('track-detail');
      await expect(detail).toHaveAttribute('data-asset-id', library.byFixtureId[fixture.key].id);
      await expect(detail.getByTestId('track-detail-cover')).toHaveAttribute('src', rowSleeve!);
      if (fixture === MONSOON) {
        // The panel fades in (M22); shoot the settled frame, not a half-transparent one.
        await settled(detail);
        await page.screenshot({ path: shot('sleeve-row-detail-player') });
      }
      sleeves.push(rowSleeve!);

      await row.getByTestId('track-row-title').click();
      await expect(detail).toHaveCount(0);
    }
    expect(new Set(sleeves).size).toBe(sleeves.length);
  },
);
