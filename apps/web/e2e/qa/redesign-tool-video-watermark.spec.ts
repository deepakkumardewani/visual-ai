import { randomUUID } from 'node:crypto';
import fs from 'node:fs';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest, type MediaGenerationStub } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import {
  deleteOutput,
  expectFocusOn,
  moreButton,
  REFUSED_DELETE_ERRORS,
  stubDeletes,
} from '../support/deleteOutput';
import {
  expectRefusedDownloadRetries,
  expectUnsavedNoticeRetries,
  REFUSED_DOWNLOAD_ERRORS,
  stubDownloads,
  stubUnsavedResult,
} from '../support/downloadOutput';
import { E2E_WEB_ORIGIN } from '../support/env';
import {
  CLIP,
  CLIP_SECONDS,
  serveClip,
  setTheme,
  stubVideoUploads,
  THEMES,
  waitForAnimations,
} from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-tool-video-watermark';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const USER_PROFILE_URL = /\/users\/user_/;
const POST_URL = /\/generate\/tools\/video-watermark\/?$/;
const CLIP_SIZE = { width: 1280, height: 720 };
const RESULT_ROUTE = '**/e2e-media/placeholder.mp4';
const PLACEHOLDER_URL = `${E2E_WEB_ORIGIN}/e2e-media/placeholder.mp4`;
const UPLOAD_ID = `e2e-upload-${RUN}`;
const uploadIdOf = (count: number) => `e2e-upload-${RUN}-${count}`;
const secondClip = () => ({
  name: 'second.webm',
  mimeType: 'video/webm',
  buffer: fs.readFileSync(CLIP),
});
const WATERMARK_TEXT = `E2E ${RUN}`;
const SHEET_TEXT = 'AB';

