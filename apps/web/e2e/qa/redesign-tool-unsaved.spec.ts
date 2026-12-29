/** An unsaved result is the only copy the user has: nothing but a confirmed discard may drop it. */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest, type MediaGenerationStub } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { expectFocusOn, moreButton } from '../support/deleteOutput';
import {
  expectDiscardDialogUsesBodyFont,
  expectNoticeUsesAppButtons,
} from '../support/downloadOutput';
import { E2E_WEB_ORIGIN } from '../support/env';
import { stubFeedbackApi } from '../support/readme-stubs';
import {
  CLIP,
  serveClip,
  setTheme,
  stubVideoUploads,
  THEMES,
  waitForAnimations,
} from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-tool-unsaved';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const USER_PROFILE_URL = /\/users\/user_/;
const PROGRESS_URL = /\/progress\?jobId=/;
const WATERMARK_TEXT = `E2E ${RUN}`;
const PICTURE = path.join(__dirname, '..', 'fixtures', 'assets', 'placeholder.webp');
const STORAGE_PREFIX = 'visual-ai:unsaved-results:';
const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const DOWNLOAD_WINDOW_MS = 60 * 60 * 1000;
const SSE_HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Content-Type': 'text/event-stream',
};

interface Tool {
  name: string;
  path: string;
  noun: 'image' | 'video';
  feature: FeatureType;
  input: string;
  remove: string;
  source: string;
  textField?: string;
}

const TOOLS: Tool[] = [
  {
    name: 'Image watermark',
    path: '/tools/image-watermark',
    noun: 'image',
    feature: FeatureType.WATERMARK_IMAGE,
    input: 'watermark-image-input',
    remove: 'watermark-image-remove',
    source: PICTURE,
    textField: 'watermark-text',
  },
  {
    name: 'Video watermark',
    path: '/tools/video-watermark',
    noun: 'video',
    feature: FeatureType.WATERMARK_VIDEO,
    input: 'video-watermark-file-input',
    remove: 'video-watermark-file-remove',
    source: CLIP,
    textField: 'video-watermark-text',
  },
  {
    name: 'Autocaption',
    path: '/tools/autocaption',
    noun: 'video',
    feature: FeatureType.AUTOCAPTION,
    input: 'autocaption-file-input',
    remove: 'autocaption-file-remove',
    source: CLIP,
  },
];

const notice = (page: Page) => page.getByTestId('unsaved-result-notice');
const older = (page: Page) => page.getByTestId('unsaved-older-item');
const stage = (page: Page, tool: Tool) => page.getByRole('group', { name: `${tool.name} stage` });

function assetOf(tool: Tool, name: string, saved: boolean): MediaAssetDto {
  const extension = tool.noun === 'image' ? 'webp' : 'mp4';
  return {
    id: `e2e-${name}-${RUN}`,
    type: tool.noun,
    feature: tool.feature,
    modelKey: 'E2E_STUB',
    title: `${name} ${RUN}`,
    url: `${E2E_WEB_ORIGIN}/e2e-media/placeholder.${extension}?file=${name}`,
    durationSec: 4,
    prompt: WATERMARK_TEXT,
    creditsCharged: 1,
    saved,
    createdAt: '2026-01-05T09:00:00.000Z',
  };
}

/** Run N finishes with an unsaved file called `take-N`. */
async function stubUnsavedRuns(page: Page, tool: Tool, title?: string) {
  const jobs: string[] = [];
  await page.route(PROGRESS_URL, (route) => {
    const job = new URL(route.request().url()).searchParams.get('jobId') ?? '';
    if (!jobs.includes(job)) jobs.push(job);
    const take = assetOf(tool, `take-${jobs.indexOf(job) + 1}`, false);
    const asset = title ? { ...take, title } : take;
    const event = { status: 'completed', asset, assetId: asset.id, credits: 1 };
    return route.fulfill({
      headers: SSE_HEADERS,
      body: `data: ${JSON.stringify({ ...event, userCreditsRemaining: null })}\n\n`,
    });
  });
}

interface StoredEntry {
  userId: string;
  madeAt: number;
}

interface StoredChange {
  userId?: string;
  ageMs?: number;
  /** When each result was made, newest first. */
  madeAt?: number[];
}

