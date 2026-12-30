import { randomUUID } from 'node:crypto';

import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN } from '../support/env';
import { allFlags, stubFlags } from '../support/flagsMock';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const MUSIC_PATH = '/audio/music';
const SHOT_DIR = 'test-results/qa/redesign-music';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
// Independent literals from the redesign spec (R6, R85, R87, R92), not read back from app tokens.
const COMPOSER_COLUMN_PX = 520;
const DOCK_MIN_MS = 350;
const DOCK_MAX_MS = 400;
const MIN_TAP_PX = 44;
const EDGE_TOLERANCE_PX = 1;
const NO_CREDITS_USED = 'No credits were used.';
const STUB_ASSET_TITLE = 'E2E stub asset';
// The shared sample.mp3 is about a second long; playback must outlast a route tour and every check.
const LONG_TONE_FILE = 'e2e-long-tone.wav';
const LONG_TONE_SEC = 120;
// Both the seeded tracks and the stubbed job's result are served the long tone.
const TONE_URL = new RegExp(`/e2e-media/(${LONG_TONE_FILE}|sample\\.mp3)$`);
const LONG_TONE_RATE_HZ = 8000;
const WAV_HEADER_BYTES = 44;
const PCM_8BIT_SILENCE = 128;

const FIRST_TITLE = `Rain on the tin roof ${RUN}`;
const SECOND_TITLE = `Night market brass ${RUN}`;
const PROMPT = `e2e calm piano, rainy evening ${RUN}`;

function savedTrack(title: string, day: string): MediaAssetDto {
  return {
    id: `e2e-music-${RUN}-${day}`,
    type: 'audio',
    feature: FeatureType.MUSIC,
    modelKey: 'LYRIA_2',
    title,
    url: `${E2E_WEB_ORIGIN}/e2e-media/${LONG_TONE_FILE}`,
    durationSec: LONG_TONE_SEC,
    creditsCharged: 12,
    saved: true,
    createdAt: `2026-01-${day}T09:00:00.000Z`,
  };
}

const SAVED_TRACKS = [savedTrack(FIRST_TITLE, '05'), savedTrack(SECOND_TITLE, '04')];

/** A silent mono 8-bit PCM WAV, so long playback needs no binary asset in the repo. */
function silentWav(seconds: number): Buffer {
  const dataBytes = seconds * LONG_TONE_RATE_HZ;
  const wav = Buffer.alloc(WAV_HEADER_BYTES + dataBytes, PCM_8BIT_SILENCE);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(WAV_HEADER_BYTES - 8 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(LONG_TONE_RATE_HZ, 24);
  wav.writeUInt32LE(LONG_TONE_RATE_HZ, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

interface DockRecord {
  duration: number;
  properties: string[];
  playState: () => AnimationPlayState;
}

type ProbeWindow = Window & {
  __audio: Set<HTMLMediaElement>;
  __frameStates: string[];
  __dock: DockRecord[];
};

/**
 * Records what is gone or invisible by the time a test could look: the detached audio elements the
 * player creates, every layout state the frame passes through, and the hero-to-split animation.
 */
async function installProbes(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as ProbeWindow;
    win.__audio = new Set();
    win.__frameStates = [];
    win.__dock = [];

    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      win.__audio.add(this);
      return originalPlay.call(this);
    };

    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = function animate(this: Element, keyframes, options) {
      const animation = originalAnimate.call(this, keyframes, options);
      if (this.getAttribute('data-testid') === 'studio-compose' && Array.isArray(keyframes)) {
        win.__dock.push({
          duration: typeof options === 'number' ? options : Number(options?.duration),
          properties: [...new Set(keyframes.flatMap((frame) => Object.keys(frame)))].sort(),
          playState: () => animation.playState,
        });
      }
      return animation;
    };

    new MutationObserver(() => {
      const state = document
        .querySelector('[data-testid="studio-frame"]')
        ?.getAttribute('data-state');
      if (state && win.__frameStates.at(-1) !== state) win.__frameStates.push(state);
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
  });
}

const frameStates = (page: Page) =>
  page.evaluate(() => [...(window as unknown as ProbeWindow).__frameStates]);

const dockAnimations = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as ProbeWindow).__dock.map((record) => ({
      duration: record.duration,
      properties: record.properties,
      playState: record.playState(),
    })),
  );

