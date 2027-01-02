/**
 * Build-time corrections R84-R98 (T7.4), at 1440 and 375 in light and dark.
 * Scenarios: e2e/scenarios/redesign-corrections.feature.md
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as generationTest } from '../fixtures/generation';
import { test as mediaTest, type MediaGenerationStub } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { MAX_BAND_PX, tallestBand } from '../support/emptyBand';
import { E2E_WEB_ORIGIN } from '../support/env';
import {
  compose,
  generateButton,
  openScreen,
  screenOf,
  STUB_ASSET_TITLE,
  type ScreenId,
} from '../support/redesignSweep';
import { lyricsPart, writeLyrics } from '../support/songStudio';
import { setTheme, THEMES, waitForAnimations } from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);
// Only sketch needs the image stub: its /progress route would otherwise override the media one.
const sketchTest = mergeTests(test, generationTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-corrections';
const FRAME_PATH = '/dev/studio-frame';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 812 };
const VIEWPORTS = [DESKTOP, PHONE];

// Independent literals from the spec (R84-R98), not read back from the app.
const COMPOSER_COLUMN_PX = 520;
/** e2e/fixtures/assets/watermark-source.webm is 1280x720. */
const CLIP_HEIGHT_PX = 720;
const MIN_TAP_PX = 44;
const EDGE_PX = 1;
const NO_CREDITS_USED = 'No credits were used.';
const OLD_COPY = 'No credits were charged';
const SONG_PARTS = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'];
const LONG_LYRICS = SONG_PARTS.map(
  (part) => `[${part}]\n${'walking home under paper lanterns\n'.repeat(6)}`,
).join('\n');
// The playground's recent-prompt rows: sentences of content, not pill or action labels.
const DEMO_RECENT_PROMPTS = [
  'Synthwave, analog arpeggios, gated reverb drums, 110 BPM',
  'Acoustic bossa nova, nylon guitar, brushed snare, light shaker',
];
const LONG_TEXT = `A slow walk home under paper lanterns ${RUN}. `.repeat(20).trim();
const SHORT_TEXT = `Paper lanterns ${RUN}`;

type ComposerId = 'music' | 'song' | 'speech' | 'video';
const PICKERS: { id: ComposerId; label: string; models: number }[] = [
  { id: 'music', label: 'Choose a music model', models: 3 },
  { id: 'song', label: 'Choose a song model', models: 1 },
  { id: 'speech', label: 'Choose a speech model', models: 5 },
  { id: 'video', label: 'Choose a video model', models: 2 },
];
const COMPOSERS = PICKERS.map(({ id }) => id);

/* ------------------------------------------------------------------ helpers */

async function shot(page: Page, name: string) {
  await page.screenshot({
    path: `${SHOT_DIR}/${name}.png`,
    animations: 'disabled',
  });
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, `no box for ${String(locator)}`).not.toBeNull();
  return box!;
}

/** Runs the check in light then dark at the current size, and keeps a screenshot of each. */
async function inBothThemes(page: Page, name: string, check: () => Promise<unknown>) {
  expect(THEMES).toHaveLength(2);
  const width = page.viewportSize()!.width;
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await waitForAnimations(page);
    await check();
    await shot(page, `${name}-${width}-${theme}`);
  }
}

async function atBothWidths(page: Page, check: (width: number) => Promise<unknown>) {
  expect(VIEWPORTS).toHaveLength(2);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await check(viewport.width);
  }
}

const player = (page: Page) => page.getByTestId('mini-player');
const playerTitle = (page: Page) => page.getByTestId('mini-player-title');
const playerCover = (page: Page) => page.getByTestId('mini-player-cover');
const trackRows = (page: Page) => page.getByTestId('track-row');
const rowNamed = (page: Page, title: string) => trackRows(page).filter({ hasText: title });
const currentRow = (page: Page) => trackRows(page).and(page.locator('[aria-current="true"]'));
const studioTab = (page: Page, name: 'Create' | 'Library') =>
  page.getByRole('tablist', { name: 'Studio view' }).getByRole('tab', { name });
const mobileBar = (page: Page) => page.getByTestId('mobile-generate-bar');
const fontsReady = (page: Page) => page.evaluate(() => document.fonts.ready.then(() => undefined));

/** At 375 the studio shows one of its two panes; on desktop both show and there are no tabs. */
async function showPane(page: Page, name: 'Create' | 'Library') {
  if (page.viewportSize()!.width < 1024) await studioTab(page, name).click();
}

/** The store's Audio element is detached from the DOM, so playback is observed through play(). */
async function installAudioProbe(page: Page) {
  await page.addInitScript(() => {
    const seen = new Set<HTMLMediaElement>();
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      seen.add(this);
      return original.call(this);
    };
    (window as unknown as { __audio: Set<HTMLMediaElement> }).__audio = seen;
  });
}

const playingAudio = (page: Page) =>
  page.evaluate(
    () =>
      [...((window as unknown as { __audio?: Set<HTMLMediaElement> }).__audio ?? [])].filter(
        (el) => el.tagName === 'AUDIO' && !el.paused,
      ).length,
  );

/** In-app navigation through the header, so the player and its track survive. */
async function openTab(page: Page, testId: 'nav-tab-assets' | 'nav-tab-video', path: string) {
  await page.getByTestId(testId).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}

/** Desktop header menus (Audio, Tools). */
async function openMenuItem(page: Page, item: 'audio-music' | 'tools-sketch', path: string) {
  await page.getByTestId(`nav-menu-${item.split('-')[0]}`).click();
  await page.getByTestId(`nav-menu-item-${item}`).click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}

/** Songs on desktop close from the lyrics column, everything else from the title row. */
const detailClose = (detail: Locator) =>
  detail.getByRole('button', { name: 'Close details' }).filter({ visible: true });

/** Seconds between the player's elapsed time and the playing element's clock. */
const elapsedDrift = (page: Page) =>
  page.evaluate(() => {
    const audio = [...(window as unknown as { __audio: Set<HTMLMediaElement> }).__audio].find(
      (el) => !el.paused,
    )!;
    const text = document.querySelector('[data-testid="mini-player"] time')!.textContent!;
    const shown = text
      .trim()
      .split(':')
      .reduce((sum, part) => sum * 60 + Number(part), 0);
    return Math.abs(shown - Math.floor(audio.currentTime));
  });

function track(screen: ScreenId, feature: FeatureType, title: string): MediaAssetDto {
  return {
    id: `e2e-corr-${screen}-${title.replace(/\W+/g, '-').toLowerCase()}`,
    type: 'audio',
    feature,
    modelKey: 'E2E_STUB',
    title,
    url: `${E2E_WEB_ORIGIN}/e2e-media/sample.mp3`,
    durationSec: 120,
    prompt: `${title} prompt`,
    creditsCharged: 1,
    saved: true,
    createdAt: '2026-01-02T09:00:00.000Z',
  };
}

