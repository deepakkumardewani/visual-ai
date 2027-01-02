import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { getCreditCost } from '@visual-ai/shared';
import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';

import { test as generationTest } from '../fixtures/generation';
import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { deleteMediaAsset, seedImageAsset } from '../support/mediaAssetSeed';
import { readCredits, setCredits } from '../support/proPerksSeed';

const test = mergeTests(qaTest, mediaTest, generationTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const RUN = randomUUID().slice(0, 8);
const USER_PROFILE_URL = /\/users\/user_/;
const WIDTH_DESKTOP = 1440;
const HEIGHT_DESKTOP = 900;
const WIDTH_PHONE = 375;
const HEIGHT_PHONE = 812;
const MIN_TAP_PX = 44;
const MAX_TAB_PRESSES = 80;
const SEEDED_CREDITS = 500;
const NO_CREDITS_USED = 'No credits were used.';
const VIDEO_LIMIT_COPY = 'Videos up to 2 minutes and 100 MB';
const NOT_FOUND_COPY = 'That file could not be found. Add one below instead.';
const ONE_PIXEL_WEBP = Buffer.from(
  'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA',
  'base64',
);
const IMAGE_TYPE_COPY = 'Choose a JPG, PNG or WEBP image.';
const SKETCH_GUIDANCE = 'Use the reference sketch as composition guide.';
const STUB_ASSET_TITLE = 'E2E stub asset';
const FIXTURE_ORIGIN_PATH = `${E2E_WEB_ORIGIN}/e2e-media`;
// Media tool costs are independent of the app's cost function: max(1, ceil(usd x 200 credits per USD)).
const IMAGE_WATERMARK_COST = 1; // 0.00019 USD
const VIDEO_WATERMARK_COST = 1; // 0.00045 USD
const AUTOCAPTION_BLOCK_COST = 11; // 0.055 USD per 30 s block
const NANO_BANANA_2_COST = getCreditCost('NANO_BANANA_2');
// Image models are priced from the shared registry, the same source the app reads.
const FLUX_KONTEXT_MAX_COST = getCreditCost('FLUX_KONTEXT_MAX');
const ASSET_DIR = path.join(__dirname, '..', 'fixtures', 'assets');
const SAMPLE_WEBP = path.join(ASSET_DIR, 'placeholder.webp');
const SAMPLE_MP4 = path.join(ASSET_DIR, 'placeholder.mp4');
const SAMPLE_WAV = path.join(ASSET_DIR, 'sample.wav');
// Evidence PNGs land in the repo-level agent_docs/qa tree (playwright runs from apps/web).
const shotPath = (name: string) => `../../agent_docs/qa/tools/${name}.png`;

interface ToolPage {
  name: string;
  path: string;
  heading: string;
  fileTestId: string;
  file: string;
  textTestId?: string;
  cost: number;
}

const IMAGE_WATERMARK: ToolPage = {
  name: 'image watermark',
  path: '/tools/image-watermark',
  heading: 'Image watermark',
  fileTestId: 'watermark-image',
  file: SAMPLE_WEBP,
  textTestId: 'watermark-text',
  cost: IMAGE_WATERMARK_COST,
};
const VIDEO_WATERMARK: ToolPage = {
  name: 'video watermark',
  path: '/tools/video-watermark',
  heading: 'Video watermark',
  fileTestId: 'video-watermark-file',
  file: SAMPLE_MP4,
  textTestId: 'video-watermark-text',
  cost: VIDEO_WATERMARK_COST,
};
const AUTOCAPTION: ToolPage = {
  name: 'autocaption',
  path: '/tools/autocaption',
  heading: 'Autocaption',
  fileTestId: 'autocaption-file',
  file: SAMPLE_MP4,
  cost: AUTOCAPTION_BLOCK_COST,
};
const MEDIA_TOOLS = [IMAGE_WATERMARK, VIDEO_WATERMARK, AUTOCAPTION];

async function openPath(page: Page, url: string, heading: string | RegExp) {
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto(url),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
}

async function openTool(page: Page, tool: ToolPage) {
  await openPath(page, tool.path, tool.heading);
  // The stage is rebuilt when the frame leaves `loading`, so nothing is touched before that.
  await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', /^(hero|split)$/);
}

const chipTotal = (page: Page) => page.getByTestId('credits-chip');
const generateButton = (page: Page) => page.getByTestId('studio-generate');
const resultCard = (page: Page) => page.getByTestId('result-card');
/** The image watermark's result, shown on its stage against the original. */
const comparison = (page: Page) => page.getByTestId('before-after');
/** Below 1024px a redesigned tool keeps its controls in a sheet behind this pill. */
const settingsPill = (page: Page) =>
  page.getByTestId('tool-pills').getByRole('button', { name: 'Settings' });
const errorState = (page: Page) => page.getByTestId('studio-error-state');

const watermarkText = () => `E2E ${RUN}`;

async function attachFile(page: Page, tool: ToolPage) {
  await page.getByTestId(`${tool.fileTestId}-input`).setInputFiles(tool.file);
  await expect(
    page
      .getByTestId(`${tool.fileTestId}-detail`)
      .or(page.getByTestId(`${tool.fileTestId}-thumb`))
      .or(page.getByTestId(`${tool.fileTestId}-remove`))
      .first(),
  ).toBeVisible();
}

/** Attaches the file, then the watermark text when the tool has one. */
async function fillTool(page: Page, tool: ToolPage) {
  await attachFile(page, tool);
  if (tool.textTestId) {
    const isInSheet = await settingsPill(page).isVisible();
    if (isInSheet) await settingsPill(page).click();
    await page.getByTestId(tool.textTestId).fill(watermarkText());
    if (isInSheet) await page.getByTestId('tool-settings-done').click();
  }
  await expect(generateButton(page)).toBeEnabled();
}

const DEFAULT_UPLOAD_SEC = 5;

/**
 * Answers the upload itself with a chosen duration. The paid POST that would use the id is
 * stubbed, so the stored file never matters, and the API's upload limit (30 per 10 minutes) is
 * kept for the few tests that exercise real storage.
 */
async function stubUploads(page: Page, durationSec: () => number = () => DEFAULT_UPLOAD_SEC) {
  const headers = {
    'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': '*',
  };
  await page.route('**/media/uploads**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (request.method() !== 'POST') return route.fallback();
    const isVideo = new URL(request.url()).searchParams.get('purpose') === 'tool-video';
    return route.fulfill({
      status: 201,
      headers,
      json: {
        uploadId: `e2e-upload-${RUN}`,
        ...(isVideo ? { durationSec: durationSec() } : {}),
      },
    });
  });
}