const audioState = (page: Page) =>
  page.evaluate(() => {
    const elements = [...(window as unknown as ProbeWindow).__audio];
    return {
      count: elements.length,
      playing: elements.filter((el) => !el.paused).length,
    };
  });

const audioTime = (page: Page) =>
  page.evaluate(() => [...(window as unknown as ProbeWindow).__audio][0]?.currentTime ?? 0);

const prompt = (page: Page) => page.getByLabel('Describe the music', { exact: true });
const generateButton = (page: Page) =>
  page.getByTestId('studio-generate').filter({ visible: true });
const frame = (page: Page) => page.getByTestId('studio-frame');
const pendingRow = (page: Page) => page.getByTestId('pending-row');
const player = (page: Page) => page.getByTestId('mini-player');
const playerTitle = (page: Page) => page.getByTestId('mini-player-title');
const trackRow = (page: Page, title: string) =>
  page.getByTestId('track-row').filter({ hasText: title });
const currentRow = (page: Page) =>
  page.getByTestId('track-row').and(page.locator('[aria-current="true"]'));

async function openMusic(page: Page, state: 'hero' | 'split' = 'split') {
  await page.goto(MUSIC_PATH);
  await expect(frame(page)).toHaveAttribute('data-state', state, {
    timeout: 30_000,
  });
  await expect(prompt(page)).toBeVisible();
}

async function playTrack(page: Page, title: string) {
  await trackRow(page, title).getByTestId('track-row-play').click();
  await expect(playerTitle(page)).toHaveText(title);
  await expect.poll(() => audioState(page)).toEqual({ count: 1, playing: 1 });
}

async function expectCurrentRowMatchesPlayer(page: Page, title: string) {
  await expect(currentRow(page)).toHaveCount(1);
  await expect(currentRow(page).getByTestId('track-row-title')).toHaveText(title);
  await expect(playerTitle(page)).toHaveText(title);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

test.use({ viewport: VIEWPORT_DESKTOP });

// Requesting the stub here installs the paid-POST intercepts before any test body runs.
test.beforeEach(async ({ page, mediaGenerationStub }) => {
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  await stubFlags(page, allFlags(true));
  const tone = silentWav(LONG_TONE_SEC);
  await page.route(TONE_URL, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'audio/wav',
      headers: { 'Access-Control-Allow-Origin': E2E_WEB_ORIGIN },
      body: tone,
    }),
  );
  await installProbes(page);
});

test(
  'hero with zero generations settles into split in 350-400 ms with typed text preserved',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary([]);
    await openMusic(page, 'hero');
    await expect(page.getByTestId('studio-hero')).toBeVisible();
    await expect(page.getByTestId('studio-result')).toHaveCount(0);
    await prompt(page).fill(PROMPT);
    await shot(page, 'hero');

    const release = mediaGenerationStub.holdProgress();
    await generateButton(page).click();

    // The job is still running: the split follows the job's start, not its result.
    await expect(frame(page)).toHaveAttribute('data-state', 'split');
    await expect(pendingRow(page)).toBeVisible();
    await expect(prompt(page)).toHaveValue(PROMPT);
    await expect(page.getByTestId('studio-hero')).toHaveCount(0);
    await expect
      .poll(async () => (await dockAnimations(page)).map((record) => record.playState))
      .toEqual(['finished']);
    const [dock] = await dockAnimations(page);
    expect(dock.duration).toBeGreaterThanOrEqual(DOCK_MIN_MS);
    expect(dock.duration).toBeLessThanOrEqual(DOCK_MAX_MS);
    expect(dock.properties).toEqual(['opacity', 'transform']);
    expect((await frameStates(page)).slice(-2)).toEqual(['hero', 'split']);
    await shot(page, 'hero-settled-generating');

    release();
    await expect(trackRow(page, STUB_ASSET_TITLE)).toBeVisible();
    await expect(prompt(page)).toHaveValue(PROMPT);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
  },
);