/** Number of text lines in each visible button under the given containers. */
const wrappedButtons = (scope: Locator) =>
  scope.evaluateAll((roots) =>
    roots.flatMap((root) =>
      Array.from(root.querySelectorAll('button'))
        .filter((button) => button.getClientRects().length > 0)
        .flatMap((button) => {
          const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
          const wrapped: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            const tops = Array.from(range.getClientRects())
              .filter((rect) => rect.width > 1)
              .map((rect) => Math.round(rect.top));
            if (new Set(tops).size > 1) wrapped.push(node.textContent?.trim() ?? '');
          }
          return wrapped;
        }),
    ),
  );

async function openPicker(page: Page, label: string) {
  await page
    .getByRole('button', { name: /^Model/ })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: label });
  await expect(dialog).toBeVisible();
  return dialog;
}

/* -------------------------------------------------------------------- tests */

test.use({ viewport: DESKTOP });

// Requesting the stub installs every paid-POST intercept before any test body runs.
test.beforeEach(async ({ mediaGenerationStub }) => {
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});

/* R84 */

async function expectPlayerIsCurrentRow(page: Page, title: string, typeLabel: string) {
  await showPane(page, 'Library');
  await expect(currentRow(page)).toHaveCount(1);
  await expect(currentRow(page).getByTestId('track-row-title')).toHaveText(title);
  await expect(playerTitle(page)).toHaveText(title);
  await expect(page.getByTestId('mini-player-label')).toHaveText(`${typeLabel} · E2E_STUB`);
  const rowCover = await currentRow(page)
    .getByTestId('cover-art')
    .locator('img')
    .getAttribute('src');
  await expect(playerCover(page)).toHaveAttribute('src', rowCover!);
  await expect(page.getByTestId('mini-player').getByTestId('time-code').first()).toBeVisible();
  await expect.poll(() => playingAudio(page)).toBe(1);
  await expect.poll(() => elapsedDrift(page)).toBeLessThanOrEqual(1);
}

/** How far the current row's waveform is from the playing element, as a share of the track. */
const waveformDrift = (page: Page) =>
  currentRow(page)
    .getByTestId('waveform-strip')
    .evaluate((strip) => {
      const audio = Array.from(
        (window as unknown as { __audio: Set<HTMLMediaElement> }).__audio,
      ).find((el) => !el.paused)!;
      const bars = Array.from(strip.children, (slot) => getComputedStyle(slot.children[0]!));
      const played = bars.filter((bar) => bar.opacity === '1').length;
      return Math.abs(played / bars.length - audio.currentTime / audio.duration) * bars.length;
    });

async function playFirst(page: Page, title: string) {
  await showPane(page, 'Library');
  await rowNamed(page, title).getByTestId('track-row-play').click();
  await expect(playerTitle(page)).toHaveText(title);
}

test(
  'R84 frame default, error and generating: player title equals the aria-current row title',
  { tag: '@critical' },
  async ({ page }) => {
    for (const state of ['default', 'error', 'generating']) {
      await atBothWidths(page, async () => {
        await page.goto(`${FRAME_PATH}?state=${state}`);
        await showPane(page, 'Library');
        const current = page.getByTestId('studio-result').locator('li[aria-current="true"]');
        await inBothThemes(page, `r84-frame-${state}`, async () => {
          await expect(current).toHaveCount(1);
          const title = (await current.locator('p').first().innerText()).trim();
          expect(title).toBe('Monsoon over Pune');
          await expect(playerTitle(page)).toHaveText(title);
          await expect(page.getByTestId('mini-player-label')).toContainText('Music ·');
          const cover = await current.getByTestId('cover-art').locator('img').getAttribute('src');
          await expect(playerCover(page)).toHaveAttribute('src', cover!);
        });
      });
    }
  },
);

test(
  'R84 Music default, generating and error: player matches the aria-current row',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    test.slow();
    await installAudioProbe(page);
    const title = `Night bus ${RUN}`;
    await openScreen(page, screenOf('music'), {
      stub: mediaGenerationStub,
      assets: [track('music', FeatureType.MUSIC, title)],
    });
    await playFirst(page, title);
    const matrix = (state: string) =>
      atBothWidths(page, () =>
        inBothThemes(page, `r84-music-${state}`, () =>
          expectPlayerIsCurrentRow(page, title, 'Music'),
        ),
      );
    await matrix('default');

    await page.setViewportSize(DESKTOP);
    const release = mediaGenerationStub.holdProgress();
    await compose(page, screenOf('music'), { prompt: SHORT_TEXT, lyrics: '' });
    await generateButton(page).click();
    await expect(page.getByTestId('pending-row')).toBeVisible();
    await matrix('generating');
    release();
    await expect(rowNamed(page, STUB_ASSET_TITLE)).toHaveCount(1);

    mediaGenerationStub.setVariant('failure');
    await page.setViewportSize(DESKTOP);
    await generateButton(page).click();
    await expect(page.getByTestId('studio-error-state')).toBeVisible();
    await matrix('error');
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(2);
  },
);

async function playsAndMatches(
  page: Page,
  stub: MediaGenerationStub,
  options: { screen: ScreenId; feature: FeatureType; typeLabel: string },
) {
  await installAudioProbe(page);
  const title = `${options.typeLabel} take ${RUN}`;
  await openScreen(page, screenOf(options.screen), {
    stub,
    assets: [track(options.screen, options.feature, title)],
  });
  await playFirst(page, title);
  await atBothWidths(page, () =>
    inBothThemes(page, `r84-${options.screen}`, () =>
      expectPlayerIsCurrentRow(page, title, options.typeLabel),
    ),
  );
  return title;
}

test(
  'R84 Song default and track detail: player matches the aria-current row',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    const title = await playsAndMatches(page, mediaGenerationStub, {
      screen: 'song',
      feature: FeatureType.SONG,
      typeLabel: 'Song',
    });
    await atBothWidths(page, async () => {
      await showPane(page, 'Library');
      await rowNamed(page, title).getByTestId('track-row-title').click();
      const detail = page.getByTestId('track-detail');
      await expect(detail).toBeVisible();
      await inBothThemes(page, 'r84-song-detail', async () => {
        await expect(playerTitle(page)).toHaveText(title);
        await expect(currentRow(page).getByTestId('track-row-title')).toHaveText(title);
        const cover = await detail.getByTestId('track-detail-cover').getAttribute('src');
        await expect(playerCover(page)).toHaveAttribute('src', cover!);
        await expect.poll(() => playingAudio(page)).toBe(1);
      });
      await detailClose(detail).click();
      await expect(detail).toHaveCount(0);
    });
  },
);