/** Rewrites what the tab remembers, then reloads as the return from checkout does. */
async function reloadWith(page: Page, change: StoredChange = {}) {
  await page.evaluate(
    ({ prefix, userId, ageMs, madeAt }) => {
      const key = Object.keys(sessionStorage).find((name) => name.startsWith(prefix));
      if (!key) throw new Error('No unsaved results in sessionStorage');
      const entries = JSON.parse(sessionStorage.getItem(key) ?? '[]') as StoredEntry[];
      const changed = entries.map((entry, index) => ({
        ...entry,
        userId: userId ?? entry.userId,
        madeAt: madeAt?.[index] ?? entry.madeAt - (ageMs ?? 0),
      }));
      sessionStorage.setItem(key, JSON.stringify(changed));
      if (userId) sessionStorage.setItem(prefix + userId, JSON.stringify(changed));
    },
    { prefix: STORAGE_PREFIX, ...change },
  );
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.reload(),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByTestId('tool-output').first()).toBeVisible();
}

async function attach(page: Page, tool: Tool, name: string) {
  await page.getByTestId(tool.input).setInputFiles({
    name,
    mimeType: tool.noun === 'image' ? 'image/webp' : 'video/webm',
    buffer: fs.readFileSync(tool.source),
  });
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
}

/** Takes the source off the stage and attaches another one. */
async function swapSource(page: Page, tool: Tool) {
  if (tool.noun === 'image') {
    await page.getByRole('radio', { name: 'Edit', exact: true }).click();
  } else {
    await page.getByTestId('tool-output-close').click();
  }
  await page.getByTestId(tool.remove).click();
  await attach(page, tool, 'second');
}

async function fillText(page: Page, tool: Tool) {
  if (!tool.textField) return;
  const isPhone = page.viewportSize()?.width === VIEWPORT_PHONE.width;
  if (isPhone) {
    await page
      .getByTestId('tool-pills')
      .getByRole('button', { name: /Settings/ })
      .click();
  }
  await page.getByTestId(tool.textField).fill(WATERMARK_TEXT);
  if (isPhone) await page.keyboard.press('Escape');
}

async function run(page: Page) {
  const button = page.getByTestId('studio-generate');
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  await waitForAnimations(page);
  await button.click();
}

/** Opens the tool with one saved output and makes the unsaved `take-1`. */
async function makeUnsaved(page: Page, tool: Tool, stub: MediaGenerationStub, title?: string) {
  await stubFeedbackApi(page, { eligible: false });
  await page.route(/\/e2e-media\/placeholder\.webp/, (route) => route.fulfill({ path: PICTURE }));
  await page.route(/\/e2e-media\/placeholder\.mp4/, serveClip);
  await stub.stubLibrary([assetOf(tool, 'earlier', true)]);
  await stubVideoUploads(page, (count) => `e2e-upload-${RUN}-${count}`);
  await stubUnsavedRuns(page, tool, title);
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto(tool.path),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
  await attach(page, tool, 'first');
  await fillText(page, tool);
  await run(page);
  await expect(notice(page)).toBeVisible();
}

/** The button really fetches that take, not just any file. */
async function expectDownloads(page: Page, testId: string, take: string) {
  const fetched = page.waitForRequest(
    (req) => req.resourceType() === 'fetch' && req.url().endsWith(`file=${take}`),
  );
  await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).press('Enter')]);
  await fetched;
}

/** The time in a button's name, e.g. "made 3:42:10 PM". */
async function madeAtIn(button: Locator) {
  const name = (await button.getAttribute('aria-label')) ?? '';
  return name.slice(name.indexOf('made '));
}

/**
 * Newest first. The first two share a minute, so only the seconds tell them apart. All are in the
 * past, whenever the test starts, and far inside the download window.
 */
function threeTimes() {
  const minute = Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS - 2 * MINUTE_MS;
  return [minute + 40 * SECOND_MS, minute + 10 * SECOND_MS, minute - 20 * SECOND_MS];
}

/** Drops the seconds: "made 3:42:10 PM" becomes "made 3:42 PM". */
const minuteOf = (time: string) => time.replace(/:\d{2}(?=\D*$)/, '');

/** WCAG contrast between an element's own colour and its own solid background. */
async function shot(page: Page, name: string) {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await waitForAnimations(page);
    await page.screenshot({ path: `${SHOT_DIR}/${name}-${theme}.png`, animations: 'disabled' });
  }
}