test(
  'returning user with generations sees no hero',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
    await openMusic(page);

    await expect(trackRow(page, FIRST_TITLE)).toBeVisible();
    await expect(page.getByTestId('track-row')).toHaveCount(SAVED_TRACKS.length);
    const states = await frameStates(page);
    expect(states).toContain('split');
    expect(states).not.toContain('hero');
    expect(await dockAnimations(page)).toEqual([]);
    await shot(page, 'returning-split');
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'playing track keeps playing across Song, Speech, Video, Library and Create with one audio element',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
    await openMusic(page);
    await playTrack(page, FIRST_TITLE);

    const openAudio = async (routeName: string) => {
      await page.getByTestId('nav-menu-audio').click();
      await page.getByTestId(`nav-menu-item-${routeName}`).click();
    };
    const tour = [
      {
        name: 'song',
        url: /\/audio\/song$/,
        go: () => openAudio('audio-song'),
      },
      {
        name: 'speech',
        url: /\/audio\/speech$/,
        go: () => openAudio('audio-speech'),
      },
      {
        name: 'video',
        url: /\/video$/,
        go: () => page.getByTestId('nav-tab-video').click(),
      },
      {
        name: 'library',
        url: /\/library$/,
        go: () => page.getByTestId('nav-tab-assets').click(),
      },
      {
        name: 'create',
        url: /\/create/,
        go: () => page.getByTestId('nav-tab-create').click(),
      },
    ];
    expect(tour).toHaveLength(5);

    let previousTime = 0;
    for (const stop of tour) {
      await test.step(stop.name, async () => {
        await stop.go();
        await expect(page).toHaveURL(stop.url);
        await expect(playerTitle(page)).toHaveText(FIRST_TITLE);
        await expect.poll(() => audioTime(page)).toBeGreaterThan(previousTime);
        previousTime = await audioTime(page);
        expect(await audioState(page)).toEqual({ count: 1, playing: 1 });
        await expect(page.locator('audio')).toHaveCount(0);
        await shot(page, `playing-on-${stop.name}`);
      });
    }
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'composer column is 520 px at 1440 and 0 px height jump idle to generating',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
    await openMusic(page);
    await prompt(page).fill(PROMPT);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const column = await boxOf(page.getByTestId('studio-compose'));
    expect(column.width).toBe(COMPOSER_COLUMN_PX);
    const composer = page.getByTestId('music-composer');
    const generate = generateButton(page);
    await expect(generate).not.toHaveAttribute('aria-busy', 'true');
    const idleComposer = await boxOf(composer);
    const idleButton = await boxOf(generate);
    await shot(page, 'composer-idle');

    const release = mediaGenerationStub.holdProgress();
    // Keyboard, so no hover lift or press scale skews the measured button.
    await generate.press('Enter');
    await expect(generate).toHaveAttribute('aria-busy', 'true');
    await expect(pendingRow(page)).toBeVisible();
    await expect(generate).toContainText('Generate');
    expect(await boxOf(composer)).toEqual(idleComposer);
    expect(await boxOf(generate)).toEqual(idleButton);
    expect((await boxOf(page.getByTestId('studio-compose'))).width).toBe(COMPOSER_COLUMN_PX);
    await shot(page, 'composer-generating');

    release();
    await expect(trackRow(page, STUB_ASSET_TITLE)).toBeVisible();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  },
);

test(
  'error shows "No credits were used." and Retry',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
    await openMusic(page);
    mediaGenerationStub.setVariant('failure');
    await prompt(page).fill(PROMPT);
    await generateButton(page).click();

    const error = page.getByTestId('studio-error-state');
    await expect(error).toContainText(NO_CREDITS_USED);
    const retry = error.getByRole('button', { name: 'Try again', exact: true });
    await expect(retry).toBeVisible();
    await expect(trackRow(page, STUB_ASSET_TITLE)).toHaveCount(0);
    await shot(page, 'error-no-credits-used');

    mediaGenerationStub.setVariant('success');
    await retry.click();
    await expect(trackRow(page, STUB_ASSET_TITLE)).toBeVisible();
    await expect(error).toHaveCount(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(2);
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(2);
  },
);

