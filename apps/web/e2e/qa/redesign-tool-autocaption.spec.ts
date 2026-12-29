import { randomUUID } from 'node:crypto';
import fs from 'node:fs';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Page } from '@playwright/test';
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
const SHOT_DIR = 'test-results/qa/redesign-tool-autocaption';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const USER_PROFILE_URL = /\/users\/user_/;
const RESULT_ROUTE = '**/e2e-media/placeholder.mp4';
const TRANSCRIPT_ROUTE = '**/e2e-media/transcript.txt';
const RESULT_URL = `${E2E_WEB_ORIGIN}/e2e-media/placeholder.mp4`;
const TRANSCRIPT_URL = `${E2E_WEB_ORIGIN}/e2e-media/transcript.txt`;
const UPLOAD_ID = `e2e-upload-${RUN}`;
const uploadIdOf = (count: number) => `e2e-upload-${RUN}-${count}`;
const secondClip = () => ({
  name: 'second.webm',
  mimeType: 'video/webm',
  buffer: fs.readFileSync(CLIP),
});
const POST_URL = /\/generate\/tools\/autocaption\/?$/;

// Independent literals from the price list and the shared copy.
const COST_CREDITS = 11;
const STUB_ASSET_TITLE = 'E2E stub asset';
const NO_CREDITS_USED = 'No credits were used.';
const STYLE_DETAIL = 'Bold white in the lower third, with the spoken word in yellow.';
const LANGUAGE_DETAIL = 'Captions are in the language spoken.';
/** Seconds of slack for where the browser lands after a seek. */
const SEEK_TOLERANCE_SEC = 0.05;

/** One entry per spoken word, as the model writes it; sentence ends make the lines. */
const WORDS = [
  { word: 'Welcome', start: 0, end: 0.4 },
  { word: `${RUN}.`, start: 0.4, end: 0.8 },
  { word: 'Today', start: 1.4, end: 1.7 },
  { word: 'we', start: 1.7, end: 1.9 },
  { word: 'paint.', start: 1.9, end: 2.3 },
  { word: 'Watch', start: 2.8, end: 3.1 },
  { word: 'closely.', start: 3.1, end: 3.5 },
];
const LINES = [
  { time: '0:00', text: `Welcome ${RUN}.`, start: 0 },
  { time: '0:01', text: 'Today we paint.', start: 1.4 },
  { time: '0:02', text: 'Watch closely.', start: 2.8 },
] as const;

const EARLIER: MediaAssetDto = {
  id: `e2e-earlier-autocaption-${RUN}`,
  type: 'video',
  feature: FeatureType.AUTOCAPTION,
  modelKey: 'AUTOCAPTION',
  title: `earlier autocaption ${RUN}`,
  url: RESULT_URL,
  transcriptUrl: TRANSCRIPT_URL,
  durationSec: CLIP_SECONDS,
  creditsCharged: COST_CREDITS,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

const generate = (page: Page) => page.getByTestId('studio-generate');
const video = (page: Page) => page.getByTestId('tool-video');
const overlay = (page: Page) => page.getByTestId('caption-overlay');
const reason = (page: Page) => page.getByTestId('studio-reason');
const outputs = (page: Page) => page.getByTestId('tool-output');
const lines = (page: Page) => page.getByTestId('transcript-line');
const stageBox = (page: Page) => page.getByTestId('tool-stage-box');

/** Opens the tool with a stubbed library, result clip and transcript. */
async function openTool(
  page: Page,
  stub: MediaGenerationStub,
  library: MediaAssetDto[] = [EARLIER],
) {
  // Registered after the stub's asset route, so these two win over the shared placeholders.
  await page.route(RESULT_ROUTE, serveClip);
  await page.route(TRANSCRIPT_ROUTE, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'Access-Control-Allow-Origin': E2E_WEB_ORIGIN },
      body: JSON.stringify(WORDS),
    }),
  );
  await stub.stubLibrary(library);
  await stubVideoUploads(page, UPLOAD_ID);
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/tools/autocaption'),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByRole('heading', { name: 'Autocaption', level: 1 })).toBeVisible();
  await expect(page.getByTestId('studio-frame')).toHaveAttribute(
    'data-state',
    library.length ? 'split' : 'hero',
  );
}

/** One playable video on the stage, at rest. */
async function settleStage(page: Page) {
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
  await expect(video(page)).toHaveCount(1);
  await expect(page.getByTestId('tool-video-unplayable')).toHaveCount(0);
  await expect(page.getByTestId('stage-play')).toBeEnabled();
  await waitForAnimations(page);
}

