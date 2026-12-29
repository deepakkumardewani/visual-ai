import { randomUUID } from 'node:crypto';
import path from 'node:path';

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
import { waitForAnimations } from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-tool-image-watermark';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const USER_PROFILE_URL = /\/users\/user_/;
const POST_URL = /\/generate\/tools\/image-watermark\/?$/;
const SAMPLE_WEBP = path.join(__dirname, '..', 'fixtures', 'assets', 'placeholder.webp');
const PLACEHOLDER_URL = `${E2E_WEB_ORIGIN}/e2e-media/placeholder.webp`;
/** Each upload gets its own id, so a request shows which photo it was sent for. */
const uploadIdOf = (upload: number) => `e2e-upload-${RUN}-${upload}`;
const SHORT_TEXT = 'AB';
const WATERMARK_TEXT = `E2E ${RUN}`;

// Independent literals from the spec (R35, R95), the price list and the shared limits.
const COST_CREDITS = 1;
const TYPE_COPY = 'Choose a JPG, PNG or WEBP image.';
const SIZE_COPY = 'Image must be 5 MB or smaller.';
const LIMITS_COPY = 'JPG, PNG or WEBP, up to 5 MB';
const OVER_LIMIT_BYTES = 5 * 1024 * 1024 + 1;
const NO_CREDITS_USED = 'No credits were used.';
/** Gap between the photo's edge and a corner anchor, as a share of the photo. */
const EDGE_INSET = { x: 0.04, y: 0.06 };
/** Size 0.4 against the default 0.18. */
const SIZE_GROWTH = 2.22;

function watermarkAsset(name: string, feature: FeatureType): MediaAssetDto {
  return {
    id: `e2e-${name}-${RUN}`,
    type: 'image',
    feature,
    modelKey: 'IMAGE_WATERMARK',
    title: `${name} ${RUN}`,
    url: PLACEHOLDER_URL,
    creditsCharged: COST_CREDITS,
    saved: true,
    createdAt: '2026-01-05T09:00:00.000Z',
  };
}

const EARLIER = watermarkAsset('earlier-watermark', FeatureType.WATERMARK_IMAGE);
const OTHER_FEATURE = watermarkAsset('other-feature', FeatureType.WATERMARK_VIDEO);
const STUB_ASSET_TITLE = 'E2E stub asset';

const generate = (page: Page) => page.getByTestId('studio-generate');
const mark = (page: Page) => page.getByTestId('watermark-mark');
const markText = (page: Page) => page.getByTestId('watermark-mark-text');
const preview = (page: Page) => page.getByTestId('watermark-preview');
const reason = (page: Page) => page.getByTestId('studio-reason');
const outputs = (page: Page) => page.getByTestId('tool-output');
const stage = (page: Page) => page.getByRole('group', { name: 'Image watermark stage' });

const JSON_HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
};

/**
 * Answers the upload itself: the paid POST that would use the id is stubbed, so no file needs to be
 * stored, and repeats stay clear of the API's upload rate limit.
 */
async function stubUploads(page: Page) {
  const posts: string[] = [];
  const headers = {
    'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': '*',
  };
  await page.route('**/media/uploads**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (request.method() !== 'POST') return route.fallback();
    posts.push(request.url());
    return route.fulfill({
      status: 201,
      headers,
      json: { uploadId: uploadIdOf(posts.length) },
    });
  });
  return { posts: () => [...posts] };
}

/** Opens the tool with a stubbed library and waits until the layout has stopped changing. */
async function openTool(
  page: Page,
  stub: MediaGenerationStub,
  library: MediaAssetDto[] = [EARLIER, OTHER_FEATURE],
) {
  await stub.stubLibrary(library);
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/tools/image-watermark'),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByRole('heading', { name: 'Image watermark', level: 1 })).toBeVisible();
  // The stage is rebuilt when the frame leaves `loading`, so nothing is touched before that.
  await expect(page.getByTestId('studio-frame')).toHaveAttribute(
    'data-state',
    library.length ? 'split' : 'hero',
  );
}

