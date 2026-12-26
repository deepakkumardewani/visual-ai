import { randomUUID } from 'node:crypto';

import { mergeTests, type Page } from '@playwright/test';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { readCredits } from '../support/proPerksSeed';
import {
  expectLyrics,
  lyricsPart,
  openSongStudio,
  SAVED_SONG,
  writeLyrics,
} from '../support/songStudio';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const RUN = randomUUID().slice(0, 8);
const LYRICS_URL = '**/prompt/lyrics**';
const WIDTH_PHONE = 375;
const HEIGHT_PHONE = 812;
const MIN_TAP_PX = 44;
const LYRICS_MAX = 3000;
const DAILY_LIMIT_COPY = 'Daily lyrics limit reached. Try again tomorrow.';
const shotPath = (name: string) => `../../agent_docs/qa/lyrics-help/${name}.png`;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};

const ORIGINAL = `[Verse]\nOriginal line ${RUN}`;
const SUGGESTED = `[Verse]\nSuggested line ${RUN}\n[Chorus]\nSuggested chorus ${RUN}`;
const CONDENSED = `[Verse]\nShort ${RUN}`;

interface LyricsStub {
  bodies: () => Array<Record<string, unknown>>;
}

/**
 * Answers POST /prompt/lyrics (the paid, outbound-LLM route) with the real `{ lyrics }` shape.
 * Registered after the mediaGenerationStub so it takes precedence; nothing reaches the network.
 */
async function stubLyrics(
  page: Page,
  reply: { status: number; json: unknown },
): Promise<LyricsStub> {
  const bodies: Array<Record<string, unknown>> = [];
  await page.route(LYRICS_URL, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    bodies.push(request.postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: reply.status, headers: CORS_HEADERS, json: reply.json });
  });
  return { bodies: () => bodies };
}

const trigger = (page: Page) => page.getByTestId('lyrics-ai-trigger');

async function writeFromTheme(page: Page, theme: string) {
  await trigger(page).click();
  await page.getByTestId('lyrics-ai-write').click();
  await page.getByTestId('lyrics-ai-theme').fill(theme);
  await page.getByRole('button', { name: 'Write', exact: true }).click();
}

/** Sets the first verse past the song limit, as a paste would, and syncs v-model. */
async function setOverLimitVerse(page: Page) {
  const verse = 'la '.repeat(LYRICS_MAX);
  await lyricsPart(page, 'Verse 1').evaluate((el, value) => {
    const area = el as HTMLTextAreaElement;
    area.value = value;
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }, verse);
  const total = `[Verse]\n${verse}`.length;
  await expect(page.getByTestId('lyrics-counter')).toContainText(`${total} / ${LYRICS_MAX}`);
}