test(
  'R84 Speech: player matches the aria-current row',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await playsAndMatches(page, mediaGenerationStub, {
      screen: 'speech',
      feature: FeatureType.SPEECH,
      typeLabel: 'Speech',
    });
  },
);

test(
  'R84 Library: player matches the aria-current row',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await installAudioProbe(page);
    const first = `Harbour ${RUN}`;
    const second = `Orchard ${RUN}`;
    await openScreen(page, screenOf('library'), {
      stub: mediaGenerationStub,
      assets: [
        track('library', FeatureType.MUSIC, first),
        track('library', FeatureType.MUSIC, second),
      ],
    });
    await rowNamed(page, second).getByTestId('track-row-play').click();
    await expect(playerTitle(page)).toHaveText(second);
    // Only the playing row's waveform is live; a click half way along it seeks the player.
    const strip = currentRow(page).getByTestId('waveform-strip');
    await expect(
      trackRows(page).locator('[data-testid="waveform-strip"][data-loaded]'),
    ).toHaveCount(1);
    await expect(strip).toHaveAttribute('data-loaded', 'true');
    await strip.click();
    await inBothThemes(page, 'r84-library-progress', async () => {
      // One bar of rounding, and one for the time that passes between paint and read.
      await expect.poll(() => waveformDrift(page)).toBeLessThanOrEqual(2);
      await expect.poll(() => elapsedDrift(page)).toBeLessThanOrEqual(1);
      expect(
        await page.getByTestId('mini-player').getByTestId('time-code').first().innerText(),
      ).not.toBe('0:00');
    });
    await atBothWidths(page, () =>
      inBothThemes(page, 'r84-library', async () => {
        await expect(currentRow(page)).toHaveCount(1);
        await expect(currentRow(page).getByTestId('track-row-title')).toHaveText(second);
        await expect(playerTitle(page)).toHaveText(second);
        await expect(page.getByTestId('mini-player-label')).toHaveText('Music · E2E_STUB');
        const cover = await currentRow(page)
          .getByTestId('cover-art')
          .locator('img')
          .getAttribute('src');
        await expect(playerCover(page)).toHaveAttribute('src', cover!);
        await expect.poll(() => playingAudio(page)).toBe(1);
      }),
    );
  },
);

/* R85 */

/** The named controls, and every other visible button beside them, share one text line. */
async function expectActionRow(row: Locator, required: Locator[]) {
  for (const control of required) await expect(control).toBeVisible();
  const buttons = row.getByRole('button').filter({ visible: true });
  expect(await buttons.count()).toBeGreaterThanOrEqual(required.length);
  const boxes = [];
  for (const button of await buttons.all()) {
    await expect(button).toHaveCSS('white-space', 'nowrap');
    await expect.soft(button).not.toHaveCSS('min-width', /^(auto|0px)$/);
    boxes.push(await boxOf(button));
  }
  const lowestTop = Math.max(...boxes.map((box) => box.y));
  const highestBottom = Math.min(...boxes.map((box) => box.y + box.height));
  expect(lowestTop, 'the action row is on more than one line').toBeLessThan(highestBottom);
}

/** The video composer's model pill sits in its settings row, as in the mockup. */
function composerRow(page: Page, id: ComposerId) {
  const row = page.getByTestId(`${id}-action-row`);
  const generate = row.getByTestId('studio-generate');
  const model = row.getByRole('button', { name: /^Model/ });
  return { row, required: id === 'video' ? [generate] : [model, generate] };
}

async function geometry(page: Page, composer: Locator) {
  await fontsReady(page);
  await waitForAnimations(page);
  const generate = generateButton(page);
  const box = await boxOf(composer);
  const button = await boxOf(generate);
  return {
    composerWidth: box.width,
    composerHeight: box.height,
    button: {
      x: button.x,
      y: button.y,
      width: button.width,
      height: button.height,
    },
    label: (await generate.innerText()).replace(/\s+/g, ' ').trim(),
  };
}

interface ZeroDelta {
  name: string;
  composer: Locator;
  ignoredLabels?: string[];
  /** Extra rules for the row, run idle and generating. */
  checkRow: () => Promise<unknown>;
  /** Brings the composer back into view once the run has started. */
  followRun: () => Promise<unknown>;
  release: () => void;
}

async function expectZeroDelta(page: Page, options: ZeroDelta) {
  const { name, composer, ignoredLabels = [], checkRow, followRun, release } = options;
  const scopes = composer.or(mobileBar(page));
  const wrapped = async () =>
    (await wrappedButtons(scopes)).filter((text) => !ignoredLabels.includes(text));
  await generateButton(page).focus();
  const idle = await geometry(page, composer);
  expect(idle.label).toContain('Generate');
  expect(await wrapped()).toEqual([]);
  await checkRow();
  await shot(page, `r85-${name}-idle-${page.viewportSize()!.width}`);

  await generateButton(page).press('Enter');
  await followRun();
  await expect(generateButton(page)).toHaveAttribute('aria-busy', 'true');
  await generateButton(page).focus();
  await inBothThemes(page, `r85-${name}-generating`, async () => {
    expect(await geometry(page, composer)).toEqual(idle);
    expect(await wrapped()).toEqual([]);
    await checkRow();
  });
  release();
}

/** At 375 the studio moves to the Library pane when the run starts. */
async function returnToCreate(page: Page) {
  await expect(studioTab(page, 'Library')).toHaveAttribute('aria-selected', 'true');
  await showPane(page, 'Create');
}

const nothingMore = async () => {};

for (const id of COMPOSERS) {
  test(
    `R85 ${id} composer: no label wraps and 0 px delta idle to generating at 1440 and 375`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      test.slow();
      const screen = screenOf(id);
      const composer = page.getByTestId(`${id}-composer`);
      const fill = () => compose(page, screen, { prompt: SHORT_TEXT, lyrics: '[Verse]\nla la' });
      const run = async (size: typeof DESKTOP, steps: Partial<ZeroDelta>, prepare = fill) => {
        await page.setViewportSize(size);
        // A fresh load per width: nothing left over from the run at the other width.
        await openScreen(page, screen, { stub: mediaGenerationStub });
        await prepare();
        const release = mediaGenerationStub.holdProgress();
        await expectZeroDelta(page, {
          name: id,
          composer,
          checkRow: nothingMore,
          followRun: nothingMore,
          release,
          ...steps,
        });
        await expect(generateButton(page)).not.toHaveAttribute('aria-busy', 'true');
      };
      const { row, required } = composerRow(page, id);
      const settings = page.getByTestId('video-settings');
      const pillRows: Partial<Record<ComposerId, () => Promise<unknown>>> = {
        video: () => expectActionRow(settings, [settings.getByRole('button', { name: /^Model/ })]),
      };
      await run(DESKTOP, {
        checkRow: async () => {
          await expectActionRow(row, required);
          await pillRows[id]?.();
        },
      });
      // The song draft survives the reload, so its blank lyrics page is already gone.
      const restored = () => expect(lyricsPart(page, 'Verse 1')).toBeVisible();
      await run(PHONE, { followRun: () => returnToCreate(page) }, id === 'song' ? restored : fill);
    },
  );
}