// Independent literals from the spec (R36, R93), the price list and the shared limits.
const COST_CREDITS = 1;
const DEFAULT_SIZE = 40;
const SIZE_STEP = 4;
const INSET_PX = 10;
const FRAMES = 5;
const STUB_ASSET_TITLE = 'E2E stub asset';
const NO_CREDITS_USED = 'No credits were used.';
const RESULT_CAPTION = 'Five frames from the finished video.';
/** Rounding allowance, in CSS px. */
const TOLERANCE = 1.5;
const TRANSPORT_IDS = [
  'stage-play',
  'stage-scrubber',
  'stage-time',
  'stage-fullscreen',
  'stage-transport',
];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EARLIER: MediaAssetDto = {
  id: `e2e-earlier-video-watermark-${RUN}`,
  type: 'video',
  feature: FeatureType.WATERMARK_VIDEO,
  modelKey: 'VIDEO_WATERMARK',
  title: `earlier video watermark ${RUN}`,
  url: PLACEHOLDER_URL,
  durationSec: CLIP_SECONDS,
  creditsCharged: COST_CREDITS,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

const generate = (page: Page) => page.getByTestId('studio-generate');
const frame = (page: Page) => page.getByTestId('tool-video-frame');
const mark = (page: Page) => frame(page).getByTestId('video-watermark-mark');
const reason = (page: Page) => page.getByTestId('studio-reason');
const outputs = (page: Page) => page.getByTestId('tool-output');
const filmFrames = (page: Page) => page.getByTestId('watermark-filmstrip-frame');
const textField = (page: Page) => page.getByTestId('video-watermark-text');

/** Opens the tool with a stubbed library and waits until the layout has stopped changing. */
async function openTool(
  page: Page,
  stub: MediaGenerationStub,
  library: MediaAssetDto[] = [EARLIER],
) {
  // Registered after the stub's asset route, so the finished "video" is the 16:9 clip.
  await page.route(RESULT_ROUTE, serveClip);
  await stub.stubLibrary(library);
  await stubVideoUploads(page, UPLOAD_ID);
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/tools/video-watermark'),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByRole('heading', { name: 'Video watermark', level: 1 })).toBeVisible();
  await expect(page.getByTestId('studio-frame')).toHaveAttribute(
    'data-state',
    library.length ? 'split' : 'hero',
  );
}

/** One frame on the stage and every finite animation over, so rects are at rest. */
async function settleStage(page: Page) {
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
  await expect(frame(page)).toHaveCount(1);
  await expect(page.getByTestId('tool-video-unplayable')).toHaveCount(0);
  await expect(page.getByTestId('stage-play')).toBeEnabled();
  // The mark's width changes when its web font arrives.
  await page.evaluate(async () => {
    await document.fonts.load('20px Anton');
    await document.fonts.ready;
  });
  await waitForAnimations(page);
}

async function attachVideo(page: Page) {
  await page.getByTestId('video-watermark-file-input').setInputFiles(CLIP);
  await expect(reason(page)).toHaveText('Enter the watermark text.');
  await settleStage(page);
}

async function run(page: Page) {
  await generate(page).click();
  await expect(page.getByTestId('video-watermark-result')).toBeVisible();
  await settleStage(page);
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no box for ${String(locator)}`);
  expect(box.width * box.height).toBeGreaterThan(0);
  return box;
}

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectClearOfTransport(page: Page, rects: Record<string, Box>) {
  for (const id of TRANSPORT_IDS) {
    const control = await boxOf(page.getByTestId(id));
    for (const [name, rect] of Object.entries(rects)) {
      expect(intersects(rect, control), `${name} intersects ${id}`).toBe(false);
    }
  }
}

/** Where the mark is within the frame, in the video's own pixels. */
async function markInVideoPixels(page: Page) {
  const picture = await boxOf(frame(page));
  const box = await boxOf(mark(page));
  const scale = CLIP_SIZE.height / picture.height;
  return {
    right: (picture.x + picture.width - box.x - box.width) * scale,
    bottom: (picture.y + picture.height - box.y - box.height) * scale,
    height: box.height * scale,
    left: (box.x - picture.x) * scale,
    top: (box.y - picture.y) * scale,
  };
}

async function expectDrawnFrames(page: Page) {
  await expect(filmFrames(page)).toHaveCount(FRAMES);
  for (const canvas of await page.getByTestId('watermark-filmstrip').locator('canvas').all()) {
    await expect(canvas).toHaveCSS('opacity', '1');
  }
  // A video that cannot seek paints the same moment five times.
  const pictures = await page
    .getByTestId('watermark-filmstrip')
    .locator('canvas')
    .evaluateAll((canvases) => canvases.map((c) => (c as HTMLCanvasElement).toDataURL()));
  expect(new Set(pictures).size).toBe(FRAMES);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });

test.describe('redesign: video watermark', () => {
  test.use({ viewport: VIEWPORT_DESKTOP });

  test('@critical preview rect intersects no control rect in #default and #success at 1440 light and dark', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await expect(mark(page)).toHaveText(WATERMARK_TEXT);
    await settleStage(page);

    let markShare = { width: 0, height: 0 };
    for (const theme of THEMES) {
      await setTheme(page, theme);
      const picture = await boxOf(frame(page));
      const markBox = await boxOf(mark(page));
      await expectClearOfTransport(page, { frame: picture, mark: markBox });
      for (const id of ['video-watermark-file-remove', 'video-watermark-fixed']) {
        expect(intersects(markBox, await boxOf(page.getByTestId(id))), `mark over ${id}`).toBe(
          false,
        );
      }
      const placed = await markInVideoPixels(page);
      expect(Math.abs(placed.right - INSET_PX)).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(placed.bottom - INSET_PX)).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(placed.height - DEFAULT_SIZE)).toBeLessThanOrEqual(TOLERANCE);
      expect(placed.left).toBeGreaterThanOrEqual(0);
      expect(placed.top).toBeGreaterThanOrEqual(0);
      markShare = {
        width: markBox.width / picture.width,
        height: markBox.height / picture.height,
      };
      await shot(page, `default-${theme}`);
    }

    await run(page);
    await expect(mark(page)).toHaveCount(0);
    expect(markShare.width).toBeGreaterThan(0);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      const picture = await boxOf(frame(page));
      // The mark is part of the picture now: its spot, from the size it was previewed at.
      const burnedIn = {
        width: picture.width * markShare.width,
        height: picture.height * markShare.height,
        x: picture.x + picture.width * (1 - INSET_PX / CLIP_SIZE.width - markShare.width),
        y: picture.y + picture.height * (1 - INSET_PX / CLIP_SIZE.height - markShare.height),
      };
      await expectClearOfTransport(page, { frame: picture, 'burned-in mark': burnedIn });
      const back = await boxOf(page.getByTestId('tool-output-close'));
      expect(intersects(burnedIn, back), 'burned-in mark under Back to your video').toBe(false);
      await shot(page, `success-${theme}`);
    }
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  });

  test('@critical no draggable position, corner grid or opacity control is rendered', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await expect(mark(page)).toBeVisible();
    await settleStage(page);

    const inspector = page.getByTestId('tool-inspector');
    await expect(inspector.getByRole('textbox')).toHaveCount(1);
    await expect(inspector.getByRole('spinbutton')).toHaveCount(1);
    for (const role of ['slider', 'radio', 'radiogroup', 'grid', 'checkbox', 'combobox'] as const) {
      await expect(inspector.getByRole(role)).toHaveCount(0);
    }
    const stage = page.getByTestId('tool-stage');
    await expect(stage.getByRole('radio')).toHaveCount(0);
    await expect(stage.getByRole('slider', { name: /opacity/i })).toHaveCount(0);
    // The only slider on the page's tool is the scrubber.
    await expect(stage.getByRole('slider')).toHaveCount(1);
    await expect(stage.getByRole('slider', { name: 'Position in the video' })).toBeVisible();
    await expect(stage.locator('[draggable="true"]')).toHaveCount(0);

    const before = await boxOf(mark(page));
    const x = before.x + before.width / 2;
    const y = before.y + before.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 250, y - 150, { steps: 8 });
    await page.mouse.up();
    await settleStage(page);
    expect(await boxOf(mark(page))).toEqual(before);

    const posted = page.waitForRequest(
      (req) => POST_URL.test(req.url()) && req.method() === 'POST',
    );
    await run(page);
    expect((await posted).postDataJSON()).toEqual({
      uploadId: UPLOAD_ID,
      watermarkText: WATERMARK_TEXT,
      size: DEFAULT_SIZE,
      // Added by the client to every job, to follow its progress.
      jobId: expect.any(String),
    });
    expect(mediaGenerationStub.interceptedPosts()).toEqual([
      expect.stringMatching(/^POST .*\/generate\/tools\/video-watermark\/?$/),
    ]);
  });

  test('@high filmstrip shows 4-5 frames and persists in success', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await expectDrawnFrames(page);
    const strip = page.getByTestId('watermark-filmstrip');
    await expect(strip.getByTestId('video-watermark-mark')).toHaveText(
      Array<string>(FRAMES).fill(WATERMARK_TEXT),
    );
    await expect(page.getByTestId('size-ruler')).toHaveAccessibleName(
      `The text is ${DEFAULT_SIZE} pixels tall on a video ${CLIP_SIZE.height} pixels tall`,
    );
    await filmFrames(page).last().click();
    const lastMoment = ((FRAMES - 0.5) / FRAMES) * CLIP_SECONDS;
    await expect
      .poll(async () => Number(await page.getByTestId('stage-scrubber').inputValue()))
      .toBeCloseTo(lastMoment, 0);
    await shot(page, 'filmstrip-default');

    await run(page);
    await expectDrawnFrames(page);
    await expect(strip).toContainText(RESULT_CAPTION);
    await expect(page.getByTestId('video-watermark-mark')).toHaveCount(0);
    await expect(outputs(page)).toHaveCount(2);
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    await shot(page, 'filmstrip-success');
  });

  test('@high 375 Settings sheet', async ({ page, mediaGenerationStub }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);

    const pills = page.getByTestId('tool-pills');
    const textPill = pills.getByRole('button', { name: /^Text(?! and)/ });
    const sizePill = pills.getByRole('button', { name: /^Size/ });
    const settingsPill = pills.getByRole('button', { name: /Settings/ });
    await expect(textPill).toContainText('Add text');
    await expect(sizePill).toContainText(`${DEFAULT_SIZE} px`);
    await expect(settingsPill).toBeVisible();
    await expect(generate(page)).toContainText('Watermark');
    await expect(generate(page)).toContainText(String(COST_CREDITS));
    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await expect(page.getByTestId('video-watermark-form')).toHaveCount(0);
    await shot(page, 'mobile-375');

    await settingsPill.click();
    const sheet = page.getByRole('dialog', { name: 'Watermark' });
    await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
    await expect(page.getByTestId('video-watermark-form')).toHaveCount(1);
    await expect(sheet.getByTestId('video-watermark-text')).toBeVisible();
    await expect(sheet.getByTestId('video-watermark-size')).toHaveValue(String(DEFAULT_SIZE));
    await expect(sheet.getByRole('radio')).toHaveCount(0);
    await expect(sheet.getByRole('slider')).toHaveCount(0);
    await sheet.getByTestId('video-watermark-text').fill(SHEET_TEXT);
    await sheet.getByTestId('video-watermark-size-up').click();
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await shot(page, `mobile-375-settings-${theme}`);
    }

    await sheet.getByTestId('tool-settings-done').click();
    await expect(page.getByTestId('bottom-sheet')).toHaveCount(0);
    await expect(textPill).toContainText(SHEET_TEXT);
    await expect(sizePill).toContainText(`${DEFAULT_SIZE + SIZE_STEP} px`);
    await expect(mark(page)).toHaveText(SHEET_TEXT);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high a failed run says no credits were used and keeps the video and text', async ({
    page,
    mediaGenerationStub,
  }) => {
    mediaGenerationStub.setVariant('failure');
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await generate(page).click();

    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toContainText('We couldn’t finish your video.');
    await expect(failure).toContainText(NO_CREDITS_USED);
    await expect(outputs(page)).toHaveCount(1);
    await shot(page, 'error');

    await failure.getByRole('button', { name: 'Edit watermark' }).click();
    await expect(failure).toHaveCount(0);
    await expect(mark(page)).toHaveText(WATERMARK_TEXT);
    await expect(textField(page)).toBeFocused();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  });

  test('@critical running again after a failed run sends what is on screen, not the failed request', async ({
    page,
    mediaGenerationStub,
  }) => {
    const sent: Record<string, unknown>[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && POST_URL.test(req.url())) sent.push(req.postDataJSON());
    });
    mediaGenerationStub.setVariant('failure');
    await openTool(page, mediaGenerationStub);
    await stubVideoUploads(page, uploadIdOf);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await generate(page).click();
    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toBeVisible();

    // Nothing changed: the card stays, and its button runs the same inputs.
    await failure.getByTestId('studio-error-action').click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(failure).toContainText(NO_CREDITS_USED);
    const { jobId: firstJob, ...first } = sent[0]!;
    const { jobId: secondJob, ...second } = sent[1]!;
    expect(first).toEqual({
      uploadId: uploadIdOf(1),
      watermarkText: WATERMARK_TEXT,
      size: DEFAULT_SIZE,
    });
    expect(second).toEqual(first);
    expect(secondJob).not.toBe(firstJob);

    // An edit takes the outdated card away without taking the field from under the cursor.
    const newText = `New ${RUN}`;
    await textField(page).fill(newText);
    await expect(failure).toHaveCount(0);
    await expect(textField(page)).toBeFocused();
    await page.getByTestId('video-watermark-size-up').click();

    await page.getByTestId('video-watermark-file-remove').click();
    await page.getByTestId('video-watermark-file-input').setInputFiles(secondClip());
    await expect(page.getByTestId('video-watermark-file-detail')).toContainText('second.webm');
    await settleStage(page);

    mediaGenerationStub.setVariant('success');
    await run(page);
    expect(sent).toHaveLength(3);
    expect(sent[2]).toEqual({
      uploadId: uploadIdOf(2),
      watermarkText: newText,
      size: DEFAULT_SIZE + SIZE_STEP,
      jobId: expect.any(String),
    });
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(3);
  });

  test('@high the source video can still be played after going back from the result', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    await run(page);
    await page.getByTestId('tool-output-close').click();
    // Settled first: both videos are there while they cross-fade.
    await settleStage(page);
    await expect(page.getByTestId('tool-video')).toHaveAttribute('src', /^blob:/);
    await expect(page.getByTestId('stage-scrubber')).toBeEnabled();
  });

  test('@medium first run shows the drop zone with the action blocked', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub, []);
    await expect(page.getByTestId('video-watermark-file-pick')).toBeVisible();
    await expect(generate(page)).toBeDisabled();
    await expect(reason(page)).toHaveText('Add a video first.');
    await expect(outputs(page)).toHaveCount(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high keyboard focus stays on the stage through a first run that fails', async ({
    page,
    mediaGenerationStub,
  }) => {
    const stage = page.getByRole('group', { name: 'Video watermark stage' });
    mediaGenerationStub.setVariant('failure');
    await openTool(page, mediaGenerationStub, []);
    await attachVideo(page);
    await textField(page).fill(WATERMARK_TEXT);
    const release = mediaGenerationStub.holdProgress();
    await generate(page).focus();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
    await expect(stage).toBeFocused();
    release();
    await expect(page.getByTestId('studio-error-state')).toBeVisible();
    await expect(stage).toBeFocused();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  });

  test.describe('a refused download', () => {
    test.use({ expectedConsoleErrors: REFUSED_DOWNLOAD_ERRORS });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high says so and can be tried again, at ${viewport.width}`, async ({
        page,
        mediaGenerationStub,
      }) => {
        await page.setViewportSize(viewport);
        await openTool(page, mediaGenerationStub);
        await attachVideo(page);
        if (viewport === VIEWPORT_PHONE) {
          await page
            .getByTestId('tool-pills')
            .getByRole('button', { name: /Settings/ })
            .click();
        }
        await textField(page).fill(WATERMARK_TEXT);
        if (viewport === VIEWPORT_PHONE) await page.keyboard.press('Escape');
        const downloads = await stubDownloads(page);
        await generate(page).click();
        await expectRefusedDownloadRetries(page, downloads, {
          button: page.getByRole('status').getByRole('button', { name: 'Download' }),
          fileName: /^video-\d+\.\w+$/,
          onRefused: async () => {
            await waitForAnimations(page);
            await shot(page, `download-refused-${viewport.width}`);
          },
        });
        expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
      });
    }

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high a result that was not saved can be tried again, at ${viewport.width}`, async ({
        page,
        mediaGenerationStub,
      }) => {
        await page.setViewportSize(viewport);
        await openTool(page, mediaGenerationStub);
        await attachVideo(page);
        if (viewport === VIEWPORT_PHONE) {
          await page
            .getByTestId('tool-pills')
            .getByRole('button', { name: /Settings/ })
            .click();
        }
        await textField(page).fill(WATERMARK_TEXT);
        if (viewport === VIEWPORT_PHONE) await page.keyboard.press('Escape');
        const unsaved = { ...EARLIER, id: `unsaved-${RUN}`, saved: false };
        await stubUnsavedResult(page, {
          asset: unsaved,
          assetId: unsaved.id,
          credits: COST_CREDITS,
        });
        const downloads = await stubDownloads(page);
        await generate(page).click();
        await expectUnsavedNoticeRetries(page, downloads, {
          noun: 'video',
          onRefused: async () => {
            await waitForAnimations(page);
            await shot(page, `unsaved-refused-${viewport.width}`);
          },
        });
        expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
      });
    }
  });

  test.describe('deleting an output', () => {
    test.use({ expectedConsoleErrors: REFUSED_DELETE_ERRORS });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high only deleting the output on the stage takes it off, at ${viewport.width}`, async ({
        page,
        mediaGenerationStub,
      }) => {
        await page.setViewportSize(viewport);
        await openTool(page, mediaGenerationStub);
        const deletes = await stubDeletes(page);
        await attachVideo(page);
        if (viewport === VIEWPORT_PHONE) {
          await page
            .getByTestId('tool-pills')
            .getByRole('button', { name: /Settings/ })
            .click();
          await textField(page).fill(WATERMARK_TEXT);
          await page.keyboard.press('Escape');
          await waitForAnimations(page);
        } else {
          await textField(page).fill(WATERMARK_TEXT);
        }
        await run(page);
        const close = page.getByTestId('tool-output-close');

        deletes.failNext();
        await deleteOutput(page, STUB_ASSET_TITLE, /^Could not delete/);
        await expect(close).toBeVisible();
        await expect(page.getByTestId('video-watermark-result')).toBeVisible();
        await deleteOutput(page, EARLIER.title);
        await expect(outputs(page)).toHaveCount(1);
        await expect(close).toBeVisible();
        await expect(page.getByTestId('video-watermark-result')).toBeVisible();
        await expectFocusOn(page, moreButton(page, STUB_ASSET_TITLE));

        await deleteOutput(page, STUB_ASSET_TITLE);
        await expect(close).toHaveCount(0);
        await expect(outputs(page)).toHaveCount(0);
        await expect(page.getByTestId('video-watermark-result')).toHaveCount(0);
        await expectFocusOn(page, page.getByRole('heading', { name: 'Watermarked' }));
        await settleStage(page);
        await expect(page.getByTestId('tool-video')).toHaveAttribute('src', /^blob:/);
        expect(deletes.accepted()).toBe(2);
        await shot(page, `deleted-${viewport.width}`);
      });
    }

    test('@high deleting an earlier output that is open empties the stage', async ({
      page,
      mediaGenerationStub,
    }) => {
      await openTool(page, mediaGenerationStub);
      await stubDeletes(page);
      await page.getByRole('button', { name: `Open ${EARLIER.title}` }).click();
      await expect(page.getByTestId('tool-output-close')).toBeVisible();
      await deleteOutput(page, EARLIER.title);
      await expect(page.getByTestId('video-watermark-file-pick')).toBeVisible();
      await expect(page.getByTestId('tool-video')).toHaveCount(0);
      await expectFocusOn(page, page.getByRole('heading', { name: 'Watermarked' }));
    });
  });
});