async function attachVideo(page: Page) {
  await page.getByTestId('autocaption-file-input').setInputFiles(CLIP);
  await expect(generate(page)).toBeEnabled();
  await expect(reason(page)).toHaveText('');
  await settleStage(page);
}

/** Open and holding focus: the sheet moves it inside itself, which would undo an earlier focus. */
async function openSettingsSheet(page: Page) {
  await page
    .getByTestId('tool-pills')
    .getByRole('button', { name: /Settings/ })
    .click();
  await expect(page.getByRole('button', { name: 'Close Captions' })).toBeFocused();
  await waitForAnimations(page);
}

async function run(page: Page) {
  await generate(page).click();
  await expect(page.getByTestId('caption-result')).toBeVisible();
  await settleStage(page);
}

async function expectTranscript(page: Page) {
  await expect(page.getByRole('heading', { name: /^Transcript/ })).toBeVisible();
  // The whole list in order; "Now" may sit between the time and the words.
  await expect(lines(page)).toHaveText(
    LINES.map((line) => new RegExp(`^\\s*${line.time}.*${line.text.replaceAll('.', '\\.')}`)),
  );
}

/** The `<video>` itself, not the transport, which shows a seek before the browser makes it. */
async function expectVideoAt(page: Page, seconds: number) {
  await expect
    .poll(() =>
      video(page).evaluate((el: HTMLVideoElement, target) => {
        return el.seeking ? Number.POSITIVE_INFINITY : Math.abs(el.currentTime - target);
      }, seconds),
    )
    .toBeLessThanOrEqual(SEEK_TOLERANCE_SEC);
}

async function expectCurrentLine(page: Page, current: number) {
  const line = lines(page).nth(current);
  await expect(line).toHaveAttribute('aria-current', 'true');
  await expect(line.getByTestId('transcript-now')).toBeVisible();
  await expect(page.getByTestId('transcript-lines').locator('[aria-current]')).toHaveCount(1);
  await expect(page.getByTestId('transcript-now')).toHaveCount(1);
}

/** Chooses a line and waits for the video to be there. */
async function seekToLine(page: Page, index: number) {
  await lines(page).nth(index).click();
  await expectVideoAt(page, LINES[index].start);
  await expectCurrentLine(page, index);
  await expect(page.getByTestId('stage-time')).toHaveText(LINES[index].time);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });

