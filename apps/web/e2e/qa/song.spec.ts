import { randomUUID } from 'node:crypto';

import { mergeTests, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { readCredits } from '../support/proPerksSeed';
import {
  expectLyrics,
  fillSong,
  generateButton,
  lyricsPart,
  modelPill,
  openSongStudio,
  resultRow,
  SAVED_SONG,
  SONG_COST,
  STUB_ASSET_TITLE,
  styleField,
  writeLyrics,
} from '../support/songStudio';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const RUN = randomUUID().slice(0, 8);
const MUSIC_PATH = '/audio/music';
const WIDTH_DESKTOP = 1440;
const HEIGHT_DESKTOP = 900;
const WIDTH_PHONE = 375;
const HEIGHT_PHONE = 812;
const MIN_TAP_PX = 44;
const MAX_TAB_PRESSES = 60;
/** Eight parts wrap the structure strip onto a second row, the tallest the start screen gets. */
const FULL_SONG = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro']
  .map((part) => `[${part}]\nRain keeps time on the windscreen\nWe have got nowhere to be`)
  .join('\n\n');
const NO_STYLE_REASON = /Describe the style/;
const NO_CREDITS_USED = 'No credits were used.';
// Evidence PNGs land in the repo-level agent_docs/qa tree (playwright runs from apps/web).
const shotPath = (name: string) => `../../agent_docs/qa/song-studio/${name}.png`;

/** Not a song, so the Song studio still opens on its start screen. */
const SAVED_MUSIC: MediaAssetDto = {
  ...SAVED_SONG,
  id: 'e2e-saved-music',
  feature: FeatureType.MUSIC,
  modelKey: 'LYRIA_2',
  title: 'Rain on the tin roof',
};

const EXAMPLE_ROAD_TRIP = {
  label: 'Road trip anthem',
  style: 'Indie rock, upbeat, windows down',
  verse: 'Map folded on the dashboard, sun low on the glass',
};
const EXAMPLE_LULLABY = {
  label: 'Rainy night lullaby',
  style: 'Lo-fi piano, soft, sleepy',
  verse: 'Rain on the window, the city hums low',
};

function songDraft() {
  return {
    style: `e2e dreamy synth-pop ${RUN}`,
    lyrics: `[Verse]\nNeon streets and quiet rain ${RUN}\n[Chorus]\nWe keep the lights on`,
  };
}

function chipTotal(page: Page) {
  return page.getByTestId('credits-chip');
}

async function tabUntilFocused(page: Page, target: ReturnType<Page['getByTestId']>) {
  for (let presses = 0; presses < MAX_TAB_PRESSES; presses += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`target not reachable by keyboard within ${MAX_TAB_PRESSES} Tab presses`);
}

async function stubSavedAsset(page: Page) {
  await page.route('**/media/assets**', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers':
        route.request().headers()['access-control-request-headers'] ??
        'authorization, content-type',
    };
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (method !== 'GET') return route.fallback();
    return route.fulfill({
      status: 200,
      headers,
      json: {
        items: [
          {
            id: 'e2e-e2e-media-stub-job',
            type: 'audio',
            feature: 'song',
            modelKey: 'E2E_STUB',
            title: STUB_ASSET_TITLE,
            url: `${E2E_WEB_ORIGIN}/e2e-media/sample.mp3`,
            durationSec: 1,
            creditsCharged: SONG_COST,
            saved: true,
            createdAt: new Date().toISOString(),
          },
        ],
        nextCursor: null,
      },
    });
  });
}