for (const tool of TOOLS) {
  test.describe(`redesign: unsaved result on ${tool.name}`, () => {
    test.use({ viewport: VIEWPORT_DESKTOP });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@critical closing the notice asks before the only copy is discarded, at ${viewport.width}`, async ({
        page,
        mediaGenerationStub,
      }) => {
        await page.setViewportSize(viewport);
        await makeUnsaved(page, tool, mediaGenerationStub);
        const dismiss = page.getByTestId('unsaved-dismiss');
        const confirm = page.getByTestId('unsaved-discard-confirm');
        const savedCopy = page.getByTestId('tool-outputs-saved');
        await expect(page.getByTestId('tool-outputs')).toBeVisible();
        // The page must not say "Saved to Library" beside "this wasn't saved".
        await expect(page.getByText('Saved to Library under')).toHaveCount(0);

        await dismiss.press('Enter');
        // Nothing is gone after one press.
        await expect(notice(page)).toBeVisible();
        await expect(page.getByRole('dialog')).toContainText("can't be recovered");
        await expect(confirm).toBeVisible();
        await waitForAnimations(page);
        await shot(page, `${tool.feature}-discard-${viewport.width}`);

        await page.keyboard.press('Escape');
        await expect(confirm).toHaveCount(0);
        await expectFocusOn(page, dismiss);
        await expectDownloads(page, 'unsaved-download', 'take-1');

        await dismiss.press('Enter');
        await confirm.press('Enter');
        await expect(notice(page)).toHaveCount(0);
        await expectFocusOn(page, stage(page, tool));
        await expect(savedCopy).toBeVisible();
      });
    }

    test('@critical a new source file keeps the unsaved result downloadable', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await swapSource(page, tool);
      await expect(notice(page)).toBeVisible();
      await expectDownloads(page, 'unsaved-download', 'take-1');
    });

    test('@critical a second unsaved run keeps the first one downloadable', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await run(page);
      await expect.poll(() => mediaGenerationStub.interceptedPosts().length).toBe(2);
      await expect(older(page)).toHaveCount(1);
      await expectDownloads(page, 'unsaved-older-download', 'take-1');
      await expectDownloads(page, 'unsaved-download', 'take-2');
      await waitForAnimations(page);
      await shot(page, `${tool.feature}-two-takes-1440`);
      await page.setViewportSize(VIEWPORT_PHONE);
      await notice(page).scrollIntoViewIfNeeded();
      await shot(page, `${tool.feature}-two-takes-375`);
    });

    test('@critical a reload keeps the unsaved result downloadable, for its owner only', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await reloadWith(page);
      await expect(notice(page)).toContainText(`${tool.noun} wasn't saved`);
      await expectDownloads(page, 'unsaved-download', 'take-1');

      await reloadWith(page, { userId: 'user_somebody_else' });
      await expect(notice(page)).toHaveCount(0);
    });

    test('@critical a reload keeps the unsaved result in a browser without URL.canParse', async ({
      page,
      mediaGenerationStub,
    }) => {
      await page.addInitScript(() => Reflect.deleteProperty(URL, 'canParse'));
      await makeUnsaved(page, tool, mediaGenerationStub);
      await reloadWith(page);
      expect(await page.evaluate(() => 'canParse' in URL)).toBe(false);
      await expect(notice(page)).toContainText(`${tool.noun} wasn't saved`);
      await expectDownloads(page, 'unsaved-download', 'take-1');
    });

    test('@high an expired result says so instead of offering a download', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await reloadWith(page, { ageMs: DOWNLOAD_WINDOW_MS });
      await expect(notice(page)).toContainText('can no longer be downloaded');
      await expect(page.getByTestId('unsaved-download')).toHaveCount(0);
      await page.getByTestId('unsaved-dismiss').press('Enter');
      await expect(notice(page)).toHaveCount(0);
    });

    test('@high at 375 the notice of a new result is not under the header', async ({
      page,
      mediaGenerationStub,
    }) => {
      await page.setViewportSize(VIEWPORT_PHONE);
      await makeUnsaved(page, tool, mediaGenerationStub);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await run(page);
      await expect(older(page)).toHaveCount(1);
      await expect(async () => {
        const isUncovered = await notice(page).evaluate((element) => {
          const { left, top, width } = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(left + width / 2, top + 4));
        });
        expect(isUncovered).toBe(true);
      }).toPass({ timeout: 5_000 });
    });

    test('@high at 375 the notice and its dialog use the app’s buttons and font', async ({
      page,
      mediaGenerationStub,
    }) => {
      await page.setViewportSize(VIEWPORT_PHONE);
      await makeUnsaved(page, tool, mediaGenerationStub);
      await expectNoticeUsesAppButtons(page);
      await shot(page, `${tool.feature}-notice-375`);

      await page.getByTestId('unsaved-dismiss').press('Enter');
      await expectDiscardDialogUsesBodyFont(page);
    });

    test('@high leaving the page and coming back keeps the unsaved result', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await page.getByRole('tab', { name: 'Explore' }).click();
      await expect(page).not.toHaveURL(new RegExp(tool.path));
      await page.goBack();
      await expect(notice(page)).toBeVisible();
      await expectDownloads(page, 'unsaved-download', 'take-1');
    });

    test('@high opening an earlier output says the notice is about another file', async ({
      page,
      mediaGenerationStub,
    }) => {
      await makeUnsaved(page, tool, mediaGenerationStub);
      await expect(notice(page)).toContainText(new RegExp(`this ${tool.noun} wasn't saved`, 'i'));
      await page.getByTestId('tool-output').getByRole('button').first().click();
      await expect(notice(page)).toContainText(
        new RegExp(`your last ${tool.noun} wasn't saved`, 'i'),
      );
      await expectDownloads(page, 'unsaved-download', 'take-1');
    });
  });
}