test(
  'R85 studio frame: no label wraps and 0 px delta idle to generating at 1440 and 375',
  { tag: '@critical' },
  async ({ page }) => {
    const composer = page.getByTestId('studio-compose');
    const run = async (size: typeof DESKTOP, steps: Partial<ZeroDelta>) => {
      await page.setViewportSize(size);
      await page.goto(`${FRAME_PATH}?state=default`);
      await expect(generateButton(page)).toBeVisible();
      await expectZeroDelta(page, {
        name: 'frame',
        composer,
        ignoredLabels: DEMO_RECENT_PROMPTS,
        checkRow: nothingMore,
        followRun: nothingMore,
        release: () => {},
        ...steps,
      });
    };
    const model = composer.getByRole('button', { name: /^Model/ });
    const row = model.locator('..');
    await run(DESKTOP, {
      checkRow: () => expectActionRow(row, [model, row.getByTestId('studio-generate')]),
    });
    await run(PHONE, { followRun: () => returnToCreate(page) });
  },
);

/* R86 */

for (const picker of PICKERS) {
  test(
    `R86 ${picker.id} model picker: no empty band over 24 px and ProviderIcon marks`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      test.slow();
      await openScreen(page, screenOf(picker.id), {
        stub: mediaGenerationStub,
      });
      const checkDetails = async (dialog: Locator, option: Locator) => {
        await option.click();
        for (const pane of ['media-model-list', 'media-model-details']) {
          await expect
            .poll(() => tallestBand(dialog.getByTestId(pane).locator('..')), { message: pane })
            .toBeLessThanOrEqual(MAX_BAND_PX);
        }
        await expect(dialog.getByTestId('media-model-cost')).toContainText(/\d+ credits?/);
      };
      const checkPicker = async (perOption: typeof checkDetails) => {
        await showPane(page, 'Create');
        const dialog = await openPicker(page, picker.label);
        const options = dialog.getByRole('option');
        await expect(options).toHaveCount(picker.models);
        await inBothThemes(page, `r86-${picker.id}`, async () => {
          for (const option of await options.all()) {
            const mark = option.getByRole('img', { name: / provider icon$/ });
            await expect(mark).toHaveCount(1);
            // A logo or a drawn glyph; a letter monogram would leave text in the mark.
            await expect(mark.locator('img, svg')).toHaveCount(1);
            await expect(mark).toHaveText('');
            await perOption(dialog, option);
          }
        });
        return dialog;
      };
      const close = async (dialog: Locator) => {
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      };
      const desktopDialog = await checkPicker(checkDetails);
      const extras: Partial<Record<ComposerId, () => Promise<unknown>>> = {
        music: async () => {
          await desktopDialog.getByRole('option').filter({ hasText: 'Stable Audio 2.5' }).click();
          const lengths = desktopDialog.getByTestId('media-model-details').getByRole('radio');
          await expect(lengths).toHaveText(['Auto', '0:30', '1:00', '2:00', '3:10']);
        },
      };
      await extras[picker.id]?.();
      await close(desktopDialog);
      await page.setViewportSize(PHONE);
      await close(await checkPicker(async () => {}));
    },
  );
}

/* R87 */

async function expectStickyBar(page: Page, where: string) {
  const bar = mobileBar(page);
  const generate = bar.getByTestId('studio-generate');
  const model = bar.getByRole('button', { name: /^Model/ });
  await expect(bar).toBeVisible();
  await expect(generate).toBeInViewport({ ratio: 1 });
  // The cost badge shows its number inside the action.
  await expect(generate).toContainText(/\d/);
  await expect(model).toBeInViewport({ ratio: 1 });
  await expect
    .poll(
      async () => {
        const box = await boxOf(bar);
        return Math.abs(box.y + box.height - (await boxOf(player(page))).y);
      },
      { message: `gap between bar and player, ${where}` },
    )
    .toBeLessThanOrEqual(EDGE_PX);
  expect((await boxOf(generate)).height).toBeGreaterThanOrEqual(MIN_TAP_PX);
  expect((await boxOf(model)).height).toBeGreaterThanOrEqual(MIN_TAP_PX);
}

/**
 * Scroll 0, then the end of the studio content, in both themes. Only the dev playground has
 * a site footer after that content.
 */
async function expectStickyAtTopAndEnd(page: Page, name: string) {
  await inBothThemes(page, `r87-${name}`, async () => {
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
      'the page does not scroll, so "end of content" proves nothing',
    ).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expectStickyBar(page, 'scroll 0');
    await page.evaluate(() => {
      const footer = document.querySelector('footer')?.offsetHeight ?? 0;
      window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - footer);
    });
    await expectStickyBar(page, 'end of content');
  });
}

const LONG_CONTENT: Record<ComposerId, (page: Page) => Promise<unknown>> = {
  music: (page) => page.getByLabel('Describe the music', { exact: true }).fill(LONG_TEXT),
  song: async (page) => {
    await writeLyrics(page, LONG_LYRICS);
    await expect(lyricsPart(page, 'Outro')).toBeVisible();
  },
  speech: async (page) => {
    await page.getByRole('textbox', { name: 'Speech text' }).click();
    await page.keyboard.insertText(LONG_TEXT);
  },
  video: (page) => page.getByLabel('Describe the scene', { exact: true }).fill(LONG_TEXT),
};

