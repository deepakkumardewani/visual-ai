/** What the video tool specs share: the source clip, its upload stub and page settling. */
import fs from 'node:fs';
import path from 'node:path';

import { expect, type Page, type Route } from '@playwright/test';

import { E2E_WEB_ORIGIN } from './env';

/** 1280x720, 4 s, seekable. */
export const CLIP = path.join(__dirname, '..', 'fixtures', 'assets', 'watermark-source.webm');
export const CLIP_SECONDS = 4;

export const THEMES = ['light', 'dark'] as const;

/**
 * Answers the upload itself: the paid POST that would use the id is stubbed by the caller. Pass a
 * function to give each upload its own id, counted from 1.
 */
export async function stubVideoUploads(page: Page, uploadId: string | ((count: number) => string)) {
  let count = 0;
  const headers = {
    'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': '*',
  };
  await page.route('**/media/uploads**', async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (method !== 'POST') return route.fallback();
    count += 1;
    const id = typeof uploadId === 'string' ? uploadId : uploadId(count);
    return route.fulfill({
      status: 201,
      headers,
      json: { uploadId: id, durationSec: CLIP_SECONDS },
    });
  });
}

/** Honours byte ranges: without them Chromium cannot seek, and every frame is the first one. */
export async function serveClip(route: Route) {
  const body = fs.readFileSync(CLIP);
  const headers = { 'Access-Control-Allow-Origin': E2E_WEB_ORIGIN, 'Accept-Ranges': 'bytes' };
  const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
  if (!range) return route.fulfill({ status: 200, contentType: 'video/webm', headers, body });
  const start = Number(range[1]);
  const end = range[2] ? Number(range[2]) : body.length - 1;
  return route.fulfill({
    status: 206,
    contentType: 'video/webm',
    headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${body.length}` },
    body: body.subarray(start, end + 1),
  });
}

/** Every finite animation over, so rects are at rest and nothing fading takes pointer events. */
export async function waitForAnimations(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity,
            ).length,
      ),
    )
    .toBe(0);
}

export async function setTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate(
    (isDark) => document.documentElement.classList.toggle('tw-dark', isDark),
    theme === 'dark',
  );
  const html = page.locator('html');
  if (theme === 'dark') await expect(html).toHaveClass(/(^|\s)tw-dark(\s|$)/);
  else await expect(html).not.toHaveClass(/(^|\s)tw-dark(\s|$)/);
}