test('@critical removing the photo and reusing an earlier text keep the unsaved image', async ({
  page,
  mediaGenerationStub,
}) => {
  const [tool] = TOOLS;
  await page.setViewportSize(VIEWPORT_DESKTOP);
  await makeUnsaved(page, tool, mediaGenerationStub);
  await moreButton(page, `earlier ${RUN}`).press('Enter');
  await page.getByTestId('row-menu-reuse').press('Enter');
  await expect(notice(page)).toBeVisible();
  await page.getByTestId('watermark-image-remove').click();
  await expect(page.getByTestId('watermark-image-pick')).toBeVisible();
  await expect(notice(page)).toBeVisible();
  await expectDownloads(page, 'unsaved-download', 'take-1');
});

test('@critical three results with the same title can be told apart', async ({
  page,
  mediaGenerationStub,
}) => {
  const tool = TOOLS[2];
  const title = 'Captioned video';
  await page.setViewportSize(VIEWPORT_DESKTOP);
  await makeUnsaved(page, tool, mediaGenerationStub, title);
  for (const count of [1, 2]) {
    await run(page);
    await expect(older(page)).toHaveCount(count);
  }
  await reloadWith(page, { madeAt: threeTimes() });
  await expect(older(page)).toHaveCount(2);
  const rows = older(page);
  const newestTime = await madeAtIn(page.getByTestId('unsaved-dismiss'));
  const times = [newestTime];
  for (const row of await rows.all()) {
    const time = await madeAtIn(row.getByTestId('unsaved-older-discard'));
    await expect(row).toContainText(title);
    await expect(row).toContainText(`Not saved, ${time}`);
    await expect(row.getByTestId('unsaved-older-download')).toHaveAccessibleName(
      `Download ${title}, ${time}`,
    );
    await expect(row.getByTestId('unsaved-older-discard')).toHaveAccessibleName(
      `Discard ${title}, ${time}`,
    );
    times.push(time);
  }
  expect(new Set(times).size).toBe(3);
  expect(minuteOf(times[1])).toBe(minuteOf(times[0]));
  expect(minuteOf(times[2])).not.toBe(minuteOf(times[0]));
  await expect(notice(page)).toContainText(newestTime);
  await expect(page.getByTestId('unsaved-download')).toHaveAccessibleName(
    `Download video, ${newestTime}`,
  );

  for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
    await page.setViewportSize(viewport);
    await notice(page).scrollIntoViewIfNeeded();
    await shot(page, `three-same-title-${viewport.width}`);
    const openers = [
      page.getByTestId('unsaved-dismiss'),
      ...(await rows.getByTestId('unsaved-older-discard').all()),
    ];
    for (const [index, opener] of openers.entries()) {
      await opener.press('Enter');
      await expect(page.getByTestId('unsaved-discard-name')).toHaveText(
        `${title}, ${times[index]}`,
      );
      await waitForAnimations(page);
      if (index === 2) await shot(page, `three-same-title-dialog-${viewport.width}`);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('unsaved-discard-confirm')).toHaveCount(0);
    }
  }
  await rows.last().getByTestId('unsaved-older-discard').press('Enter');
  await page.getByTestId('unsaved-discard-confirm').press('Enter');
  await expect(rows).toHaveCount(1);
  // Focus moves here a frame after the discard; an earlier Enter would land on this X instead.
  await expectFocusOn(page, page.getByTestId('unsaved-dismiss'));
  await expectDownloads(page, 'unsaved-older-download', 'take-2');
});