test.describe('375', () => {
  test.use({ viewport: PHONE });

  for (const id of COMPOSERS) {
    test(
      `R87 ${id} with saved work: sticky bar above the player at scroll 0 and at the end of long content`,
      { tag: '@critical' },
      async ({ page, mediaGenerationStub }) => {
        const title = `Carried ${RUN}`;
        const carried = track('music', FeatureType.MUSIC, title);
        const isVideo = id === 'video';
        // Video has no audio of its own: start a track on Music and carry the player across.
        const first = isVideo ? screenOf('music') : screenOf(id);
        const own = track(id as ScreenId, first.asset!.feature, title);
        await openScreen(page, first, {
          stub: mediaGenerationStub,
          assets: isVideo
            ? [
                carried,
                {
                  ...track('video', FeatureType.VIDEO, `Clip ${RUN}`),
                  type: 'video',
                  url: `${E2E_WEB_ORIGIN}/e2e-media/placeholder.mp4`,
                },
              ]
            : [own],
        });
        await playFirst(page, title);
        if (isVideo) await openTab(page, 'nav-tab-video', '/video');
        await showPane(page, 'Create');
        await LONG_CONTENT[id](page);
        await expectStickyAtTopAndEnd(page, id);
      },
    );
  }

  test(
    'R87 studio frame with saved work: sticky bar above the player at scroll 0 and at the end',
    { tag: '@critical' },
    async ({ page }) => {
      await page.goto(`${FRAME_PATH}?state=default`);
      await expect(player(page)).toBeVisible();
      await expectStickyAtTopAndEnd(page, 'frame');
    },
  );

  test(
    'R87 empty heroes: Generate is reachable by scrolling',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      test.slow();
      for (const id of COMPOSERS) {
        await openScreen(page, screenOf(id), {
          stub: mediaGenerationStub,
          seeded: false,
        });
        await inBothThemes(page, `r87-hero-${id}`, async () => {
          await page.evaluate(() => window.scrollTo(0, 0));
          await generateButton(page).scrollIntoViewIfNeeded();
          await expect(generateButton(page)).toBeInViewport({ ratio: 1 });
        });
      }
      await page.goto(`${FRAME_PATH}?state=empty`);
      await expect(page.getByTestId('studio-hero')).toBeVisible();
      await inBothThemes(page, 'r87-hero-frame', async () => {
        await generateButton(page).scrollIntoViewIfNeeded();
        await expect(generateButton(page)).toBeInViewport({ ratio: 1 });
      });
    },
  );
});

/* R88 */

async function expectNoCreditsCopy(page: Page, name: string) {
  await atBothWidths(page, async () => {
    // A phone run shows its result in the Library pane; these were started at desktop width.
    if ((COMPOSERS as string[]).includes(name)) await showPane(page, 'Library');
    const error = page.getByTestId('studio-error-state');
    await inBothThemes(page, `r88-${name}`, async () => {
      await expect(error).toBeVisible();
      await expect(error).toContainText(NO_CREDITS_USED);
      await expect(page.getByText(OLD_COPY)).toHaveCount(0);
    });
  });
}

test(
  'R88 studio frame #error says "No credits were used."',
  { tag: '@critical' },
  async ({ page }) => {
    await page.goto(`${FRAME_PATH}?state=error`);
    await expectNoCreditsCopy(page, 'frame');
  },
);

const ERROR_SCREENS: ScreenId[] = [
  'music',
  'song',
  'speech',
  'video',
  'image-watermark',
  'video-watermark',
  'autocaption',
];

for (const id of ERROR_SCREENS) {
  test(
    `R88 ${id} #error says "No credits were used."`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      const screen = screenOf(id);
      mediaGenerationStub.setVariant('failure');
      await openScreen(page, screen, { stub: mediaGenerationStub });
      await compose(page, screen, {
        prompt: 'lantern walk',
        lyrics: '[Verse]\nla la',
      });
      await generateButton(page).click();
      await expect(page.getByTestId('studio-error-state')).toBeVisible();
      await expectNoCreditsCopy(page, id);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    },
  );
}

test('R88 "No credits were charged." appears nowhere in the source', { tag: '@critical' }, () => {
  const roots = ['../../src', '../../../api/src', '../../../../packages/shared/src'].map((dir) =>
    path.resolve(__dirname, dir),
  );
  const files = roots.flatMap((root) =>
    fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(ts|vue|html|json)$/.test(file) && !/\.(test|spec)\./.test(file))
      .map((file) => path.join(root, file)),
  );
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter((file) => fs.readFileSync(file, 'utf8').includes(OLD_COPY))).toEqual([]);
});

/* R89 */

const tags = (page: Page) => page.getByTestId('structure-tag');
const WHOLE_SONG = SONG_PARTS.map((part) => `[${part}]\nla la`).join('\n\n');

test(
  'R89 structure strip is unclipped at 520 px and a scroller at 375',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openScreen(page, screenOf('song'), { stub: mediaGenerationStub });
    await writeLyrics(page, WHOLE_SONG);
    await expect(tags(page)).toHaveCount(SONG_PARTS.length);
    await fontsReady(page);

    await inBothThemes(page, 'r89-strip', async () => {
      const column = await boxOf(page.getByTestId('studio-compose'));
      expect(column.width).toBe(COMPOSER_COLUMN_PX);
      const tokens = [...(await tags(page).all()), page.getByTestId('structure-add')];
      expect(tokens).toHaveLength(SONG_PARTS.length + 1);
      for (const token of tokens) {
        await expect(token).toBeInViewport({ ratio: 1 });
        const box = await boxOf(token);
        expect(box.x).toBeGreaterThanOrEqual(column.x - EDGE_PX);
        expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + EDGE_PX);
        expect(await token.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
          0,
        );
      }
    });

    await page.setViewportSize(PHONE);
    const scroller = tags(page).first().locator('..');
    await expect(scroller).toHaveCSS('overflow-x', 'auto');
    await expect(scroller).toHaveCSS('mask-image', /linear-gradient/);
    expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
    await expect(page.getByTestId('structure-add')).toBeInViewport({ ratio: 1 });
    await inBothThemes(page, 'r89-strip', async () => {
      // The last part, then back to the first: each is scrolled fully into the strip.
      for (const index of [SONG_PARTS.length - 1, 0]) {
        const tag = tags(page).nth(index);
        await tag.dispatchEvent('click');
        await expect(tag).toHaveAttribute('aria-current', 'true');
        await expect(tag).toHaveAccessibleName(new RegExp(`part ${index + 1} of 8`));
        await expect
          .poll(async () => {
            const [box, view] = [await boxOf(tag), await boxOf(scroller)];
            return box.x >= view.x - EDGE_PX && box.x + box.width <= view.x + view.width + EDGE_PX;
          })
          .toBe(true);
      }
    });
  },
);

/* R90 */

const voiceStrip = (page: Page) => page.getByTestId('voice-strip');
const voiceCards = (page: Page) => voiceStrip(page).getByTestId('voice-option');

const isUncovered = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const inset = 6;
    const xs = [box.left + inset, box.left + box.width / 2, box.right - inset];
    const ys = [box.top + inset, box.top + box.height / 2, box.bottom - inset];
    return xs.every((x) => ys.every((y) => el.contains(document.elementFromPoint(x, y))));
  });

