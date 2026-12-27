import { mergeTests, type Page } from '@playwright/test';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { MAX_BAND_PX, tallestBand } from '../support/emptyBand';
import { stubEmptyMediaAssets } from '../support/emptyMediaAssets';
import { allFlags, stubFlags } from '../support/flagsMock';

const test = mergeTests(qaTest, mediaTest);

const FRAME_PATH = '/dev/studio-frame';
const PRIMITIVES_PATH = '/dev/primitives';
const SHOT_DIR = 'test-results/qa/redesign-frame';

const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
// Independent literals from the redesign spec, not read back from the app's tokens.
const COMPOSER_COLUMN_PX = 520;
const FIRST_FIXTURE_TITLE = 'Monsoon over Pune';
const PICKER_STUDIOS = [
  { path: '/video', label: 'Choose a video model', models: 2 },
  { path: '/audio/music', label: 'Choose a music model', models: 3 },
  { path: '/audio/song', label: 'Choose a song model', models: 1 },
  { path: '/audio/speech', label: 'Choose a speech model', models: 5 },
];
const TAB_PRESSES = 14;
const POSITION_TOLERANCE_PX = 1;

interface Metrics {
  offsetPx: number;
  heightPx: number;
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

/**
 * Records every audio element the app plays. The store keeps its Audio detached from the DOM, so
 * this is the only way to assert on real playback (paused state, how many elements exist).
 */
async function trackAudioElements(page: Page) {
  await page.addInitScript(() => {
    const seen = new Set<HTMLMediaElement>();
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      seen.add(this);
      return originalPlay.call(this);
    };
    (window as unknown as { __e2eAudio: Set<HTMLMediaElement> }).__e2eAudio = seen;
  });
}

async function audioState(page: Page) {
  return page.evaluate(() => {
    const seen = (window as unknown as { __e2eAudio?: Set<HTMLMediaElement> }).__e2eAudio;
    const elements = [...(seen ?? [])];
    return { count: elements.length, playing: elements.filter((el) => !el.paused).length };
  });
}

/** The published --tw-player-offset beside the rendered height of the player region. */
async function playerMetrics(page: Page): Promise<Metrics> {
  return page.evaluate(() => {
    const raw = document.documentElement.style.getPropertyValue('--tw-player-offset');
    const region = document.querySelector('[data-testid="mini-player"]');
    return {
      offsetPx: Number.parseFloat(raw) || 0,
      heightPx: region ? Math.round(region.getBoundingClientRect().height) : 0,
    };
  });
}

/**
 * Remembers every layout state the studio frame passes through and whether the hero intro
 * animation class ever appeared, because both are gone again by the time a test could look.
 */
async function recordFrameHistory(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as { __frameStates: string[]; __heroIntro: boolean };
    win.__frameStates = [];
    win.__heroIntro = false;
    const record = () => {
      const state = document
        .querySelector('[data-testid="studio-frame"]')
        ?.getAttribute('data-state');
      const states = win.__frameStates;
      if (state && states[states.length - 1] !== state) states.push(state);
      if (document.querySelector('.hero-intro')) win.__heroIntro = true;
    };
    new MutationObserver(record).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state', 'class'],
    });
  });
}

async function frameHistory(page: Page) {
  return page.evaluate(() => {
    const win = window as unknown as { __frameStates: string[]; __heroIntro: boolean };
    return { states: [...win.__frameStates], intro: win.__heroIntro };
  });
}

async function clearFrameHistory(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as { __frameStates: string[]; __heroIntro: boolean };
    win.__frameStates.length = 0;
    win.__heroIntro = false;
  });
}

/** In-app navigation (no reload) off the harness: the header Dashboard button lands on /create. */
async function leaveHarness(page: Page) {
  await page.getByRole('button', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/\/create$/);
}

test.beforeEach(async ({ page }) => {
  // The studio page the Dashboard button lands on lists the shared account's media; keep it empty.
  await stubEmptyMediaAssets(page);
});

test.afterEach(async ({ mediaGenerationStub }) => {
  // Mock-only: none of these scenarios may reach a paid generate endpoint.
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});