test(
  'a failed first generation stays split with the error in the pane',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary([]);
    await openMusic(page, 'hero');
    mediaGenerationStub.setVariant('failure');
    await prompt(page).fill(PROMPT);
    await generateButton(page).click();

    const error = page.getByTestId('studio-result').getByTestId('studio-error-state');
    await expect(error).toContainText(NO_CREDITS_USED);
    await expect(error.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
    await expect(frame(page)).toHaveAttribute('data-state', 'split');
    await expect(page.getByTestId('studio-hero')).toHaveCount(0);
    await expect(prompt(page)).toHaveValue(PROMPT);
    await shot(page, 'first-job-failed');
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  },
);

test.describe('phone', () => {
  test.use({ viewport: VIEWPORT_PHONE });

  test(
    '375 sticky bar above the player',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
      await openMusic(page);
      // The header has a Library tab too.
      const studioTabs = page.getByRole('tablist', { name: 'Studio view' });
      await studioTabs.getByRole('tab', { name: 'Library' }).click();
      await playTrack(page, FIRST_TITLE);
      await studioTabs.getByRole('tab', { name: 'Create' }).click();
      await prompt(page).fill(PROMPT);

      const bar = page.getByTestId('mobile-generate-bar');
      const generate = bar.getByTestId('studio-generate');
      const expectBarAbovePlayer = async () => {
        await expect(generate).toBeInViewport({ ratio: 1 });
        await expect
          .poll(async () => {
            const barBox = await boxOf(bar);
            return Math.abs(barBox.y + barBox.height - (await boxOf(player(page))).y);
          })
          .toBeLessThanOrEqual(EDGE_TOLERANCE_PX);
        expect((await boxOf(generate)).height).toBeGreaterThanOrEqual(MIN_TAP_PX);
      };

      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expectBarAbovePlayer();
      await shot(page, 'mobile-bar-top');

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await expectBarAbovePlayer();
      await shot(page, 'mobile-bar-end');
      expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
    },
  );
});

test(
  'the player title equals the aria-current row title in default, generating and success',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
    await openMusic(page);
    await expect(currentRow(page)).toHaveCount(0);

    await playTrack(page, SECOND_TITLE);
    await expectCurrentRowMatchesPlayer(page, SECOND_TITLE);
    await shot(page, 'title-default');

    const release = mediaGenerationStub.holdProgress();
    await prompt(page).fill(PROMPT);
    await generateButton(page).click();
    await expect(pendingRow(page)).toBeVisible();
    await expectCurrentRowMatchesPlayer(page, SECOND_TITLE);
    await shot(page, 'title-generating');

    release();
    await expect(trackRow(page, STUB_ASSET_TITLE)).toBeVisible();
    await expect(pendingRow(page)).toHaveCount(0);
    await expectCurrentRowMatchesPlayer(page, SECOND_TITLE);

    await playTrack(page, STUB_ASSET_TITLE);
    await expectCurrentRowMatchesPlayer(page, STUB_ASSET_TITLE);
    await shot(page, 'title-success');
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  },
);

test('Space toggles play', { tag: '@medium' }, async ({ page, mediaGenerationStub }) => {
  await mediaGenerationStub.stubLibrary(SAVED_TRACKS);
  await openMusic(page);
  await playTrack(page, FIRST_TITLE);
  // A focused button would handle Space natively and hide a broken shortcut.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page.locator('body')).toBeFocused();

  await page.keyboard.press('Space');
  await expect.poll(() => audioState(page)).toEqual({ count: 1, playing: 0 });
  await shot(page, 'space-paused');
  await page.keyboard.press('Space');
  await expect.poll(() => audioState(page)).toEqual({ count: 1, playing: 1 });

  await prompt(page).focus();
  await page.keyboard.type('soft rain');
  await expect(prompt(page)).toHaveValue('soft rain');
  expect(await audioState(page)).toEqual({ count: 1, playing: 1 });
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});