async function expectVoiceRowVisible(page: Page) {
  const list = await boxOf(voiceStrip(page).getByTestId('voice-list'));
  const column = await boxOf(page.getByTestId('studio-compose'));
  const bar = await boxOf(page.getByTestId('speech-action-row'));
  let showing = 0;
  for (const card of await voiceCards(page).all()) {
    const box = await boxOf(card);
    const overlap = Math.min(box.x + box.width, list.x + list.width) - Math.max(box.x, list.x);
    if (overlap <= EDGE_PX) continue;
    showing += 1;
    expect(box.x).toBeGreaterThanOrEqual(Math.max(list.x, column.x) - EDGE_PX);
    expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + EDGE_PX);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + EDGE_PX);
    await expect(card.getByTestId('voice-traits')).toBeInViewport({ ratio: 1 });
    await expect(card.getByTestId('voice-audition')).toBeInViewport({
      ratio: 1,
    });
    expect(await isUncovered(card), 'a voice card is covered').toBe(true);
  }
  expect(showing).toBeGreaterThanOrEqual(3);
  const selected = voiceCards(page).filter({
    has: page.locator('input:checked'),
  });
  await expect(selected).toHaveCount(1);
  await expect(selected.getByTestId('voice-cast')).toHaveCSS('opacity', '1');
  await expect(selected.getByTestId('voice-outline')).toHaveCSS('opacity', '1');
}

/** Serves one recorded preview, whatever clips the owner has added since. */
async function stubVoiceManifest(page: Page) {
  await page.route(/\/src\/utils\/voiceSamples\.ts/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /VOICE_SAMPLES\s*=\s*\{[^}]*\}/,
      'VOICE_SAMPLES = {"inworld:Dennis":"/e2e-media/sample.mp3"}',
    );
    await route.fulfill({ response, body });
  });
}

test(
  'R90 voice strip fully visible at 1440x900',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await stubVoiceManifest(page);
    await openScreen(page, screenOf('speech'), { stub: mediaGenerationStub });
    await compose(page, screenOf('speech'), {
      prompt: LONG_TEXT.repeat(2),
      lyrics: '',
    });
    await fontsReady(page);
    await inBothThemes(page, 'r90-default', () => expectVoiceRowVisible(page));

    await page.getByRole('button', { name: 'Preview Dennis' }).click();
    await expect(playerTitle(page)).toHaveText('Dennis');
    await inBothThemes(page, 'r90-audition', () => expectVoiceRowVisible(page));

    // The requirement is a desktop one; at 375 the row is captured and stays reachable.
    await page.setViewportSize(PHONE);
    await voiceStrip(page).scrollIntoViewIfNeeded();
    await inBothThemes(page, 'r90-strip', async () => {
      await expect(voiceStrip(page)).toBeVisible();
    });
  },
);

/* R91 */

test(
  'R91 "Use model" stays on one line and the speech picker has no dead band',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    test.slow();
    await openScreen(page, screenOf('speech'), { stub: mediaGenerationStub });
    await compose(page, screenOf('speech'), { prompt: LONG_TEXT, lyrics: '' });
    const checkUse = async (checkBand: (details: Locator) => Promise<unknown>) => {
      await showPane(page, 'Create');
      const dialog = await openPicker(page, 'Choose a speech model');
      await dialog.getByRole('option').filter({ hasText: 'Minimax Speech 2.8 HD' }).click();
      const use = dialog.getByTestId('media-model-use');
      const details = dialog.getByTestId('media-model-details');
      await inBothThemes(page, 'r91-picker', async () => {
        await expect(use).toBeInViewport({ ratio: 1 });
        await expect(use).toHaveCSS('white-space', 'nowrap');
        await expect(use).not.toHaveCSS('min-width', /^(auto|0px)$/);
        expect(await wrappedButtons(dialog)).not.toContain('Use model');
        await expect(details.getByTestId('voice-mini')).not.toHaveCount(0);
        await expect(details.getByTestId('media-model-cost')).toContainText(/\d+ credits?/);
        await checkBand(details);
      });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    };
    await checkUse((details) =>
      expect.poll(() => tallestBand(details.locator('..'))).toBeLessThanOrEqual(MAX_BAND_PX),
    );
    await page.setViewportSize(PHONE);
    await checkUse(async () => {});
  },
);

/* R92 */

test(
  'R92 composer column is 520 px on all five composers',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    test.slow();
    const column = page.getByTestId('studio-compose');
    const visit = async (name: string, open: () => Promise<unknown>) => {
      await page.setViewportSize(DESKTOP);
      await open();
      await inBothThemes(page, `r92-${name}`, async () => {
        await expect.poll(async () => (await boxOf(column)).width).toBe(COMPOSER_COLUMN_PX);
      });
      await page.setViewportSize(PHONE);
      await inBothThemes(page, `r92-${name}`, async () => {
        await expect.poll(async () => (await boxOf(column)).width).toBeLessThanOrEqual(PHONE.width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.width);
      });
    };
    for (const id of COMPOSERS) {
      await visit(id, () => openScreen(page, screenOf(id), { stub: mediaGenerationStub }));
    }
    await visit('frame', () => page.goto(`${FRAME_PATH}?state=default`));
  },
);

/* R93, R94 */

const videoFrame = (page: Page) => page.getByTestId('tool-video-frame');
const videoMark = (page: Page) => videoFrame(page).getByTestId('video-watermark-mark');
const filmFrames = (page: Page) => page.getByTestId('watermark-filmstrip-frame');
const TRANSPORT = ['stage-play', 'stage-scrubber', 'stage-time', 'stage-fullscreen'];

async function openWatermarkVideo(page: Page, stub: MediaGenerationStub) {
  const screen = screenOf('video-watermark');
  await openScreen(page, screen, { stub });
  await compose(page, screen, { prompt: `E2E ${RUN}`, lyrics: '' });
  await expect(videoMark(page)).toHaveText(`E2E ${RUN}`);
  await expect(page.getByTestId('stage-play')).toBeEnabled();
  await fontsReady(page);
}