test.describe('song studio', () => {
  test.beforeEach(async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary([SAVED_SONG]);
    await openSongStudio(page);
  });

  test('@critical generate a song and the balance drops by the per-file cost', async ({
    page,
    mediaGenerationStub,
    snap,
  }) => {
    const before = await readCredits(E2E_USER_ID);
    const total = before.credits + before.dailyCredits;
    await expect(chipTotal(page)).toContainText(String(total));
    const remaining = before.credits - SONG_COST;
    mediaGenerationStub.setVariant('slow', {
      credits: SONG_COST,
      userCreditsRemaining: remaining,
    });

    await fillSong(page, songDraft());
    await expect(generateButton(page)).toContainText(String(SONG_COST));
    await generateButton(page).click();

    await expect(page.getByTestId('pending-row')).toBeVisible();
    const card = resultRow(page);
    await expect(card).toBeVisible();
    await expect(card.getByRole('button', { name: `Play ${STUB_ASSET_TITLE}` })).toBeFocused();
    await expect(chipTotal(page)).toContainText(String(remaining + before.dailyCredits));

    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    // The stub answers the POST, so the real API never ran: the stored balance cannot have moved.
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await snap('song-success');
    await page.screenshot({ path: shotPath('success') });
  });

  test.describe('insufficient credits', () => {
    // The browser logs the deliberate 402 as a failed resource load.
    test.use({ expectedConsoleErrors: [/status of 402|→ 402/] });

    test('@critical insufficient credits opens the low-credits dialog and queues nothing', async ({
      page,
      mediaGenerationStub,
    }) => {
      mediaGenerationStub.setVariant('insufficient', { required: SONG_COST, available: 7 });
      const before = await readCredits(E2E_USER_ID);

      await fillSong(page, songDraft());
      await generateButton(page).click();

      const dialog = page.getByRole('dialog', { name: 'Low credits' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`${SONG_COST} credits are required`);
      await expect(dialog).toContainText('7 credits available');
      await expect(resultRow(page)).toHaveCount(0);
      expect(mediaGenerationStub.acceptedRequestCount()).toBe(0);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
      expect(await readCredits(E2E_USER_ID)).toEqual(before);
      await page.screenshot({ path: shotPath('insufficient-credits') });
    });
  });

  test('@critical failure shows "No credits were used." and the balance is unchanged', async ({
    page,
    mediaGenerationStub,
  }) => {
    mediaGenerationStub.setVariant('failure');
    const before = await readCredits(E2E_USER_ID);
    await expect(chipTotal(page)).toContainText(String(before.credits + before.dailyCredits));

    await fillSong(page, songDraft());
    await generateButton(page).click();

    const error = page.getByTestId('studio-error-state');
    await expect(error).toBeVisible();
    await expect(error).toContainText(NO_CREDITS_USED);
    await expect(resultRow(page)).toHaveCount(0);
    await expect(chipTotal(page)).toContainText(String(before.credits + before.dailyCredits));
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await page.screenshot({ path: shotPath('failure-no-charge') });

    // Edit prompt must reach the words even when their panel is collapsed.
    const collapse = page.getByTestId('lyrics-collapse');
    await collapse.click();
    await expect(collapse).toHaveAttribute('aria-expanded', 'false');
    await error.getByRole('button', { name: /edit/i }).click();
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('lyrics-input').first()).toBeFocused();
  });

  test('@high result appears in History and plays', async ({ page, mediaGenerationStub }) => {
    mediaGenerationStub.setVariant('success', { credits: SONG_COST });
    await fillSong(page, songDraft());
    await generateButton(page).click();
    await expect(resultRow(page)).toBeVisible();

    // The History fetch is answered with the saved asset the stubbed job produced, so the list is stable.
    await stubSavedAsset(page);
    await page.getByTestId('nav-tab-assets').click();
    await expect(page).toHaveURL(/\/library$/);
    const play = page.getByRole('button', { name: `Play ${STUB_ASSET_TITLE}`, exact: true });
    await expect(play).toBeVisible();

    await play.click();
    const miniPlayer = page.getByTestId('mini-player');
    await expect(miniPlayer).toBeVisible();
    await expect(page.getByTestId('mini-player-title')).toHaveText(STUB_ASSET_TITLE);
    await expect(miniPlayer.getByTestId('play-button')).toHaveAttribute('data-state', 'playing');
    await page.screenshot({ path: shotPath('history-plays') });
  });

  test('@high first-run example fills the style and the lyrics', async ({
    page,
    mediaGenerationStub,
  }) => {
    await mediaGenerationStub.stubLibrary([]);
    await openSongStudio(page);
    const tries = page.getByTestId('studio-hero-tries');
    await expect(tries.getByRole('button')).toHaveCount(3);
    await expect(generateButton(page)).toBeDisabled();
    await expect(generateButton(page)).toHaveAccessibleDescription(/Describe the style/);

    for (const example of [EXAMPLE_ROAD_TRIP, EXAMPLE_LULLABY]) {
      await tries.getByRole('button', { name: example.label }).click();
      await expect(styleField(page)).toHaveValue(example.style);
      await expect(lyricsPart(page, 'Verse 1')).toHaveValue(example.verse);
      await expect(lyricsPart(page, 'Chorus')).not.toHaveValue('');
      await expect(generateButton(page)).toBeEnabled();
    }
    await page.screenshot({ path: shotPath('example-filled') });
  });

  test('@high keyboard-only compose and submit', async ({ page, mediaGenerationStub }) => {
    mediaGenerationStub.setVariant('success', { credits: SONG_COST });
    const draft = songDraft();
    const style = styleField(page);
    const blankPage = page.getByTestId('lyrics-input');

    await blankPage.focus();
    await expect(blankPage).toHaveCSS('outline-style', 'solid');
    await page.keyboard.type(draft.lyrics);
    await tabUntilFocused(page, style);
    await expect(style).toHaveCSS('outline-style', 'solid');
    await page.keyboard.type(draft.style);
    await expect(style).toHaveValue(draft.style);
    await expectLyrics(page, draft.lyrics);

    const generate = generateButton(page);
    await tabUntilFocused(page, generate);
    await expect(generate).toBeEnabled();
    await page.keyboard.press('Enter');

    await expect(resultRow(page)).toBeVisible();
    await expect(
      resultRow(page).getByRole('button', { name: `Play ${STUB_ASSET_TITLE}` }),
    ).toBeFocused();
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
  });

  test('@high 375px layout', async ({ page }) => {
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });
    await openSongStudio(page);
    await fillSong(page, songDraft());

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    const targets = [generateButton(page), modelPill(page)];
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
    await page.screenshot({ path: shotPath('mobile-375') });
  });

  test('@medium draft survives reload', async ({ page }) => {
    const draft = songDraft();
    await fillSong(page, draft);
    await expect(page.getByTestId('style-counter')).toHaveText(`${draft.style.length} / 300`);
    // The draft is written by a deep watcher; wait for it to reach storage before reloading.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('visual-ai-media-draft')))
      .toContain(draft.style);

    await openSongStudio(page);
    await page.reload();

    await expect(styleField(page)).toHaveValue(draft.style);
    await expect(lyricsPart(page, 'Verse 1')).toHaveValue(`Neon streets and quiet rain ${RUN}`);
    await expect(lyricsPart(page, 'Chorus')).toHaveValue('We keep the lights on');
    await expectLyrics(page, draft.lyrics);
    await expect(generateButton(page)).toBeEnabled();
  });
});

