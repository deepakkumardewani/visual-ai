import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN } from '../support/env';
import { allFlags, stubFlags } from '../support/flagsMock';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-video';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const USER_PROFILE_URL = /\/users\/user_/;
const VIDEO_POST_URL = /\/generate\/video\/?$/;
const SAMPLE_WEBP = path.join(__dirname, '..', 'fixtures', 'assets', 'placeholder.webp');
const CLIP_SECONDS = 20;
const CLIP_SAMPLE_RATE = 8000;
/** The video fixture lasts 1 s; slowed down it is still running when its state is asserted. */
const SLOW_PLAYBACK_RATE = 0.1;

// Independent literals from the spec (R31, R92) and the price list, not read back from the app.
const COMPOSER_COLUMN_PX = 520;
const DRAFT_5S_CREDITS = 5;
const FULL_5S_CREDITS = 20;
const SAVED_CREDITS = 15;
const NO_CREDITS_USED = 'No credits were used.';
const RESULT_TITLE = 'E2E stub asset';

const SAVED_VIDEO: MediaAssetDto = {
  id: `e2e-saved-video-${RUN}`,
  type: 'video',
  feature: FeatureType.VIDEO,
  modelKey: 'P_VIDEO',
  title: `Pier at blue hour ${RUN}`,
  url: `${E2E_WEB_ORIGIN}/e2e-media/placeholder.mp4`,
  durationSec: 1,
  creditsCharged: DRAFT_5S_CREDITS,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

const SAVED_AUDIO: MediaAssetDto = {
  id: `e2e-saved-audio-${RUN}`,
  type: 'audio',
  feature: FeatureType.MUSIC,
  modelKey: 'LYRIA_2',
  title: `Harbour theme ${RUN}`,
  url: `${E2E_WEB_ORIGIN}/e2e-media/long-silence.wav`,
  durationSec: CLIP_SECONDS,
  creditsCharged: 1,
  saved: true,
  createdAt: '2026-01-04T09:00:00.000Z',
};

/** A silent mono PCM clip, long enough that playback is still running when asserted. */
function silentWav(seconds: number): Buffer {
  const data = CLIP_SAMPLE_RATE * seconds;
  const wav = Buffer.alloc(44 + data, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + data, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(CLIP_SAMPLE_RATE, 24);
  wav.writeUInt32LE(CLIP_SAMPLE_RATE, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(data, 40);
  return wav;
}

const prompt = (page: Page) => page.getByLabel('Describe the scene', { exact: true });
const generate = (page: Page) => page.getByTestId('studio-generate').filter({ visible: true });
const draftSwitch = (page: Page) => page.getByRole('switch', { name: 'Try cheap first' });
const stageBox = (page: Page) => page.getByTestId('video-stage-box');
// By title: an outgoing take can still be fading out beside the new one.
const stageVideo = (page: Page, title: string) => stageBox(page).getByLabel(title, { exact: true });

async function openVideoStudio(page: Page) {
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/video'),
  ]);
  await clerk.loaded({ page });
  await expect(stageVideo(page, SAVED_VIDEO.title)).toBeVisible();
}

/** The player's audio element is detached from the DOM, so keep a handle on whatever plays. */
async function probeAudio(page: Page) {
  await page.addInitScript(() => {
    const played = new Set<HTMLMediaElement>();
    Object.assign(window, { __played: played });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function probedPlay(this: HTMLMediaElement) {
      played.add(this);
      return play.call(this);
    };
  });
}

const audioStates = (page: Page) =>
  page.evaluate(() =>
    [...(window as unknown as { __played: Set<HTMLMediaElement> }).__played]
      .filter((el) => el.tagName === 'AUDIO')
      .map((el) => ({ paused: el.paused, ended: el.ended })),
  );

const videoState = (video: Locator) =>
  video.evaluate((el: HTMLVideoElement) => ({ paused: el.paused, ended: el.ended }));

const PLAYING = { paused: false, ended: false };
const PAUSED = { paused: true, ended: false };

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });
}

test.beforeEach(async ({ page, mediaGenerationStub }) => {
  await page.setViewportSize(VIEWPORT_DESKTOP);
  await stubFlags(page, allFlags(true));
  await mediaGenerationStub.stubLibrary([SAVED_VIDEO, SAVED_AUDIO]);
  // Registered after the stub's fixture route, so it wins for this one file.
  await page.route('**/e2e-media/long-silence.wav', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(CLIP_SECONDS) }),
  );
  await probeAudio(page);
  await openVideoStudio(page);
});