async function tabUntilFocused(page: Page, target: Locator) {
  for (let presses = 0; presses < MAX_TAB_PRESSES; presses += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`target not reachable by keyboard within ${MAX_TAB_PRESSES} Tab presses`);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
}

async function expectTapTargets(targets: Locator[]) {
  expect(targets.length).toBeGreaterThan(1);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height ?? 0, String(target)).toBeGreaterThanOrEqual(MIN_TAP_PX);
  }
}

/** R94: in both themes, no transport control touches the picture. */
async function expectControlsClearOfPreview(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(
      (isDark) => document.documentElement.classList.toggle('tw-dark', isDark),
      colorScheme === 'dark',
    );
    const preview = await page.getByTestId('tool-video-frame').last().boundingBox();
    if (!preview) throw new Error('the preview has no box');
    for (const id of ['stage-play', 'stage-scrubber', 'stage-time', 'stage-fullscreen']) {
      const control = await page.getByTestId(id).boundingBox();
      if (!control) throw new Error(`${id} has no box`);
      const isClear =
        control.y >= preview.y + preview.height ||
        control.y + control.height <= preview.y ||
        control.x >= preview.x + preview.width ||
        control.x + control.width <= preview.x;
      expect(isClear, `${id} overlaps the preview in ${colorScheme}`).toBe(true);
    }
  }
}

async function drawStroke(page: Page) {
  const canvas = page.getByTestId('sketch-canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('sketch canvas has no box');
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.6, {
    steps: 8,
  });
  await page.mouse.up();
}

async function stubReferenceUpload(page: Page) {
  await page.route('**/generate/reference-images**', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': '*',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({
      status: 200,
      headers,
      json: { urls: ['https://cdn.invalid/sketch.png'] },
    });
  });
}