test('@high the start screen keeps Generate and the examples above the player', async ({
  page,
  mediaGenerationStub,
}) => {
  await page.setViewportSize({ width: WIDTH_DESKTOP, height: HEIGHT_DESKTOP });
  await mediaGenerationStub.stubLibrary([SAVED_MUSIC]);
  await page.goto(MUSIC_PATH);
  await page.getByTestId('track-row-play').first().click({ timeout: 30_000 });
  const player = page.getByTestId('mini-player');
  await expect(player).toBeVisible();

  // In-app navigation, because a reload would close the player.
  await page.getByTestId('nav-menu-audio').click();
  await page.getByTestId('nav-menu-item-audio-song').click();
  const tries = page.getByTestId('studio-hero-tries');
  await expect(tries).toBeVisible();
  await expect(modelPill(page).locator('img')).toBeVisible();
  await expect(page.getByTestId('styles-toggle')).toHaveAttribute('aria-expanded', 'false');

  const expectClearOfPlayer = async () => {
    await expect
      .poll(async () => {
        const boxes = [generateButton(page), tries, player].map((item) => item.boundingBox());
        const [generate, examples, bar] = await Promise.all(boxes);
        if (!generate || !examples || !bar) throw new Error('The start screen is not laid out');
        return bar.y - Math.max(generate.y + generate.height, examples.y + examples.height);
      })
      .toBeGreaterThan(0);
  };
  await expectClearOfPlayer();

  await writeLyrics(page, FULL_SONG);
  await expect(page.getByText(NO_STYLE_REASON).filter({ visible: true })).toBeVisible();
  await expectClearOfPlayer();

  await tries.getByRole('button', { name: EXAMPLE_ROAD_TRIP.label }).click();
  await expect(generateButton(page)).toBeEnabled();
  await expectClearOfPlayer();
  expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
});