test.describe('shared studio frame, player and popovers', () => {
  test.use({ viewport: VIEWPORT_DESKTOP });

  test(
    'The player persists across route changes with one audio element and the page offset follows the player height',
    { tag: '@critical' },
    async ({ page }) => {
      await trackAudioElements(page);
      await page.goto(PRIMITIVES_PATH);
      await page.getByTestId('demo-play-fixtures').click();

      const player = page.getByTestId('mini-player');
      await expect(page.getByTestId('mini-player-title')).toHaveText(FIRST_FIXTURE_TITLE);
      await expect.poll(() => audioState(page)).toEqual({ count: 1, playing: 1 });
      await expect.poll(async () => (await playerMetrics(page)).heightPx).toBeGreaterThan(0);
      const wide = await playerMetrics(page);
      expect(wide.offsetPx).toBe(wide.heightPx);
      await shot(page, 'player-on-primitives');

      await leaveHarness(page);
      await expect(player).toBeVisible();
      await expect(page.getByTestId('mini-player-title')).toHaveText(FIRST_FIXTURE_TITLE);
      await expect.poll(() => audioState(page)).toEqual({ count: 1, playing: 1 });
      expect(await playerMetrics(page)).toEqual(wide);

      await page.setViewportSize(VIEWPORT_PHONE);
      // The offset is republished by a resize observer, so wait for it to catch up with the height.
      await expect
        .poll(async () => {
          const now = await playerMetrics(page);
          return now.offsetPx === now.heightPx && now.heightPx !== wide.heightPx;
        })
        .toBe(true);
      const compact = await playerMetrics(page);
      expect(compact.heightPx).toBeGreaterThan(wide.heightPx);
      await shot(page, 'player-compact-after-route-change');
    },
  );

  test(
    'The pill popover opens, Esc closes it and focus returns to the pill',
    { tag: '@critical' },
    async ({ page }) => {
      await page.goto(PRIMITIVES_PATH);
      const pill = page.getByRole('button', { name: /Duration/ });
      const costLine = page.getByTestId('demo-cost-line');

      await expect(costLine).toBeHidden();
      await pill.click();
      await expect(pill).toHaveAttribute('aria-expanded', 'true');
      await expect(costLine).toBeVisible();
      await shot(page, 'pill-popover-open');

      await page.keyboard.press('Escape');
      await expect(costLine).toBeHidden();
      await expect(pill).toHaveAttribute('aria-expanded', 'false');
      await expect(pill).toBeFocused();
    },
  );

  test(
    'The model picker traps focus and Use model keeps carried fields',
    { tag: '@high' },
    async ({ page }) => {
      await page.goto(PRIMITIVES_PATH);
      const modelPill = page.getByRole('button', { name: /Model/ });
      const durationPill = page.getByRole('button', { name: /Duration/ });
      const prompt = page.getByText('Slow lo-fi hip hop for a rainy evening');
      await expect(prompt).toBeVisible();
      await expect(durationPill).toContainText('2:00');

      await modelPill.click();
      const dialog = page.getByRole('dialog', { name: 'Choose a music model' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId('media-model-draft')).toContainText('carries over');
      await shot(page, 'model-picker-open');

      for (let press = 0; press < TAB_PRESSES; press += 1) {
        await page.keyboard.press('Tab');
        const inside = await dialog.evaluate((el) => el.contains(document.activeElement));
        expect(inside, `focus escaped the dialog after Tab press ${press + 1}`).toBe(true);
      }

      await dialog.getByRole('option', { name: /Lyria 2/ }).click();
      await dialog.getByTestId('media-model-use').click();
      await expect(dialog).toBeHidden();

      await expect(modelPill).toContainText('Lyria 2');
      // The prompt is carried untouched; Lyria 2 offers no adjustable length, so it resets to Auto.
      await expect(prompt).toBeVisible();
      await expect(durationPill).toContainText(/auto/i);
      await expect(durationPill).not.toContainText('2:00');
    },
  );

  for (const studio of PICKER_STUDIOS) {
    test(
      `${studio.label}: no empty band over 24 px in either pane, for any model`,
      { tag: '@high' },
      async ({ page, mediaGenerationStub }) => {
        await stubFlags(page, allFlags(true));
        await mediaGenerationStub.stubLibrary([]);
        await page.goto(studio.path);
        const draft = page
          .locator('textarea, [contenteditable="true"]')
          .filter({ visible: true })
          .first();

        for (const text of ['', 'A paper boat on a rainy street at dusk.']) {
          await draft.fill(text);
          await page
            .getByRole('button', { name: /^Model/ })
            .filter({ visible: true })
            .first()
            .click();
          const dialog = page.getByRole('dialog', { name: studio.label });
          const options = dialog.getByRole('option');
          await expect(options).toHaveCount(studio.models);
          for (const option of await options.all()) {
            await option.click();
            const name = `${await option.getAttribute('data-model-key')}, draft "${text}"`;
            const panes = {
              list: dialog.getByTestId('media-model-list').locator('..'),
              details: dialog.getByTestId('media-model-details').locator('..'),
            };
            for (const [pane, locator] of Object.entries(panes)) {
              await expect
                .poll(() => tallestBand(locator), { message: `${pane} pane, ${name}` })
                .toBeLessThanOrEqual(MAX_BAND_PX);
            }
          }
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
        }
        expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
      },
    );
  }

  test(
    'The hero never shows while loading and a revisit plays no intro',
    { tag: '@high' },
    async ({ page }) => {
      await recordFrameHistory(page);
      await page.goto(`${FRAME_PATH}?state=loading&resolve=hero`);
      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'loading');
      await expect(page.getByTestId('studio-quiet-loading')).toBeVisible();
      await expect(page.getByTestId('studio-hero')).toHaveCount(0);

      await expect(page.getByTestId('studio-hero')).toBeVisible();
      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'hero');
      expect(await frameHistory(page)).toEqual({ states: ['loading', 'hero'], intro: true });
      await shot(page, 'hero-first-visit');

      // Leave and come back inside the same session: the intro was already shown.
      await leaveHarness(page);
      await clearFrameHistory(page);
      await page.goBack();

      await expect(page.getByTestId('studio-hero')).toBeVisible();
      expect(await frameHistory(page)).toEqual({ states: ['loading', 'hero'], intro: false });
    },
  );

  test(
    'The player title equals the aria-current row title in the harness list',
    { tag: '@critical' },
    async ({ page }) => {
      await page.goto(FRAME_PATH);
      await expect(page.getByTestId('mini-player-title')).toHaveText(FIRST_FIXTURE_TITLE);

      const current = page.getByTestId('studio-result').locator('[aria-current="true"]');
      await expect(current).toHaveCount(1);
      await expect(current).toContainText(FIRST_FIXTURE_TITLE);
    },
  );

  test('The frame composer column measures 520 px at 1440', { tag: '@high' }, async ({ page }) => {
    await page.goto(FRAME_PATH);
    const column = page.getByTestId('studio-compose');
    await expect(column).toBeVisible();
    await expect(page.getByTestId('studio-result')).toBeVisible();

    const box = await column.boundingBox();
    expect(box?.width).toBe(COMPOSER_COLUMN_PX);
    await shot(page, 'frame-1440');
  });
});