test.describe('redesign: autocaption', () => {
  test.use({ viewport: VIEWPORT_DESKTOP });

  test('@critical generate (mocked) shows burned-in captions and transcript', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await expect(overlay(page)).toBeVisible();
    await expect(stageBox(page)).toContainText('Caption preview');
    await expect(video(page)).toHaveAttribute('src', /^blob:/);
    await expect(generate(page)).toContainText(String(COST_CREDITS));
    await expect(lines(page)).toHaveCount(0);
    await shot(page, 'default');

    const posted = page.waitForRequest(
      (req) => /\/generate\/tools\/autocaption\/?$/.test(req.url()) && req.method() === 'POST',
    );
    await run(page);

    expect((await posted).postDataJSON()).toEqual({
      uploadId: UPLOAD_ID,
      // Added by the client to every job, to follow its progress.
      jobId: expect.any(String),
    });
    expect(mediaGenerationStub.interceptedPosts()).toEqual([
      expect.stringMatching(/^POST .*\/generate\/tools\/autocaption\/?$/),
    ]);
    await expect(video(page)).toHaveAttribute('src', `${RESULT_URL}#t=0.1`);
    await expect(overlay(page)).toHaveCount(0);
    await expect(stageBox(page)).toContainText('Captioned');
    await expect(stageBox(page)).not.toContainText('Caption preview');
    await expectTranscript(page);
    await expect(page.getByTestId('transcript-download')).toBeEnabled();
    await expect(page.getByTestId('caption-video-download')).toBeVisible();
    await expect(outputs(page)).toHaveCount(2);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await shot(page, `success-${theme}`);
    }
  });

  test('@high clicking a transcript line seeks the video', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await run(page);
    await expectTranscript(page);
    await expectCurrentLine(page, 0);

    await seekToLine(page, 2);
    await waitForAnimations(page);
    await shot(page, 'seek');
    await seekToLine(page, 1);
  });

  test('@high 375 Settings sheet holds caption style and language', async ({
    page,
    mediaGenerationStub,
  }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);

    const pills = page.getByTestId('tool-pills');
    // Facts, not choices: only Settings and the action can be pressed.
    await expect(pills.getByRole('term')).toHaveText(['Caption style', 'Language']);
    await expect(pills.getByRole('definition')).toHaveText(['Bold white', 'As spoken']);
    await expect(pills.getByRole('button')).toHaveCount(2);
    const settings = pills.getByRole('button', { name: /Settings$/ });
    await expect(settings).toBeVisible();
    await expect(generate(page)).toContainText('Add captions');
    await expect(generate(page)).toContainText(String(COST_CREDITS));
    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await expect(page.getByText('Set by the tool:')).toHaveCount(0);
    await expect(page.getByText(STYLE_DETAIL)).toHaveCount(0);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await waitForAnimations(page);
      await shot(page, `mobile-375-${theme}`);
    }

    await settings.click();
    const sheet = page.getByRole('dialog', { name: 'Captions' });
    await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
    await expect(sheet.getByRole('term')).toHaveText(['Caption style', 'Language']);
    await expect(sheet.getByRole('definition')).toHaveText([STYLE_DETAIL, LANGUAGE_DETAIL]);
    for (const role of ['radio', 'slider', 'combobox', 'textbox', 'checkbox'] as const) {
      await expect(sheet.getByRole(role)).toHaveCount(0);
    }
    await waitForAnimations(page);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await shot(page, `mobile-375-settings-${theme}`);
    }

    await sheet.getByTestId('tool-settings-done').click();
    await expect(page.getByTestId('bottom-sheet')).toHaveCount(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high a failed run says no credits were used and keeps the video', async ({
    page,
    mediaGenerationStub,
  }) => {
    mediaGenerationStub.setVariant('failure');
    await openTool(page, mediaGenerationStub);
    await attachVideo(page);
    await generate(page).click();

    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toContainText('We couldn’t caption your video.');
    await expect(failure).toContainText(NO_CREDITS_USED);
    await expect(outputs(page)).toHaveCount(1);
    await expect(lines(page)).toHaveCount(0);
    await shot(page, 'error');

    await failure.getByRole('button', { name: 'Back to your video' }).click();
    await expect(failure).toHaveCount(0);
    await expect(video(page)).toHaveAttribute('src', /^blob:/);
    await expect(overlay(page)).toBeVisible();
    await expect(generate(page)).toBeEnabled();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
  });

  test('@high an earlier captioned video reopens with its transcript', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await expect(page.getByTestId('caption-result')).toHaveCount(0);
    await page.getByRole('button', { name: `Open ${EARLIER.title}` }).click();

    await expect(video(page)).toHaveAttribute('src', `${RESULT_URL}#t=0.1`);
    await expect(stageBox(page)).toContainText('Captioned');
    await expect(overlay(page)).toHaveCount(0);
    await expectTranscript(page);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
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
    await generate(page).click();
    const failure = page.getByTestId('studio-error-state');
    await expect(failure).toBeVisible();

    // Nothing changed: the card stays, and its button runs the same inputs.
    await failure.getByTestId('studio-error-action').click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(failure).toContainText(NO_CREDITS_USED);
    const { jobId: firstJob, ...first } = sent[0]!;
    const { jobId: secondJob, ...second } = sent[1]!;
    expect(first).toEqual({ uploadId: uploadIdOf(1) });
    expect(second).toEqual(first);
    expect(secondJob).not.toBe(firstJob);

    // Another video takes the outdated card, and its retry, away.
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Replace video' }).click();
    await (await chooser).setFiles(secondClip());
    await expect(failure).toHaveCount(0);
    await expect(page.getByTestId('tool-inspector')).toContainText('second.webm');
    await settleStage(page);

    mediaGenerationStub.setVariant('success');
    await run(page);
    expect(sent).toHaveLength(3);
    expect(sent[2]).toEqual({
      uploadId: uploadIdOf(2),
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
    await expect(page.getByTestId('autocaption-file-pick')).toBeVisible();
    await expect(generate(page)).toBeDisabled();
    await expect(reason(page)).toHaveText('Add a video first.');
    await expect(outputs(page)).toHaveCount(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high keyboard focus stays on the stage through a first run that fails', async ({
    page,
    mediaGenerationStub,
  }) => {
    const stage = page.getByRole('group', { name: 'Autocaption stage' });
    mediaGenerationStub.setVariant('failure');
    await openTool(page, mediaGenerationStub, []);
    await attachVideo(page);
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

  for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
    test(`@high replacing the video from the keyboard keeps focus on its button, at ${viewport.width}`, async ({
      page,
      mediaGenerationStub,
    }) => {
      const isPhone = viewport === VIEWPORT_PHONE;
      await page.setViewportSize(viewport);
      await openTool(page, mediaGenerationStub);
      await attachVideo(page);
      if (isPhone) await openSettingsSheet(page);
      const replace = page.getByTestId(`autocaption-file${isPhone ? '-sheet' : ''}-replace`);

      let finishUpload = () => {};
      const uploadHeld = new Promise<void>((resolve) => {
        finishUpload = resolve;
      });
      await page.route('**/media/uploads**', async (route) => {
        await uploadHeld;
        return route.fallback();
      });
      await replace.focus();
      const chooser = page.waitForEvent('filechooser');
      await page.keyboard.press('Enter');
      await (await chooser).setFiles(secondClip());

      await expect(replace).toBeDisabled();
      await expect(replace).toBeFocused();
      await shot(page, `focus-replace-uploading-${viewport.width}`);
      // Pressing it again mid-upload does nothing, so no second file can be chosen.
      let reopened = false;
      page.on('filechooser', () => {
        reopened = true;
      });
      await page.keyboard.press('Enter');
      finishUpload();
      await expect(replace).toBeEnabled();
      await expect(replace).toBeFocused();
      expect(reopened).toBe(false);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    });

    test(`@high a refused replacement says why beside the file it kept, at ${viewport.width}`, async ({
      page,
      mediaGenerationStub,
    }) => {
      const isPhone = viewport === VIEWPORT_PHONE;
      await page.setViewportSize(viewport);
      await openTool(page, mediaGenerationStub);
      await attachVideo(page);
      if (isPhone) await openSettingsSheet(page);
      const field = `autocaption-file${isPhone ? '-sheet' : ''}`;
      const place = isPhone
        ? page.getByRole('dialog', { name: 'Captions' })
        : page.getByTestId('tool-inspector');

      const chooser = page.waitForEvent('filechooser');
      await page.getByTestId(`${field}-replace`).click();
      await (
        await chooser
      ).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a video') });

      await expect(place.getByRole('alert')).toHaveText('Choose an MP4, MOV or WEBM video.');
      await expect(place.getByRole('alert')).toBeInViewport({ ratio: 1 });
      await expect(place).toContainText('watermark-source.webm');
      await waitForAnimations(page);
      for (const theme of THEMES) {
        await page.evaluate(
          (isDark) => document.documentElement.classList.toggle('tw-dark', isDark),
          theme === 'dark',
        );
        await shot(page, `replace-refused-${viewport.width}-${theme}`);
      }
      // The line under the stage says it only where the field is behind the closed sheet.
      if (isPhone) {
        await page.keyboard.press('Escape');
        await expect(reason(page)).toBeInViewport({ ratio: 1 });
        await expect(reason(page)).toHaveText('Choose an MP4, MOV or WEBM video.');
      } else await expect(reason(page)).toBeHidden();
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    });
  }

  test('@high the output menu offers only actions that do something here', async ({
    page,
    mediaGenerationStub,
  }) => {
    await openTool(page, mediaGenerationStub);
    await page.getByTestId('tool-output-more').click();
    const menu = page.getByRole('menu');
    await expect(page.getByTestId('row-menu')).toContainText('Autocaption · 0:04');
    await expect(menu.getByRole('menuitem', { name: /Use in Video watermark/ })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: /Reuse/ })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: /Copy prompt/ })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: /Use in Autocaption/ })).toHaveCount(0);
    await waitForAnimations(page);
    await shot(page, 'output-menu-1440');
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
        await settleStage(page);
        await expectRefusedDownloadRetries(page, downloads, {
          button: page.getByTestId('caption-video-download'),
          fileName: /^video-\d+\.\w+$/,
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
        await run(page);
        const close = page.getByTestId('tool-output-close');

        deletes.failNext();
        await deleteOutput(page, STUB_ASSET_TITLE, /^Could not delete/);
        await expect(close).toBeVisible();
        await expect(page.getByTestId('caption-result')).toBeVisible();
        await deleteOutput(page, EARLIER.title);
        await expect(outputs(page)).toHaveCount(1);
        await expect(close).toBeVisible();
        await expect(page.getByTestId('caption-result')).toBeVisible();
        await expectFocusOn(page, moreButton(page, STUB_ASSET_TITLE));

        await deleteOutput(page, STUB_ASSET_TITLE);
        await expect(close).toHaveCount(0);
        await expect(outputs(page)).toHaveCount(0);
        await expect(page.getByTestId('caption-result')).toHaveCount(0);
        await expectFocusOn(page, page.getByRole('heading', { name: 'Captioned before' }));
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
      await expect(page.getByTestId('autocaption-file-pick')).toBeVisible();
      await expect(page.getByTestId('tool-video')).toHaveCount(0);
      await expectFocusOn(page, page.getByRole('heading', { name: 'Captioned before' }));
    });
  });
});