test.describe('tools', () => {
  let originalBalance: Awaited<ReturnType<typeof readCredits>>;

  test.beforeAll(async () => {
    originalBalance = await readCredits(E2E_USER_ID);
    await setCredits(E2E_USER_ID, { credits: SEEDED_CREDITS, dailyCredits: 0 });
  });

  test.afterAll(async () => {
    await setCredits(E2E_USER_ID, originalBalance);
  });

  test('@critical image watermark runs and charges once', async ({
    page,
    mediaGenerationStub,
    snap,
  }) => {
    await openTool(page, IMAGE_WATERMARK);
    const before = await readCredits(E2E_USER_ID);
    const total = before.credits + before.dailyCredits;
    const remaining = total - IMAGE_WATERMARK_COST;
    await expect(chipTotal(page)).toContainText(String(total));
    await expect(page.getByTestId('watermark-image-pick')).toBeVisible();
    await expect(generateButton(page)).toBeDisabled();
    await expect(page.getByTestId('studio-reason')).toHaveText('Add an image first.');

    await attachFile(page, IMAGE_WATERMARK);
    await expect(page.getByTestId('studio-reason')).toHaveText('Enter the watermark text.');
    await page.getByTestId('watermark-text').fill(watermarkText());
    await expect(page.getByTestId('watermark-preview')).toContainText(watermarkText());
    await expect(generateButton(page)).toContainText(String(IMAGE_WATERMARK_COST));
    mediaGenerationStub.setVariant('slow', {
      credits: IMAGE_WATERMARK_COST,
      userCreditsRemaining: remaining,
    });

    const releaseProgress = mediaGenerationStub.holdProgress();
    const posted = page.waitForRequest((req) =>
      /\/generate\/tools\/image-watermark\/?$/.test(req.url()),
    );
    await generateButton(page).click();
    const body = (await posted).postDataJSON() as Record<string, unknown>;
    expect(body).toMatchObject({
      watermarkText: watermarkText(),
      position: 'bottom-right',
    });
    expect(body.uploadId).toEqual(expect.any(String));
    expect(JSON.stringify(body)).not.toMatch(/FULLJOURNEY|https?:|blob:/);

    await expect(page.getByTestId('job-progress')).toBeVisible();
    await expect(comparison(page)).toHaveCount(0);
    releaseProgress();
    // The finished file itself is on the stage, not the live preview of the mark.
    await expect(comparison(page)).toBeVisible();
    await expect(
      comparison(page).getByRole('img', { name: 'Your photo with the watermark' }),
    ).toHaveAttribute('src', `${FIXTURE_ORIGIN_PATH}/placeholder.webp`);
    await expect(page.getByTestId('watermark-mark')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
    await expect(chipTotal(page)).toContainText(String(remaining));

    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    // The stub answers the POST, so the real API never ran: the stored balance cannot have moved.
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await snap('image-watermark-success');
    await page.screenshot({ path: shotPath('image-watermark-success') });
  });

  test('@critical autocaption bills by 30 second block', async ({
    page,
    context,
    mediaGenerationStub,
    snap,
  }) => {
    let reported = 30;
    await stubUploads(page, () => reported);
    await openTool(page, AUTOCAPTION);
    const before = await readCredits(E2E_USER_ID);
    await expect(page.getByTestId('autocaption-file-pick')).toBeVisible();
    // Before a file is chosen the badge already shows the smallest real price.
    await expect(generateButton(page)).toContainText(String(AUTOCAPTION_BLOCK_COST));

    // 30 s is one block, 31 s starts a second, 120 s (the limit) is four.
    const expected = [
      { seconds: 30, length: '0:30', credits: AUTOCAPTION_BLOCK_COST },
      { seconds: 31, length: '0:31', credits: 2 * AUTOCAPTION_BLOCK_COST },
      { seconds: 120, length: '2:00', credits: 4 * AUTOCAPTION_BLOCK_COST },
    ];
    for (const { seconds, length, credits } of expected) {
      reported = seconds;
      await attachFile(page, AUTOCAPTION);
      await expect(page.getByTestId('autocaption-file-detail')).toContainText(length);
      await expect(generateButton(page)).toContainText(String(credits));
      await page.getByTestId('autocaption-file-remove').click();
      await expect(page.getByTestId('autocaption-file-detail')).toHaveCount(0);
      await expect(page.getByTestId('autocaption-file-pick')).toBeVisible();
    }

    reported = 31;
    await attachFile(page, AUTOCAPTION);
    await expect(generateButton(page)).toContainText(String(2 * AUTOCAPTION_BLOCK_COST));
    mediaGenerationStub.setVariant('success', {
      credits: 2 * AUTOCAPTION_BLOCK_COST,
    });
    const posted = page.waitForRequest((req) =>
      /\/generate\/tools\/autocaption\/?$/.test(req.url()),
    );
    await generateButton(page).click();
    const body = (await posted).postDataJSON() as Record<string, unknown>;
    // The billed duration comes from storage, never the client: no duration field travels.
    expect(body.uploadId).toEqual(expect.any(String));
    expect(Object.keys(body).filter((key) => /dur|sec|length|block/i.test(key))).toEqual([]);

    const caption = page.getByTestId('caption-result');
    await expect(caption).toBeVisible();
    // The finished file plays on the stage; the preview captions are gone from it.
    await expect(page.getByTestId('tool-video').last()).toHaveAttribute(
      'aria-label',
      STUB_ASSET_TITLE,
    );
    await expect(page.getByTestId('caption-overlay')).toHaveCount(0);
    const transcript = page.getByTestId('transcript-text');
    // Untrusted transcript text is shown as text: the tags are visible characters, not elements.
    await expect(transcript).toContainText('<b>bold</b> <img src=x onerror="window.__xss=1"> done');
    await expect(transcript.locator('b, img')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { __xss?: number }).__xss),
    ).toBeUndefined();

    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: E2E_WEB_ORIGIN,
    });
    await page.getByTestId('transcript-copy').click();
    await expect(page.getByTestId('transcript-copy')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      'Hello from the transcript.',
    );
    const download = page.waitForEvent('download');
    await page.getByTestId('transcript-download').click();
    expect((await download).suggestedFilename()).toBe('transcript.txt');

    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await snap('autocaption-success');
    await page.screenshot({ path: shotPath('autocaption-success') });
  });

  test.describe('insufficient credits', () => {
    // The browser logs the deliberate 402 as a failed resource load.
    test.use({ expectedConsoleErrors: [/status of 402|→ 402/] });

    test('@critical 402 and failure states for every tool', async ({
      page,
      mediaGenerationStub,
    }) => {
      await stubUploads(page);
      const before = await readCredits(E2E_USER_ID);
      const total = String(before.credits + before.dailyCredits);

      for (const tool of MEDIA_TOOLS) {
        await test.step(`${tool.name}: 402 opens the low-credits dialog and queues nothing`, async () => {
          await openTool(page, tool);
          await fillTool(page, tool);
          mediaGenerationStub.setVariant('insufficient', {
            required: tool.cost,
            available: 0,
          });
          const postsBefore = mediaGenerationStub.interceptedPosts().length;
          const acceptedBefore = mediaGenerationStub.acceptedRequestCount();
          await generateButton(page).click();

          const dialog = page.getByRole('dialog', { name: 'Low credits' });
          await expect(dialog).toBeVisible();
          await expect(dialog).toContainText(`${tool.cost} credit`);
          await expect(resultCard(page)).toHaveCount(0);
          expect(mediaGenerationStub.interceptedPosts()).toHaveLength(postsBefore + 1);
          expect(mediaGenerationStub.acceptedRequestCount()).toBe(acceptedBefore);
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
        });

        await test.step(`${tool.name}: failure says no credits were used`, async () => {
          await openTool(page, tool);
          await fillTool(page, tool);
          mediaGenerationStub.setVariant('failure');
          await generateButton(page).click();

          await expect(errorState(page)).toBeVisible();
          await expect(errorState(page)).toContainText(NO_CREDITS_USED);
          await expect(resultCard(page)).toHaveCount(0);
          await expect(chipTotal(page)).toContainText(total);
          await page.screenshot({
            path: shotPath(`failure-${tool.fileTestId}`),
          });
        });
      }
      expect(await readCredits(E2E_USER_ID)).toEqual(before);
    });

    // Kept separate on purpose: requesting generationStub and mediaGenerationStub in one test
    // makes the later /progress route win and the other tool's job never completes.
    test('@critical 402 and failure states for every tool: sketch', async ({
      page,
      generationStub,
    }) => {
      await test.step('sketch: too few credits opens the low-credits dialog and sends nothing', async () => {
        await setCredits(E2E_USER_ID, { credits: 0, dailyCredits: 0 });
        try {
          await openPath(page, '/tools/sketch', 'Sketch');
          await drawStroke(page);
          await page.getByTestId('sketch-prompt').fill(`e2e sketch ${RUN}`);
          await generateButton(page).click();
          await expect(page.getByRole('dialog', { name: 'Low credits' })).toBeVisible();
          expect(generationStub.generateRequestCount()).toBe(0);
          await expect(page.getByTestId('sketch-result')).toHaveCount(0);
          await page.screenshot({ path: shotPath('sketch-low-credits') });
        } finally {
          await setCredits(E2E_USER_ID, {
            credits: SEEDED_CREDITS,
            dailyCredits: 0,
          });
        }
      });

      await test.step('sketch: a failed job shows an error and nothing is charged', async () => {
        await openPath(page, '/tools/sketch', 'Sketch');
        await stubReferenceUpload(page);
        await drawStroke(page);
        await page.getByTestId('sketch-prompt').fill(`e2e sketch ${RUN}`);
        generationStub.setNextProgressError('The sketch could not be turned into an image.');
        await generateButton(page).click();
        await expect(errorState(page)).toContainText(
          'The sketch could not be turned into an image.',
        );
        await expect(errorState(page)).toContainText(NO_CREDITS_USED);
        await expect(page.getByTestId('sketch-result')).toHaveCount(0);
      });
      expect(await readCredits(E2E_USER_ID)).toEqual({
        credits: SEEDED_CREDITS,
        dailyCredits: 0,
      });
    });

    test('@critical sketch server 402 opens the low-credits dialog', async ({ page }) => {
      await openPath(page, '/tools/sketch', 'Sketch');
      await stubReferenceUpload(page);
      await page.route('**/generate/image', async (route) => {
        const headers = {
          'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': '*',
        };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        return route.fulfill({
          status: 402,
          headers,
          json: {
            code: 'INSUFFICIENT_CREDITS',
            required: NANO_BANANA_2_COST,
            available: 0,
          },
        });
      });
      await drawStroke(page);
      await page.getByTestId('sketch-prompt').fill(`e2e sketch ${RUN}`);
      await generateButton(page).click();
      await expect(page.getByRole('dialog', { name: 'Low credits' })).toBeVisible();
      await expect(page.getByTestId('sketch-result')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await page.unroute('**/generate/image');
    });
  });

  test('@high video preview is never covered by its controls', async ({
    page,
    mediaGenerationStub,
  }) => {
    mediaGenerationStub.setVariant('success', { credits: VIDEO_WATERMARK_COST });
    await stubUploads(page);
    await page.setViewportSize({ width: WIDTH_DESKTOP, height: HEIGHT_DESKTOP });
    await openTool(page, VIDEO_WATERMARK);
    await fillTool(page, VIDEO_WATERMARK);
    await expectControlsClearOfPreview(page);

    await generateButton(page).click();
    await expect(page.getByTestId('video-watermark-result')).toBeVisible();
    // The finished file carries its own mark, so nothing is drawn over it.
    await expect(page.getByTestId('video-watermark-mark')).toHaveCount(0);
    await expectControlsClearOfPreview(page);
  });

  test('@high over-limit video rejected with copy', async ({ page, mediaGenerationStub }) => {
    const OVER_LIMIT_SEC = 121;
    await stubUploads(page, () => OVER_LIMIT_SEC);
    const before = await readCredits(E2E_USER_ID);

    for (const tool of [VIDEO_WATERMARK, AUTOCAPTION]) {
      await openTool(page, tool);
      await page.getByTestId(`${tool.fileTestId}-input`).setInputFiles(tool.file);
      const error = page.getByTestId(`${tool.fileTestId}-error`);
      await expect(error).toBeVisible();
      await expect(error).toHaveText(VIDEO_LIMIT_COPY);
      await expect(page.getByTestId(`${tool.fileTestId}-detail`)).toHaveCount(0);
      await expect(generateButton(page)).toBeDisabled();
      await expect(page.getByTestId('studio-reason')).toHaveText(/Add a video first\./);
      await page.screenshot({
        path: shotPath(`over-limit-${tool.fileTestId}`),
      });
    }
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high other file types rejected with copy', async ({ page, mediaGenerationStub }) => {
    await openTool(page, IMAGE_WATERMARK);
    // The browser filter is bypassed on purpose: the app must still refuse the wrong type.
    await page.getByTestId('watermark-image-input').setInputFiles(SAMPLE_WAV);
    await expect(page.getByTestId('watermark-image-error')).toHaveText(IMAGE_TYPE_COPY);
    await expect(page.getByTestId('watermark-image-thumb')).toHaveCount(0);
    await expect(generateButton(page)).toBeDisabled();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high sketch generate uses the image cost', async ({ page, generationStub, snap }) => {
    await openPath(page, '/tools/sketch', 'Sketch');
    await stubReferenceUpload(page);
    const before = await readCredits(E2E_USER_ID);
    await expect(page.getByTestId('sketch-hint')).toContainText('A few lines is enough.');
    await expect(generateButton(page)).toBeDisabled();
    await expect(page.getByTestId('studio-reason')).toHaveText('Draw something first.');

    await drawStroke(page);
    await expect(page.getByTestId('studio-reason')).toHaveText('Describe the picture.');
    const prompt = `e2e tiny house ${RUN}`;
    await page.getByTestId('sketch-prompt').fill(prompt);
    await page.getByTestId('sketch-prompt-bar').getByTestId('pill-button').click();
    const model = page.getByTestId('sketch-model');
    await model.getByText('Flux Kontext Max').click();
    await expect(generateButton(page)).toContainText(String(FLUX_KONTEXT_MAX_COST));
    await model.getByText('Nano Banana 2').click();
    await expect(generateButton(page)).toContainText(String(NANO_BANANA_2_COST));
    await page.keyboard.press('Escape');
    await expect(model).toBeHidden();

    const posted = page.waitForRequest((req) => /\/generate\/image\/?$/.test(req.url()));
    await generateButton(page).click();
    const body = (await posted).postDataJSON() as Record<string, unknown>;
    expect(body).toMatchObject({
      modelName: 'Nano Banana 2',
      prompt: `${SKETCH_GUIDANCE} ${prompt}`,
      aspectRatio: '1:1',
      outputFormat: 'png',
      referenceImageUrls: ['https://cdn.invalid/sketch.png'],
    });
    // This model makes one picture at a time, so the count is left out.
    expect(body).not.toHaveProperty('numOfOutputs');
    const result = page.getByTestId('sketch-result');
    await expect(result).toBeVisible();
    await expect(result.getByAltText('Image generated from your sketch')).toBeVisible();
    expect(generationStub.generateRequestCount()).toBe(1);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await snap('sketch-success');
    await page.screenshot({ path: shotPath('sketch-success') });
  });

  test('@high handoff preloads the target', async ({ page, mediaGenerationStub }) => {
    const asset = await seedImageAsset({
      userId: E2E_USER_ID,
      token: `tools-handoff-${randomUUID().slice(0, 8)}`,
      url: `${FIXTURE_ORIGIN_PATH}/placeholder.webp`,
    });
    try {
      await openPath(page, `${IMAGE_WATERMARK.path}?asset=${asset.id}`, 'Image watermark');
      await expect(page.getByTestId('watermark-image-thumb')).toBeVisible();
      await expect(page).not.toHaveURL(/asset=/);
      await expect(errorState(page)).toHaveCount(0);
      // The loaded image only needs the text now.
      await expect(page.getByTestId('studio-reason')).toHaveText('Enter the watermark text.');
      await page.screenshot({ path: shotPath('handoff-image-watermark') });

      // The Video page opens as the first-run hero until the account has a video.
      await openPath(page, `/video?asset=${asset.id}`, /^(Video|Set up the first shot\.)$/);
      await expect(page.getByTestId('video-image-thumb')).toBeVisible();
      await expect(page).not.toHaveURL(/asset=/);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    } finally {
      await deleteMediaAsset(asset.id);
    }
  });

  test('@high saved image appears in History with Download', async ({ page }) => {
    const asset = await seedImageAsset({
      userId: E2E_USER_ID,
      token: `tools-history-${randomUUID().slice(0, 8)}`,
      url: `${FIXTURE_ORIGIN_PATH}/placeholder.webp`,
    });
    try {
      // The handoff reads the asset's bytes back and re-uploads them; both ends are stubbed.
      await page.route('**/e2e-media/placeholder.webp', (route) =>
        route.fulfill({ contentType: 'image/webp', body: ONE_PIXEL_WEBP }),
      );
      await stubUploads(page);
      await page.goto('/assets');
      await clerk.loaded({ page });
      const item = page.getByTestId('visual-grid-print').filter({
        has: page.getByRole('button', { name: `Open ${asset.title}`, exact: true }),
      });
      await expect(item).toBeVisible();
      await item.hover();
      await item.getByTestId('visual-grid-more').click();

      const download = page.waitForEvent('download');
      await page.getByTestId('row-menu-download').click();
      expect((await download).url()).toContain(`${FIXTURE_ORIGIN_PATH}/placeholder.webp`);

      await item.hover();
      await item.getByTestId('visual-grid-more').click();
      const handoff = page.getByTestId('row-menu-handoff:tools-image-watermark');
      await expect(handoff).toContainText('Use in Image watermark');
      await page.screenshot({ path: shotPath('history-image') });
      await handoff.click();
      await expect(page.getByTestId('watermark-image-thumb')).toBeVisible();
    } finally {
      await deleteMediaAsset(asset.id);
    }
  });

  test.describe('not found', () => {
    // The browser logs the deliberate 404 as a failed resource load.
    test.use({ expectedConsoleErrors: [/status of 404|→ 404/] });

    test("@high another user's asset shows not-found", async ({ page, mediaGenerationStub }) => {
      const asset = await seedImageAsset({
        userId: `e2e-other-user-${RUN}`,
        token: `tools-foreign-${randomUUID().slice(0, 8)}`,
        url: `${FIXTURE_ORIGIN_PATH}/placeholder.webp`,
      });
      try {
        await openPath(page, `${IMAGE_WATERMARK.path}?asset=${asset.id}`, 'Image watermark');
        const alert = errorState(page);
        await expect(alert).toBeVisible();
        await expect(alert).toContainText(NOT_FOUND_COPY);
        await expect(page.getByTestId('watermark-image-thumb')).toHaveCount(0);
        await expect(page.getByTestId('watermark-image-pick')).toBeVisible();
        await expect(page).not.toHaveURL(/asset=/);
        await page.screenshot({ path: shotPath('handoff-not-found') });

        await page.getByTestId('studio-error-action').click();
        await expect(alert).toHaveCount(0);
        expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
      } finally {
        await deleteMediaAsset(asset.id);
      }
    });
  });

  test('@medium keyboard-only flows', async ({ page, mediaGenerationStub }) => {
    const before = await readCredits(E2E_USER_ID);
    mediaGenerationStub.setVariant('success', {
      credits: IMAGE_WATERMARK_COST,
    });
    await stubUploads(page);
    await openTool(page, IMAGE_WATERMARK);

    const pick = page.getByTestId('watermark-image-pick');
    await tabUntilFocused(page, pick);
    await expect(pick).toHaveCSS('outline-style', 'solid');
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    await (await chooser).setFiles(SAMPLE_WEBP);
    await expect(page.getByTestId('watermark-image-thumb')).toBeVisible();

    const text = page.getByTestId('watermark-text');
    await tabUntilFocused(page, text);
    await expect(text).toHaveCSS('outline-style', 'solid');
    await page.keyboard.type(watermarkText());
    await expect(text).toHaveValue(watermarkText());

    // One tab stop for the nine positions; the arrow keys move the choice.
    const bottomRight = page.getByRole('radio', { name: 'bottom right' });
    await tabUntilFocused(page, bottomRight);
    await expect(bottomRight).toHaveCSS('outline-style', 'solid');
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft'])
      await page.keyboard.press(key);
    const topLeft = page.getByRole('radio', { name: 'top left' });
    await expect(topLeft).toBeFocused();
    await expect(topLeft).toHaveAttribute('aria-checked', 'true');

    const generate = generateButton(page);
    await tabUntilFocused(page, generate);
    // Disabled until the photo has uploaded; the keys above are faster than that.
    await expect(generate).not.toHaveAttribute('aria-disabled', 'true');
    const posted = page.waitForRequest((req) =>
      /\/generate\/tools\/image-watermark\/?$/.test(req.url()),
    );
    await page.keyboard.press('Enter');
    expect(((await posted).postDataJSON() as Record<string, unknown>).position).toBe('top-left');
    // The before and after divider is keyboard operable too.
    const divider = comparison(page).getByRole('slider');
    await expect(divider).toBeVisible();
    await tabUntilFocused(page, divider);
    const start = await divider.getAttribute('aria-valuenow');
    await page.keyboard.press('ArrowLeft');
    await expect(divider).not.toHaveAttribute('aria-valuenow', String(start));

    // Sketch toolbar: the tool radios work with arrow keys.
    await openPath(page, '/tools/sketch', 'Sketch');
    const brush = page.getByTestId('sketch-tool-brush');
    await brush.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('sketch-tool-eraser')).toBeChecked();
    const prompt = page.getByTestId('sketch-prompt');
    await tabUntilFocused(page, prompt);
    await expect(prompt).toHaveCSS('outline-style', 'solid');

    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@medium 375px layout', async ({ page, mediaGenerationStub }) => {
    mediaGenerationStub.setVariant('success', {
      credits: IMAGE_WATERMARK_COST,
    });
    await stubUploads(page);
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });

    await openTool(page, IMAGE_WATERMARK);
    await fillTool(page, IMAGE_WATERMARK);
    await expectNoHorizontalScroll(page);
    await expect(page.getByTestId('watermark-form')).toHaveCount(0);
    await expectTapTargets([generateButton(page), page.getByTestId('tool-view-before')]);
    await page.screenshot({ path: shotPath('mobile-375-image-watermark') });
    await settingsPill(page).click();
    await expect(page.getByTestId('watermark-form')).toBeVisible();
    await expectTapTargets([
      page.getByTestId('watermark-text'),
      page.getByTestId('watermark-scale'),
      page.getByTestId('watermark-opacity'),
      ...(await page
        .getByRole('radiogroup', { name: 'Watermark position' })
        .getByRole('radio')
        .all()),
    ]);
    await page.screenshot({ path: shotPath('mobile-375-image-watermark-settings') });
    await page.getByTestId('tool-settings-done').click();
    await generateButton(page).click();
    await expect(comparison(page)).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.screenshot({
      path: shotPath('mobile-375-image-watermark-result'),
    });

    await openTool(page, VIDEO_WATERMARK);
    await fillTool(page, VIDEO_WATERMARK);
    await expectNoHorizontalScroll(page);
    await expect(page.getByTestId('video-watermark-text')).toHaveCount(0);
    await expectTapTargets([
      generateButton(page),
      page.getByTestId('stage-play'),
      page.getByTestId('video-watermark-file-remove'),
    ]);
    await page.screenshot({ path: shotPath('mobile-375-video-watermark') });
    await settingsPill(page).click();
    await expectTapTargets([
      page.getByTestId('video-watermark-text'),
      page.getByTestId('video-watermark-size'),
    ]);
    await page.screenshot({ path: shotPath('mobile-375-video-watermark-settings') });
    await page.getByTestId('tool-settings-done').click();

    await openTool(page, AUTOCAPTION);
    await attachFile(page, AUTOCAPTION);
    await expectNoHorizontalScroll(page);
    await expectTapTargets([generateButton(page), page.getByTestId('autocaption-file-remove')]);
    await generateButton(page).click();
    await expect(page.getByTestId('caption-result')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectTapTargets([
      page.getByTestId('transcript-copy'),
      page.getByTestId('transcript-download'),
    ]);
    await page.screenshot({ path: shotPath('mobile-375-autocaption-result') });

    await openPath(page, '/tools/sketch', 'Sketch');
    await drawStroke(page);
    await expectNoHorizontalScroll(page);
    await expectTapTargets([
      generateButton(page),
      page.getByTestId('sketch-undo'),
      page.getByTestId('sketch-clear'),
      page.getByTestId('sketch-prompt'),
      page.getByTestId('sketch-mobile-bar').getByTestId('pill-button'),
    ]);
    await page.screenshot({ path: shotPath('mobile-375-sketch') });
  });

  test('@medium 375px sketch brush sizes are full-height tap targets', async ({ page }) => {
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });
    await openPath(page, '/tools/sketch', 'Sketch');
    await expectTapTargets([
      page.locator('label', { has: page.getByTestId('sketch-size-medium') }),
      page.getByTestId('sketch-undo'),
    ]);
  });
});