test(
  'R93 video watermark layout: crop marks, filmstrip, size ruler, text and size only',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openWatermarkVideo(page, mediaGenerationStub);
    const frameMarks = filmFrames(page).getByTestId('video-watermark-mark');
    const expectInputs = async () => {
      const form = page.getByTestId('video-watermark-form');
      await expect(form.getByRole('textbox')).toHaveCount(1);
      await expect(form.getByRole('spinbutton', { name: 'Size' })).toHaveCount(1);
      for (const role of ['radio', 'slider', 'combobox', 'checkbox'] as const) {
        await expect(form.getByRole(role)).toHaveCount(0);
      }
      await expect(page.getByRole('radiogroup', { name: /position/i })).toHaveCount(0);
      await expect(page.getByRole('slider', { name: /opacity/i })).toHaveCount(0);
      await expect(page.locator('[draggable="true"]')).toHaveCount(0);
    };
    /** Mark height and corner insets, each as a share of its frame. */
    const placed = async (mark: Locator, frame: Locator) => {
      const [inner, outer] = [await boxOf(mark), await boxOf(frame)];
      return {
        height: inner.height / outer.height,
        right: (outer.x + outer.width - inner.x - inner.width) / outer.width,
        bottom: (outer.y + outer.height - inner.y - inner.height) / outer.height,
      };
    };
    const expectLayout = async () => {
      await expect(filmFrames(page)).toHaveCount(5);
      await expect(videoFrame(page).getByTestId('video-watermark-fixed')).toContainText(
        'Fixed by this tool',
      );
      await expect(videoFrame(page).getByTestId('video-watermark-crop')).toHaveCount(4);
      await expect(frameMarks).toHaveText(Array<string>(5).fill(`E2E ${RUN}`));
      const onStage = await placed(videoMark(page), videoFrame(page));
      for (const frame of await filmFrames(page).all()) {
        const onStrip = await placed(frame.getByTestId('video-watermark-mark'), frame);
        expect(Math.abs(onStrip.height / onStage.height - 1), 'mark scale').toBeLessThan(0.1);
        expect(Math.abs(onStrip.right - onStage.right), 'right inset').toBeLessThan(0.01);
        expect(Math.abs(onStrip.bottom - onStage.bottom), 'bottom inset').toBeLessThan(0.01);
      }
      const ruler = page.getByTestId('size-ruler');
      await expect(ruler).toBeVisible();
      const drawn = await boxOf(page.getByTestId('size-ruler-mark'));
      const expected = (size / CLIP_HEIGHT_PX) * (await boxOf(ruler)).height;
      expect(Math.abs(drawn.height - Math.max(expected, 2))).toBeLessThanOrEqual(EDGE_PX);
    };
    await expectInputs();
    // The field is read once here: at 375 it lives in the settings sheet.
    const size = Number(
      await page.getByTestId('video-watermark-form').getByRole('spinbutton').inputValue(),
    );
    expect(size).toBeGreaterThan(0);
    await atBothWidths(page, () => inBothThemes(page, 'r93-default', expectLayout));

    await page.setViewportSize(DESKTOP);
    await generateButton(page).click();
    await expect(page.getByTestId('video-watermark-result')).toBeVisible();
    await atBothWidths(page, () =>
      inBothThemes(page, 'r93-success', async () => {
        // The after strip: the mark is now part of the frames, so no overlay is drawn on them.
        await expect(filmFrames(page)).toHaveCount(5);
        for (const frame of await filmFrames(page).all()) await expect(frame).toBeVisible();
        await expect(frameMarks).toHaveCount(0);
      }),
    );
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  },
);

async function expectNoControlOver(page: Page, rect: Awaited<ReturnType<typeof boxOf>>) {
  for (const id of TRANSPORT) {
    const control = await boxOf(page.getByTestId(id));
    const overlaps =
      rect.x < control.x + control.width &&
      control.x < rect.x + rect.width &&
      rect.y < control.y + control.height &&
      control.y < rect.y + rect.height;
    expect(overlaps, `the preview intersects ${id}`).toBe(false);
  }
}

test(
  'R94 video watermark preview intersects no control in #default and #success',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openWatermarkVideo(page, mediaGenerationStub);
    await atBothWidths(page, () =>
      inBothThemes(page, 'r94-default', async () => {
        await expectNoControlOver(page, await boxOf(videoFrame(page)));
        await expectNoControlOver(page, await boxOf(videoMark(page)));
      }),
    );
    await page.setViewportSize(DESKTOP);
    await generateButton(page).click();
    await expect(page.getByTestId('video-watermark-result')).toBeVisible();
    await expect(page.getByTestId('stage-play')).toBeEnabled();
    await atBothWidths(page, () =>
      inBothThemes(page, 'r94-success', async () => {
        await expectNoControlOver(page, await boxOf(videoFrame(page)));
      }),
    );
  },
);

/* R95, R96 */

const SHEETS: { id: ScreenId; dialog: string; inside: string; pills: RegExp[] }[] = [
  {
    id: 'image-watermark',
    dialog: 'Watermark',
    inside: 'watermark-form',
    pills: [/^Text(?! and)/, /^Position/],
  },
  {
    id: 'video-watermark',
    dialog: 'Watermark',
    inside: 'video-watermark-form',
    pills: [/^Text(?! and)/],
  },
];

for (const { id, dialog, inside, pills: names } of SHEETS) {
  test(
    `R95 ${id} #settings-sheet at 375`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      const screen = screenOf(id);
      await openScreen(page, screen, { stub: mediaGenerationStub });
      await inBothThemes(page, `r95-${id}-inline`, async () => {
        await expect(page.getByTestId('tool-inspector')).toBeVisible();
      });
      await page.setViewportSize(PHONE);
      const pills = page.getByTestId('tool-pills');
      await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
      await expect(page.getByTestId(inside)).toHaveCount(0);
      for (const name of names) await expect(pills.getByRole('button', { name })).toBeVisible();
      await expect(pills.getByTestId('studio-generate')).toBeInViewport({ ratio: 1 });
      await expect(pills.getByTestId('studio-generate')).toContainText(/\d/);
      await pills.getByRole('button', { name: /Settings/ }).click();
      const sheet = page.getByRole('dialog', { name: dialog });
      await inBothThemes(page, `r95-${id}-sheet`, async () => {
        await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
        await expect(sheet.getByTestId(inside)).toBeVisible();
      });
    },
  );
}

