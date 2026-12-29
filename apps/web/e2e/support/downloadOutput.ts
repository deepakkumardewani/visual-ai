/** Downloading a finished output when the file host refuses the first attempt. */
import { expect, type Locator, type Page } from '@playwright/test';

import { E2E_WEB_ORIGIN } from './env';
import { stubFeedbackApi } from './readme-stubs';
import { setTheme, THEMES, waitForAnimations } from './toolClip';

const OUTPUT_FILE_URL = /\/(e2e-media\/placeholder|e2e-fixture)\.\w+/;
const PROGRESS_URL = /\/progress\?jobId=/;
const MIN_TARGET_PX = 44;
const MIN_ICON_CONTRAST = 3;
const BODY_FONT = /^"?Source Sans 3/;

/** What the browser and the app log when a stubbed download is refused. */
export const REFUSED_DOWNLOAD_ERRORS = [/status of 503|→ 503|downloadImage failed/];

export interface DownloadStub {
  failNext: () => void;
}

/** Register after the page's own media stubs: only the download's `fetch` is refused, not the stage. */
export async function stubDownloads(page: Page): Promise<DownloadStub> {
  let shouldFail = false;
  await page.route(OUTPUT_FILE_URL, (route) => {
    if (!shouldFail || route.request().resourceType() !== 'fetch') return route.fallback();
    shouldFail = false;
    return route.fulfill({
      status: 503,
      headers: {
        'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
        'Access-Control-Allow-Credentials': 'true',
      },
    });
  });
  return {
    failNext: () => {
      shouldFail = true;
    },
  };
}

/** Presses `button` with the next download refused, then retries from the toast that says so. */
export async function expectRefusedDownloadRetries(
  page: Page,
  stub: DownloadStub,
  {
    button,
    fileName,
    onRefused,
  }: {
    button: Locator;
    fileName: RegExp;
    onRefused?: () => Promise<void>;
  },
) {
  stub.failNext();
  await button.press('Enter');
  const refused = page.getByRole('status').filter({ hasText: 'Could not download the file.' });
  const retry = refused.getByRole('button', { name: 'Try again' });
  // Focus holds the toast open.
  await retry.focus();
  await expect(retry).toBeInViewport({ ratio: 1 });
  await onRefused?.();
  const [file] = await Promise.all([page.waitForEvent('download'), retry.press('Enter')]);
  expect(file.suggestedFilename()).toMatch(fileName);
  await expect(refused).toHaveCount(0);
}

/** The next runs finish with `event`, a result the server delivered but had no room to store. */
export async function stubUnsavedResult(page: Page, event: object) {
  // Its download asks for feedback, which the API rate limits per user (10 in 10 minutes).
  await stubFeedbackApi(page, { eligible: false });
  await page.route(PROGRESS_URL, (route) =>
    route.fulfill({
      headers: {
        'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
        'Access-Control-Allow-Credentials': 'true',
        'Content-Type': 'text/event-stream',
      },
      body: `data: ${JSON.stringify({ status: 'completed', userCreditsRemaining: null, ...event })}\n\n`,
    }),
  );
}

/** The "wasn't saved" notice names the file for what it is, and its download can be retried. */
export async function expectUnsavedNoticeRetries(
  page: Page,
  stub: DownloadStub,
  { noun, onRefused }: { noun: 'image' | 'video'; onRefused: () => Promise<void> },
) {
  const notice = page.getByTestId('unsaved-result-notice');
  await expect(notice).toContainText(new RegExp(`this ${noun} wasn't saved`, 'i'));
  await expectRefusedDownloadRetries(page, stub, {
    button: notice.getByRole('button', { name: new RegExp(`^Download ${noun}, made `) }),
    fileName: new RegExp(`^${noun}-\\d+\\.\\w+$`),
    onRefused,
  });
  await expect(notice).toBeVisible();
}

function contrastOf(target: Locator) {
  return target.evaluate((element) => {
    const luminance = (color: string) => {
      const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
        const channel = Number(part) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(element);
    const pair = [luminance(style.color), luminance(style.backgroundColor)];
    return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
  });
}

/** The notice's buttons are the app's 44 px pills, with a download icon that reads in both themes. */
export async function expectNoticeUsesAppButtons(page: Page) {
  const notice = page.getByTestId('unsaved-result-notice');
  await notice.scrollIntoViewIfNeeded();
  await waitForAnimations(page);
  const buttons = await notice.getByRole('button').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    const box = await button.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(box?.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    const radius = await button.evaluate((el) => parseFloat(getComputedStyle(el).borderRadius));
    expect(radius).toBeGreaterThanOrEqual(MIN_TARGET_PX / 2);
  }
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await waitForAnimations(page);
    expect(await contrastOf(page.getByTestId('unsaved-download'))).toBeGreaterThanOrEqual(
      MIN_ICON_CONTRAST,
    );
  }
}

/** With the discard dialog open. */
export async function expectDiscardDialogUsesBodyFont(page: Page) {
  for (const part of [
    page.getByTestId('unsaved-discard-name'),
    page.getByRole('dialog').getByRole('button', { name: 'Keep' }),
    page.getByTestId('unsaved-discard-confirm'),
  ]) {
    await expect(part).toHaveCSS('font-family', BODY_FONT);
  }
}