async function attachPhoto(page: Page) {
  await page.getByTestId('watermark-image-input').setInputFiles(SAMPLE_WEBP);
  await expect(reason(page)).toHaveText('Enter the watermark text.');
  // The upload card fades out over the bottom of the stage, and would take the mark's pointer.
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Your photo: placeholder.webp' })).toBeVisible();
  await expect(page.getByTestId('watermark-image-thumb')).toBeVisible();
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no box for ${String(locator)}`);
  return box;
}

const fontSizeOf = (locator: Locator) =>
  locator.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));

/** How far the mark's top left corner is from the photo's, as shares of the photo. */
async function markInset(page: Page) {
  const photo = await boxOf(preview(page));
  const box = await boxOf(mark(page));
  return {
    x: (box.x - photo.x) / photo.width,
    y: (box.y - photo.y) / photo.height,
  };
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });

test.describe('redesign: image watermark', () => {
  test.use({ viewport: VIEWPORT_DESKTOP });

  test('@critical upload, generate (mocked) and output appears in the pane', async ({
    page,
    mediaGenerationStub,
  }) => {
    const uploads = await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await expect(outputs(page)).toHaveCount(1);
    await expect(page.getByRole('button', { name: `Open ${EARLIER.title}` })).toBeVisible();

    await attachPhoto(page);
    expect(uploads.posts()).toHaveLength(1);
    await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
    await page.getByRole('radio', { name: 'top right' }).click();
    await page.getByTestId('watermark-scale').fill('0.4');
    await page.getByTestId('watermark-opacity').fill('0.3');
    await expect(generate(page)).toContainText(String(COST_CREDITS));

    const posted = page.waitForRequest(
      (req) => POST_URL.test(req.url()) && req.method() === 'POST',
    );
    await generate(page).click();
    expect((await posted).postDataJSON()).toMatchObject({
      uploadId: uploadIdOf(1),
      watermarkText: WATERMARK_TEXT,
      position: 'top-right',
      scale: 0.4,
      opacity: 0.3,
    });

    const comparison = page.getByTestId('before-after');
    await expect(
      comparison.getByRole('img', { name: 'Your photo with the watermark' }),
    ).toHaveAttribute('src', PLACEHOLDER_URL);
    await expect(page.getByRole('radio', { name: 'Result' })).toBeChecked();
    await expect(page.getByTestId('before-after-knob')).toBeVisible();
    // Both pictures have loaded and the finished one has faded in over the original.
    for (const name of ['Your photo', 'Your photo with the watermark']) {
      const picture = comparison.getByRole('img', { name, exact: true });
      await expect
        .poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
    await expect(comparison.getByTestId('before-after-after')).toHaveCSS('opacity', '1');
    await expect(mark(page)).toHaveCount(0);
    await expect(outputs(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: `Open ${STUB_ASSET_TITLE}` })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(mediaGenerationStub.interceptedPosts()).toEqual([
      expect.stringMatching(/^POST .*\/generate\/tools\/image-watermark\/?$/),
    ]);
    await shot(page, 'success');
  });

  test('@high live preview follows controls and drag snaps to an anchor', async ({
    page,
    mediaGenerationStub,
  }) => {
    await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await attachPhoto(page);
    await expect(mark(page)).toHaveCount(0);

    await page.getByTestId('watermark-text').fill(SHORT_TEXT);
    await expect(markText(page)).toHaveText(SHORT_TEXT);
    await expect(mark(page)).toHaveAttribute('data-position', 'bottom-right');
    const defaultSize = await fontSizeOf(markText(page));
    expect(defaultSize).toBeGreaterThan(0);
    await page.getByTestId('watermark-scale').fill('0.4');
    await expect
      .poll(async () => (await fontSizeOf(markText(page))) / defaultSize)
      .toBeCloseTo(SIZE_GROWTH, 1);
    await page.getByTestId('watermark-opacity').fill('0.3');
    await expect(markText(page)).toHaveCSS('opacity', '0.3');

    await page.getByRole('radio', { name: 'Before' }).click();
    await expect(mark(page)).toHaveCount(0);
    await page.getByRole('radio', { name: 'Edit', exact: true }).click();
    await expect(mark(page)).toBeVisible();

    const photo = await boxOf(preview(page));
    const start = await boxOf(mark(page));
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    // Near the corner but not on the anchor, so only snapping can put it there.
    await page.mouse.move(photo.x + photo.width * 0.22, photo.y + photo.height * 0.22, {
      steps: 8,
    });
    await expect(page.getByText('Snaps to top left')).toBeVisible();
    await shot(page, 'dragging');
    await page.mouse.up();

    await expect(mark(page)).toHaveAttribute('data-position', 'top-left');
    await expect(page.getByRole('radio', { name: 'top left' })).toBeChecked();
    await expect(page.getByText('Drag to place')).toBeVisible();
    await expect.poll(async () => (await markInset(page)).x).toBeCloseTo(EDGE_INSET.x, 2);
    await expect.poll(async () => (await markInset(page)).y).toBeCloseTo(EDGE_INSET.y, 2);
    await shot(page, 'snapped');
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high 375 shows the pill bar and Settings opens the bottom sheet with no inline inspector', async ({
    page,
    mediaGenerationStub,
  }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await attachPhoto(page);

    const pills = page.getByTestId('tool-pills');
    await expect(pills.getByRole('button', { name: /^Text/ })).toContainText('Add text');
    await expect(pills.getByRole('button', { name: /^Position/ })).toContainText('Bottom right');
    await expect(pills.getByRole('button', { name: /Settings/ })).toBeVisible();
    await expect(generate(page)).toContainText('Watermark');
    await expect(generate(page)).toContainText(String(COST_CREDITS));
    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await expect(page.getByTestId('watermark-form')).toHaveCount(0);
    await shot(page, 'mobile-375');

    await pills.getByRole('button', { name: /Settings/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Watermark' });
    await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
    await expect(sheet.getByTestId('watermark-form')).toBeVisible();
    await expect(page.getByTestId('watermark-form')).toHaveCount(1);
    await expect(sheet.getByTestId('watermark-text')).toBeVisible();
    await expect(
      sheet.getByRole('radiogroup', { name: 'Watermark position' }).getByRole('radio'),
    ).toHaveCount(9);
    await expect(sheet.getByTestId('watermark-scale')).toBeVisible();
    await expect(sheet.getByTestId('watermark-opacity')).toBeVisible();
    await sheet.getByTestId('watermark-text').fill(SHORT_TEXT);
    await shot(page, 'mobile-375-settings');

    await sheet.getByTestId('tool-settings-done').click();
    await expect(page.getByTestId('bottom-sheet')).toHaveCount(0);
    await expect(pills.getByRole('button', { name: /^Text/ })).toContainText(SHORT_TEXT);
    await expect(markText(page)).toHaveText(SHORT_TEXT);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high file validation copy unchanged', async ({ page, mediaGenerationStub }) => {
    const uploads = await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await expect(page.getByTestId('watermark-image')).toContainText(LIMITS_COPY);
    const input = page.getByTestId('watermark-image-input');
    const error = page.getByTestId('watermark-image-error');

    const rejected = [
      {
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('notes'),
        copy: TYPE_COPY,
      },
      {
        name: 'huge.png',
        mimeType: 'image/png',
        buffer: Buffer.alloc(OVER_LIMIT_BYTES),
        copy: SIZE_COPY,
      },
    ];
    expect(rejected).toHaveLength(2);
    for (const { copy, ...file } of rejected) {
      await input.setInputFiles(file);
      await expect(error).toHaveText(copy);
      await expect(reason(page)).toHaveText('Add an image first.');
      await expect(page.getByTestId('watermark-image-thumb')).toHaveCount(0);
      await expect(generate(page)).toBeDisabled();
    }
    await shot(page, 'validation');
    expect(uploads.posts()).toHaveLength(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high a failed run says no credits were used and keeps the photo and text', async ({
    page,
    mediaGenerationStub,
  }) => {
    mediaGenerationStub.setVariant('failure');
    await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await attachPhoto(page);
    await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
    await generate(page).click();

    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toContainText('The watermark couldn’t be applied.');
    await expect(failure).toContainText(NO_CREDITS_USED);
    await expect(outputs(page)).toHaveCount(1);
    await shot(page, 'error');

    await failure.getByRole('button', { name: 'Edit watermark' }).click();
    await expect(failure).toHaveCount(0);
    await expect(markText(page)).toHaveText(WATERMARK_TEXT);
    await expect(page.getByTestId('watermark-text')).toBeFocused();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  });

  test('@critical running again after a failed run sends what is on screen, not the failed request', async ({
    page,
    mediaGenerationStub,
  }) => {
    const newText = `New ${RUN}`;
    const sent: Record<string, unknown>[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && POST_URL.test(req.url())) sent.push(req.postDataJSON());
    });
    mediaGenerationStub.setVariant('failure');
    const uploads = await stubUploads(page);
    await openTool(page, mediaGenerationStub);
    await attachPhoto(page);
    const text = page.getByTestId('watermark-text');
    await text.fill(WATERMARK_TEXT);
    await generate(page).click();
    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toBeVisible();

    // Nothing changed: the card stays, and its button runs the same inputs.
    await failure.getByTestId('studio-error-action').click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(failure).toContainText(NO_CREDITS_USED);
    const { jobId: firstJob, ...first } = sent[0]!;
    const { jobId: secondJob, ...second } = sent[1]!;
    expect(first).toMatchObject({
      uploadId: uploadIdOf(1),
      watermarkText: WATERMARK_TEXT,
    });
    expect(second).toEqual(first);
    expect(secondJob).not.toBe(firstJob);

    // An edit takes the outdated card away without taking the field from under the cursor.
    await text.fill(newText);
    await expect(failure).toHaveCount(0);
    await expect(text).toBeFocused();
    await page.getByRole('radio', { name: 'Top left' }).click();

    const file = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(new File(['new photo'], 'second.png', { type: 'image/png' }));
      return data;
    });
    await page.getByTestId('watermark-image-thumb').dispatchEvent('drop', { dataTransfer: file });
    await expect(page.getByRole('img', { name: 'Your photo: second.png' })).toBeAttached();
    await expect.poll(() => uploads.posts().length).toBe(2);

    mediaGenerationStub.setVariant('success');
    await expect(generate(page)).toBeEnabled();
    await generate(page).click();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]).toMatchObject({
      uploadId: uploadIdOf(2),
      watermarkText: newText,
      position: 'top-left',
    });
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(3);
  });

  test('@medium first run shows the drop zone with the action blocked', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub, []);
    await expect(page.getByTestId('watermark-image-pick')).toBeVisible();
    await expect(generate(page)).toBeDisabled();
    await expect(reason(page)).toHaveText('Add an image first.');
    await expect(outputs(page)).toHaveCount(0);
  });

  for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
    test(`@high keyboard focus stays on the stage through a first run that fails, at ${viewport.width}`, async ({
      page,
      mediaGenerationStub,
    }) => {
      await page.setViewportSize(viewport);
      mediaGenerationStub.setVariant('failure');
      await stubUploads(page);
      await openTool(page, mediaGenerationStub, []);
      await attachPhoto(page);
      if (viewport === VIEWPORT_PHONE) {
        await page
          .getByTestId('tool-pills')
          .getByRole('button', { name: /Settings/ })
          .click();
        const sheet = page.getByRole('dialog', { name: 'Watermark' });
        await sheet.getByTestId('watermark-text').fill(WATERMARK_TEXT);
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
      } else {
        await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
      }
      const release = mediaGenerationStub.holdProgress();
      await generate(page).focus();
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
      await expect(stage(page)).toBeFocused();
      await shot(page, `focus-first-run-${viewport.width}`);

      release();
      await expect(page.getByTestId('studio-error-state')).toBeVisible();
      await expect(stage(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByTestId('studio-error-action')).toBeFocused();
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    });
  }

  test('@high dismissing a notice moves keyboard focus to the stage', async ({
    page,
    mediaGenerationStub,
  }) => {
    await stubUploads(page);
    await openTool(page, mediaGenerationStub);

    // A file of the wrong kind cannot be handed over, so the page says it was not found.
    const wrongKind = { ...OTHER_FEATURE, type: 'video' as const };
    await page.route(`**/media/assets/${wrongKind.id}`, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ headers: JSON_HEADERS, json: wrongKind })
        : route.fallback(),
    );
    await page.goto(`/tools/image-watermark?asset=${wrongKind.id}`);
    await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
    await expect(page.getByText('That file could not be found.')).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('That file could not be found.')).toHaveCount(0);
    await expect(page.getByTestId('watermark-image-pick')).toBeFocused();

    const unsaved = {
      ...EARLIER,
      id: `unsaved-${RUN}`,
      url: PLACEHOLDER_URL,
      saved: false,
    };
    await page.route(/\/progress\?jobId=/, (route) =>
      route.fulfill({
        headers: { ...JSON_HEADERS, 'Content-Type': 'text/event-stream' },
        body: `data: ${JSON.stringify({ status: 'completed', asset: unsaved, assetId: unsaved.id, credits: COST_CREDITS, userCreditsRemaining: null })}\n\n`,
      }),
    );
    await attachPhoto(page);
    await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
    await generate(page).click();
    const dismiss = page.getByTestId('unsaved-dismiss');
    await expect(dismiss).toBeVisible();
    await dismiss.press('Enter');
    await page.getByTestId('unsaved-discard-confirm').press('Enter');
    await expect(dismiss).toHaveCount(0);
    await expect(stage(page)).toBeFocused();
    await shot(page, 'focus-notice-dismissed');
  });

  for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
    test(`@high Download on the result toast gives keyboard focus back, at ${viewport.width}`, async ({
      page,
      mediaGenerationStub,
    }) => {
      const isPhone = viewport === VIEWPORT_PHONE;
      await page.setViewportSize(viewport);
      await stubUploads(page);
      await openTool(page, mediaGenerationStub);
      await attachPhoto(page);
      if (isPhone)
        await page
          .getByTestId('tool-pills')
          .getByRole('button', { name: /Settings/ })
          .click();
      await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
      if (isPhone) await page.keyboard.press('Escape');
      await generate(page).focus();
      await page.keyboard.press('Enter');

      const download = page.getByRole('status').getByRole('button', { name: 'Download' });
      await expect(download).toBeVisible();
      // Generate, or the new output once it has arrived in the pane.
      const origin = await page.evaluateHandle(() => document.activeElement);
      expect(await origin.evaluate((el) => el?.tagName)).toBe('BUTTON');
      await download.focus();
      await expect(download).toBeFocused();
      await shot(page, `focus-toast-${viewport.width}`);
      await page.keyboard.press('Enter');
      await expect(download).toHaveCount(0);
      expect(await origin.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    });
  }

  test('@high closing a sheet opened before the page finished loading returns focus to its pill', async ({
    page,
    mediaGenerationStub,
  }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await openTool(page, mediaGenerationStub, []);
    let finishLoading = () => {};
    const libraryHeld = new Promise<void>((resolve) => {
      finishLoading = resolve;
    });
    await page.route(/\/media\/assets(\?.*)?$/, async (route) => {
      if (route.request().method() === 'GET') await libraryHeld;
      return route.fallback();
    });
    await page.reload();
    const frame = page.getByTestId('studio-frame');
    const settings = page.getByTestId('tool-pills').getByRole('button', { name: /Settings/ });
    await settings.focus();
    await page.keyboard.press('Enter');
    const done = page.getByTestId('tool-settings-done');
    await expect(done).toBeVisible();
    await expect(frame).toHaveAttribute('data-state', 'loading');

    // The pill that opened the sheet is rebuilt here, behind it.
    finishLoading();
    await expect(frame).toHaveAttribute('data-state', 'hero');
    await done.focus();
    await page.keyboard.press('Enter');
    await expect(done).toHaveCount(0);
    await expect(page.getByTestId('tool-pills').locator('button:focus')).toHaveCount(1);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test.describe('a refused download', () => {
    test.use({ expectedConsoleErrors: REFUSED_DOWNLOAD_ERRORS });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high says so and can be tried again, at ${viewport.width}`, async ({
        page,
        mediaGenerationStub,
      }) => {
        await page.setViewportSize(viewport);
        await stubUploads(page);
        await openTool(page, mediaGenerationStub);
        await attachPhoto(page);
        if (viewport === VIEWPORT_PHONE) {
          await page
            .getByTestId('tool-pills')
            .getByRole('button', { name: /Settings/ })
            .click();
        }
        await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
        if (viewport === VIEWPORT_PHONE) await page.keyboard.press('Escape');
        const downloads = await stubDownloads(page);
        await generate(page).click();
        await expectRefusedDownloadRetries(page, downloads, {
          button: page.getByRole('status').getByRole('button', { name: 'Download' }),
          fileName: /^image-\d+\.\w+$/,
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
        await stubUploads(page);
        await openTool(page, mediaGenerationStub);
        await attachPhoto(page);
        if (viewport === VIEWPORT_PHONE) {
          await page
            .getByTestId('tool-pills')
            .getByRole('button', { name: /Settings/ })
            .click();
        }
        await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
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
          noun: 'image',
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
        await stubUploads(page);
        await openTool(page, mediaGenerationStub, [EARLIER]);
        const deletes = await stubDeletes(page);
        await attachPhoto(page);
        const pills = page.getByTestId('tool-pills');
        if (viewport === VIEWPORT_PHONE) {
          await pills.getByRole('button', { name: /Text/ }).click();
          await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
          await page.keyboard.press('Escape');
        } else {
          await page.getByTestId('watermark-text').fill(WATERMARK_TEXT);
        }
        await generate(page).click();
        const comparison = page.getByTestId('before-after');
        await expect(comparison).toBeVisible();

        deletes.failNext();
        await deleteOutput(page, STUB_ASSET_TITLE, /^Could not delete/);
        await expect(comparison).toBeVisible();
        await deleteOutput(page, EARLIER.title);
        await expect(outputs(page)).toHaveCount(1);
        await expect(comparison).toBeVisible();
        await expectFocusOn(page, moreButton(page, STUB_ASSET_TITLE));

        await deleteOutput(page, STUB_ASSET_TITLE);
        await expect(comparison).toHaveCount(0);
        await expect(mark(page)).toBeVisible();
        await expect(page.getByRole('radio', { name: 'Edit' })).toBeChecked();
        await expect(page.getByRole('radio', { name: 'Result' })).toHaveCount(0);
        await expect(outputs(page)).toHaveCount(0);
        await expectFocusOn(page, page.getByRole('heading', { name: 'Watermarked' }));
        expect(deletes.accepted()).toBe(2);
        await shot(page, `deleted-${viewport.width}`);
      });
    }

    test('@high deleting an earlier output that is open empties the stage', async ({
      page,
      mediaGenerationStub,
    }) => {
      await openTool(page, mediaGenerationStub, [EARLIER]);
      await stubDeletes(page);
      await page.getByRole('button', { name: `Open ${EARLIER.title}` }).click();
      await expect(page.getByTestId('tool-output-view')).toBeVisible();
      await deleteOutput(page, EARLIER.title);
      await expect(page.getByTestId('tool-output-view')).toHaveCount(0);
      await expect(page.getByTestId('watermark-image-pick')).toBeVisible();
      await expectFocusOn(page, page.getByRole('heading', { name: 'Watermarked' }));
    });
  });
});