test.describe('shared studio frame at 375', () => {
  test.use({ viewport: VIEWPORT_PHONE });

  test(
    'At 375 the sticky Generate bar sits above the compact player',
    { tag: '@high' },
    async ({ page }) => {
      await page.goto(FRAME_PATH);
      const bar = page.getByTestId('mobile-generate-bar');
      const player = page.getByTestId('mini-player');
      await expect(bar).toBeVisible();
      await expect(player).toBeVisible();
      await expect.poll(async () => (await playerMetrics(page)).offsetPx).toBeGreaterThan(0);

      // Wait for both elements to finish entering: no running animations and
      // identical boxes across consecutive reads, then measure.
      const settle = async () => {
        await Promise.all(
          [bar, player].map((el) =>
            el.evaluate((node) =>
              Promise.all(node.getAnimations({ subtree: true }).map((a) => a.finished)),
            ),
          ),
        );
      };
      let previous = '';
      await expect
        .poll(
          async () => {
            await settle();
            const snapshot = JSON.stringify([
              await bar.boundingBox(),
              await player.boundingBox(),
              (await playerMetrics(page)).offsetPx,
            ]);
            const stable = snapshot === previous;
            previous = snapshot;
            return stable;
          },
          { message: 'bar and player layout settles' },
        )
        .toBe(true);

      const metrics = await playerMetrics(page);
      const barBox = await bar.boundingBox();
      const playerBox = await player.boundingBox();
      expect(barBox).not.toBeNull();
      expect(playerBox).not.toBeNull();
      const barBottom = (barBox?.y ?? 0) + (barBox?.height ?? 0);
      expect(metrics.offsetPx).toBe(Math.round(playerBox?.height ?? 0));
      expect(Math.abs(barBottom - (playerBox?.y ?? 0))).toBeLessThanOrEqual(POSITION_TOLERANCE_PX);
      await shot(page, 'sticky-bar-above-compact-player');
    },
  );
});