test.describe('lyrics help', () => {
  test.beforeEach(async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary([SAVED_SONG]);
    await openSongStudio(page);
  });

  test('@critical Write from a theme fills a suggestion that Accept applies with no credit change', async ({
    page,
    snap,
  }) => {
    const stub = await stubLyrics(page, { status: 200, json: { lyrics: SUGGESTED } });
    const before = await readCredits(E2E_USER_ID);
    await writeLyrics(page, ORIGINAL);

    await writeFromTheme(page, `road trip ${RUN}`);

    const suggestion = page.getByTestId('lyrics-ai-suggestion');
    await expect(suggestion).toContainText(`Suggested line ${RUN}`);
    await expectLyrics(page, ORIGINAL);
    expect(stub.bodies()).toEqual([{ mode: 'full', theme: `road trip ${RUN}` }]);

    await snap('lyrics-suggestion');
    await page.screenshot({ path: shotPath('suggestion') });
    await page.getByTestId('lyrics-ai-accept').click();

    await expectLyrics(page, SUGGESTED);
    await expect(lyricsPart(page, 'Verse 1')).toHaveValue(`Suggested line ${RUN}`);
    await expect(lyricsPart(page, 'Chorus')).toHaveValue(`Suggested chorus ${RUN}`);
    await expect(suggestion).toHaveCount(0);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await page.screenshot({ path: shotPath('accepted') });
  });

  test('@high pasted lyrics split into parts at once', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: E2E_WEB_ORIGIN,
    });
    await page.evaluate((text) => navigator.clipboard.writeText(text), SUGGESTED);
    await page.getByLabel('Lyrics', { exact: true }).click();
    await page.keyboard.press('ControlOrMeta+V');

    const chorus = lyricsPart(page, 'Chorus');
    await expect(chorus).toBeFocused();
    await expect(chorus).toHaveValue(`Suggested chorus ${RUN}`);
    await expect(lyricsPart(page, 'Verse 1')).toHaveValue(`Suggested line ${RUN}`);
    // The caret stays where the paste ended, so typing carries on from there.
    await page.keyboard.type('!');
    await expectLyrics(page, `${SUGGESTED}!`);
  });

  test('@high a long unbroken line wraps inside its part', async ({ page }) => {
    await writeLyrics(page, ORIGINAL);
    const verse = lyricsPart(page, 'Verse 1');
    const before = (await verse.boundingBox())!;
    await verse.fill(`https://example.com/${'a'.repeat(LYRICS_MAX / 2)}`);
    const after = (await verse.boundingBox())!;
    expect(after.width).toBeCloseTo(before.width, 0);
    expect(after.height).toBeGreaterThan(before.height * 2);
    // Every wrapped line is visible: the hidden copy and the field break at the same places.
    expect(await verse.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  });

  test('@high undo in the song idea field leaves the lyrics alone', async ({ page }) => {
    await writeLyrics(page, ORIGINAL);
    await page.getByRole('button', { name: /^Lyrics mode/ }).click();
    await page.getByTestId('lyrics-mode-auto').click();
    const idea = page.getByTestId('lyrics-ai-brief-theme');
    await idea.click();
    await page.keyboard.type('dawn drive');
    await page.keyboard.press('ControlOrMeta+Z');
    await expect(idea).not.toHaveValue('dawn drive');
    await expectLyrics(page, ORIGINAL);
  });

  test('@high Condense works only over the limit', async ({ page }) => {
    const stub = await stubLyrics(page, { status: 200, json: { lyrics: CONDENSED } });
    const before = await readCredits(E2E_USER_ID);
    await writeLyrics(page, ORIGINAL);

    const fit = page.getByTestId('lyrics-ai-fit');
    await expect(fit).toHaveAttribute('aria-disabled', 'true');
    await expect(fit).toHaveAccessibleDescription(
      `Condense is only needed over ${LYRICS_MAX} characters.`,
    );
    // `force`: Playwright waits for aria-disabled to clear, and the point is that a click is inert.
    await fit.click({ force: true });
    expect(stub.bodies()).toHaveLength(0);
    await expect(page.getByTestId('lyrics-ai-limit-reason')).toBeVisible();

    await setOverLimitVerse(page);
    await expect(page.getByTestId('lyrics-ai-limit-reason')).toHaveCount(0);
    await expect(fit).not.toHaveAttribute('aria-disabled', 'true');
    await page.screenshot({ path: shotPath('fit-visible') });
    await fit.click();

    await expect(page.getByTestId('lyrics-ai-suggestion')).toContainText(CONDENSED);
    expect(stub.bodies()).toHaveLength(1);
    expect(stub.bodies()[0].mode).toBe('condense');
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high Undo restores text', async ({ page }) => {
    await stubLyrics(page, { status: 200, json: { lyrics: SUGGESTED } });
    await writeLyrics(page, ORIGINAL);

    await writeFromTheme(page, `undo ${RUN}`);
    await page.getByTestId('lyrics-ai-accept').click();
    await expectLyrics(page, SUGGESTED);

    await page.getByTestId('lyrics-ai-undo').click();
    await expectLyrics(page, ORIGINAL);
    await expect(page.getByTestId('lyrics-ai-undo')).toHaveCount(0);
  });

  test.describe('rate limited', () => {
    // The browser logs the deliberate 429 as a failed resource load.
    test.use({ expectedConsoleErrors: [/status of 429|→ 429/] });

    test('@high 429 shows the daily-limit copy', async ({ page }) => {
      await stubLyrics(page, { status: 429, json: { message: 'rate limited' } });
      const before = await readCredits(E2E_USER_ID);
      await writeLyrics(page, ORIGINAL);

      await writeFromTheme(page, `limit ${RUN}`);

      await expect(page.getByText(DAILY_LIMIT_COPY)).toBeVisible();
      await expectLyrics(page, ORIGINAL);
      await expect(page.getByTestId('lyrics-ai-suggestion')).toHaveCount(0);
      expect(await readCredits(E2E_USER_ID)).toEqual(before);
      await page.screenshot({ path: shotPath('daily-limit') });
    });
  });

  test('@medium keyboard-only use of the menu', async ({ page }) => {
    await stubLyrics(page, { status: 200, json: { lyrics: SUGGESTED } });
    await writeLyrics(page, ORIGINAL);

    await trigger(page).focus();
    await expect(trigger(page)).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    const write = page.getByTestId('lyrics-ai-write');
    await expect(write).toBeVisible();
    await expect(write).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(write).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    const theme = page.getByTestId('lyrics-ai-theme');
    await expect(theme).toBeVisible();
    await theme.focus();
    await page.keyboard.type(`keys ${RUN}`);
    await page.keyboard.press('Enter');

    const accept = page.getByTestId('lyrics-ai-accept');
    await expect(accept).toBeVisible();
    await accept.focus();
    await page.keyboard.press('Enter');
    await expectLyrics(page, SUGGESTED);
  });

  test('@medium 375px layout', async ({ page }) => {
    await stubLyrics(page, { status: 200, json: { lyrics: SUGGESTED } });
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });
    await openSongStudio(page);
    await writeLyrics(page, ORIGINAL);
    await writeFromTheme(page, `phone ${RUN}`);
    await expect(page.getByTestId('lyrics-ai-suggestion')).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    const targets = [
      trigger(page),
      page.getByTestId('lyrics-ai-accept'),
      page.getByTestId('lyrics-ai-discard'),
    ];
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
    await page.screenshot({ path: shotPath('mobile-375') });
  });
});