test(
  'text-to-video mocked job shows progress in the stage then plays the result',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    const text = `paper boat on a rainy street ${RUN}`;
    await prompt(page).fill(text);
    const release = mediaGenerationStub.holdProgress();
    const posted = page.waitForRequest((req) => VIDEO_POST_URL.test(req.url()));
    await generate(page).click();
    expect((await posted).postDataJSON()).toMatchObject({ prompt: text, draft: true });

    const progress = stageBox(page).getByTestId('job-progress');
    await expect(progress).toBeVisible();
    await expect(progress.getByRole('status')).toHaveText('Waiting for a slot');
    await expect(stageVideo(page, RESULT_TITLE)).toHaveCount(0);
    await shot(page, 'stage-progress');

    release();
    const video = stageVideo(page, RESULT_TITLE);
    await expect(video).toBeVisible();
    await expect(progress).toHaveCount(0);
    await stageBox(page)
      .getByRole('button', { name: `Play ${RESULT_TITLE}`, exact: true })
      .click();
    // The clock moving proves real playback, not just a play event.
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThan(0);
    await expect(video).toHaveAttribute('controls', '');
    await expect(stageBox(page).getByTestId('video-play')).toHaveCount(0);
    await shot(page, 'stage-result');
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
  },
);

test(
  'starting a video pauses the audio player and the reverse',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    // Client-side navigation keeps the player alive; a reload would drop it.
    await page.getByTestId('nav-tab-assets').click();
    await page.getByRole('button', { name: `Play ${SAVED_AUDIO.title}`, exact: true }).click();
    await expect.poll(() => audioStates(page)).toEqual([PLAYING]);
    await page.getByTestId('nav-tab-video').click();
    const video = stageVideo(page, SAVED_VIDEO.title);
    await expect(video).toBeVisible();
    await expect.poll(() => audioStates(page)).toEqual([PLAYING]);

    await video.evaluate((el: HTMLVideoElement, rate) => {
      el.defaultPlaybackRate = rate;
      el.playbackRate = rate;
    }, SLOW_PLAYBACK_RATE);
    await stageBox(page).getByTestId('video-play').click();
    await expect.poll(() => videoState(video)).toEqual(PLAYING);
    await expect.poll(() => audioStates(page)).toEqual([PAUSED]);
    await expect(stageBox(page).getByTestId('video-play')).toHaveCount(0);
    await shot(page, 'video-pauses-audio');

    await page.getByTestId('mini-player').getByTestId('play-button').click();
    await expect.poll(() => audioStates(page)).toEqual([PLAYING]);
    await expect.poll(() => videoState(video)).toEqual(PAUSED);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  },
);

test('Video composer column is 520 px at 1440', { tag: '@high' }, async ({ page }) => {
  const column = page.getByTestId('studio-compose');
  await expect(column.getByTestId('video-composer')).toBeVisible();
  await expect.poll(async () => (await column.boundingBox())?.width).toBe(COMPOSER_COLUMN_PX);
  await shot(page, 'composer-520');
});

test('Try cheap first shows saved credits', { tag: '@high' }, async ({ page }) => {
  await expect(draftSwitch(page)).toBeChecked();
  await expect(page.getByTestId('draft-saving')).toHaveText(`Saves ${SAVED_CREDITS} credits`);
  await expect(generate(page)).toContainText(String(DRAFT_5S_CREDITS));
  await shot(page, 'try-cheap-first');

  await draftSwitch(page).uncheck();
  await expect(generate(page)).toContainText(String(FULL_5S_CREDITS));
});

test(
  'image input mode attaches a file',
  { tag: '@medium' },
  async ({ page, mediaGenerationStub }) => {
    await prompt(page).fill(`animate this still ${RUN}`);
    await page.getByTestId('video-input-image').click();
    // The upload is not a paid call: the API stores the e2e user's files with its fake storage.
    await page.getByTestId('video-image-input').setInputFiles(SAMPLE_WEBP);
    await expect(page.getByTestId('video-image-thumb')).toBeVisible();
    await expect(page.getByTestId('video-composer')).toContainText('placeholder.webp');
    await expect(page.getByTestId('video-input-image')).toHaveAccessibleName(/file attached/);
    await shot(page, 'image-attached');

    const posted = page.waitForRequest((req) => VIDEO_POST_URL.test(req.url()));
    await generate(page).click();
    expect((await posted).postDataJSON()).toMatchObject({ imageUploadId: expect.any(String) });
    await expect(stageVideo(page, RESULT_TITLE)).toBeVisible();
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
  },
);

test(
  'a failed render reports no charge inside the stage',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    mediaGenerationStub.setVariant('failure');
    await prompt(page).fill(`storm over the harbour ${RUN}`);
    await generate(page).click();

    const error = stageBox(page).getByTestId('studio-error-state');
    await expect(error).toContainText(NO_CREDITS_USED);
    await shot(page, 'stage-failure');

    await error.getByRole('button', { name: 'Edit prompt' }).click();
    await expect(error).toHaveCount(0);
    await expect(prompt(page)).toBeFocused();
    await expect(
      stageBox(page).getByRole('button', { name: `Play ${SAVED_VIDEO.title}`, exact: true }),
    ).toBeEnabled();
  },
);