test(
  'R95 autocaption #settings-sheet at 375',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    const screen = screenOf('autocaption');
    await openScreen(page, screen, { stub: mediaGenerationStub });
    await inBothThemes(page, 'r95-autocaption-inline', async () => {
      await expect(page.getByTestId('tool-inspector')).toBeVisible();
    });
    await page.setViewportSize(PHONE);
    const pills = page.getByTestId('tool-pills');
    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await expect(pills.getByRole('term')).toHaveText(['Caption style', 'Language']);
    await expect(pills.getByTestId('studio-generate')).toBeInViewport({ ratio: 1 });
    await expect(pills.getByTestId('studio-generate')).toContainText(/\d/);
    await pills.getByRole('button', { name: /Settings$/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Captions' });
    await inBothThemes(page, 'r95-autocaption-sheet', async () => {
      await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
      await expect(sheet.getByRole('term')).toHaveText(['Caption style', 'Language']);
    });
  },
);

sketchTest(
  'R96 sketch sticky pill bar and #settings-sheet at 375',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub, generationStub }) => {
    await openScreen(page, screenOf('sketch'), { stub: mediaGenerationStub });
    await inBothThemes(page, 'r96-sketch', async () => {
      await expect(page.getByTestId('tool-inspector')).toBeVisible();
    });
    await page.setViewportSize(PHONE);
    const bar = page.getByTestId('sketch-mobile-bar');
    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await inBothThemes(page, 'r96-sketch-bar', async () => {
      await expect(bar.getByTestId('studio-generate')).toBeInViewport({
        ratio: 1,
      });
      await expect(bar.getByTestId('pill-button')).toBeVisible();
      const box = await boxOf(bar);
      expect(Math.round(box.y + box.height)).toBe(PHONE.height);
      const stage = await boxOf(page.getByTestId('tool-stage-box'));
      const rail = await boxOf(page.getByTestId('sketch-toolbar'));
      expect(rail.y).toBeGreaterThanOrEqual(stage.y);
      expect(rail.y + rail.height).toBeLessThanOrEqual(stage.y + stage.height);
      await expect(page.getByTestId('sketch-settings')).toHaveCount(0);
    });
    await bar.getByTestId('pill-button').click();
    const sheet = page.getByRole('dialog', { name: 'Style' });
    await inBothThemes(page, 'r96-sketch-sheet', async () => {
      await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
      await expect(sheet.getByTestId('sketch-strength')).toBeVisible();
      await expect(sheet.getByTestId('sketch-model')).toBeVisible();
    });
    expect(generationStub.generateRequestCount()).toBe(0);
  },
);

sketchTest(
  'R96 sketch pill bar sits directly on the player while a track plays',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub, generationStub }) => {
    const title = `Carried ${RUN}`;
    await openScreen(page, screenOf('music'), {
      stub: mediaGenerationStub,
      assets: [track('music', FeatureType.MUSIC, title)],
    });
    await playFirst(page, title);
    await openMenuItem(page, 'tools-sketch', '/tools/sketch');
    await page.setViewportSize(PHONE);
    const bar = page.getByTestId('sketch-mobile-bar');
    await expect(player(page)).toBeVisible();
    await inBothThemes(page, 'r96-sketch-player', async () => {
      await expect(bar.getByTestId('studio-generate')).toBeInViewport({ ratio: 1 });
      await expect(bar.getByTestId('pill-button')).toBeInViewport({ ratio: 1 });
      await expect
        .poll(async () => {
          const box = await boxOf(bar);
          return Math.abs(box.y + box.height - (await boxOf(player(page))).y);
        })
        .toBeLessThanOrEqual(EDGE_PX);
    });
    expect(generationStub.generateRequestCount()).toBe(0);
  },
);

/* R97 */

test(
  'R97 an empty tab shows no count and the header total equals the sum',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openScreen(page, screenOf('library'), {
      stub: mediaGenerationStub,
      assets: [
        track('library', FeatureType.MUSIC, `One ${RUN}`),
        track('library', FeatureType.MUSIC, `Two ${RUN}`),
        track('library', FeatureType.SPEECH, `Three ${RUN}`),
      ],
    });
    const count = page.getByTestId('library-count');
    const countOf = (id: string) => page.getByTestId(`library-tab-count-${id}`);
    const expectCounts = async () => {
      await expect(count).toHaveText('3 things you made');
      await expect(countOf('all')).toHaveText('3');
      await expect(countOf('music')).toHaveText('2');
      await expect(countOf('speech')).toHaveText('1');
      for (const empty of ['songs', 'videos', 'images'])
        await expect(countOf(empty)).toHaveCount(0);
    };
    await atBothWidths(page, async () => {
      await page.getByTestId('library-tab-all').click();
      await inBothThemes(page, 'r97-all', expectCounts);
      await page.getByTestId('library-tab-songs').click();
      await expect(page.getByTestId('library-empty')).toBeVisible();
      await inBothThemes(page, 'r97-songs-empty', async () => {
        await expectCounts();
        await expect(page.getByTestId('library-tab-songs')).toHaveText('Songs');
      });
    });
  },
);

/* R98 */

const SLEEVES: MediaAssetDto[] = [
  { name: 'Monsoon over Pune', id: 'fixture-monsoon-over-pune' },
  { name: 'Small Rooms ep. 14', id: 'fixture-small-rooms-ep-14' },
  { name: 'Last Train Home', id: 'fixture-last-train-home' },
].map(({ name, id }) => ({ ...track('music', FeatureType.MUSIC, name), id }));

const coverSrc = async (scope: Locator) =>
  (await scope.getByTestId('cover-art').locator('img').getAttribute('src'))!;

const mediaSessionArt = (page: Page) =>
  page.evaluate(() => navigator.mediaSession.metadata?.artwork[0]?.src ?? null);

test(
  'R98 each named track has one sleeve in row, detail, player and Media Session',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    test.slow();
    await openScreen(page, screenOf('music'), {
      stub: mediaGenerationStub,
      assets: SLEEVES,
    });
    const sleeves = new Map<string, string>();
    for (const { title } of SLEEVES) {
      await page.setViewportSize(DESKTOP);
      // Studio pane.
      const studioSleeve = await coverSrc(rowNamed(page, title));
      expect(studioSleeve).toMatch(/^data:image\//);
      sleeves.set(title, studioSleeve);
      await rowNamed(page, title).getByTestId('track-row-play').click();
      await expect(playerCover(page)).toHaveAttribute('src', studioSleeve);
      await expect.poll(() => mediaSessionArt(page)).toBe(studioSleeve);

      // Library row and track detail.
      await openTab(page, 'nav-tab-assets', '/library');
      const row = rowNamed(page, title);
      await expect(row.getByTestId('cover-art').locator('img')).toHaveAttribute(
        'src',
        studioSleeve,
      );
      await row.getByTestId('track-row-title').click();
      const detail = page.getByTestId('track-detail');
      await atBothWidths(page, () =>
        inBothThemes(page, `r98-${title.split(' ')[0]!.toLowerCase()}`, async () => {
          await expect(detail.getByTestId('track-detail-cover')).toHaveAttribute(
            'src',
            studioSleeve,
          );
          await expect(playerCover(page)).toHaveAttribute('src', studioSleeve);
        }),
      );
      await page.setViewportSize(DESKTOP);
      await detailClose(detail).click();
      await expect(detail).toHaveCount(0);
      await openMenuItem(page, 'audio-music', '/audio/music');
    }
    expect(new Set(sleeves.values()).size).toBe(SLEEVES.length);
  },
);
