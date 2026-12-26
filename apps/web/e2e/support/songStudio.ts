import { clerk } from '@clerk/testing/playwright';
import { expect, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { E2E_WEB_ORIGIN } from './env';

const USER_PROFILE_URL = /\/users\/user_/;
const SONG_PATH = '/audio/song';
const DRAFT_STORAGE_KEY = 'visual-ai-media-draft';

// Minimax Music 2.6: ceil(0.15 USD x 200 credits per USD), independent of the app's cost function.
export const SONG_COST = 30;
export const STUB_ASSET_TITLE = 'E2E stub asset';

/** One saved song, so the page opens as the split and not as the first-run hero. */
export const SAVED_SONG: MediaAssetDto = {
  id: 'e2e-saved-song',
  type: 'audio',
  feature: FeatureType.SONG,
  modelKey: 'MINIMAX_MUSIC_26',
  title: 'Windows down to Lonavala',
  url: `${E2E_WEB_ORIGIN}/e2e-media/sample.mp3`,
  durationSec: 1,
  creditsCharged: SONG_COST,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

export const styleField = (page: Page) => page.getByLabel('Style', { exact: true });

export async function openSongStudio(page: Page) {
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto(SONG_PATH),
  ]);
  await clerk.loaded({ page });
  await expect(styleField(page)).toBeVisible();
}

/** Fills the blank page as a paste would; tag lines become labelled parts when it loses focus. */
export async function writeLyrics(page: Page, lyrics: string) {
  const blankPage = page.getByLabel('Lyrics', { exact: true });
  await blankPage.fill(lyrics);
  await blankPage.blur();
}

export async function fillSong(page: Page, draft: { style: string; lyrics: string }) {
  await writeLyrics(page, draft.lyrics);
  await styleField(page).fill(draft.style);
}

/** The words of one labelled part, e.g. `Verse 1` or `Chorus`. */
export const lyricsPart = (page: Page, label: string) =>
  page.getByLabel(`${label} lyrics`, { exact: true });

/** The parts are a view of one string; the persisted draft holds that string, tags included. */
export async function expectLyrics(page: Page, lyrics: string) {
  await expect
    .poll(() =>
      page.evaluate((key) => {
        const stored = localStorage.getItem(key);
        return stored ? (JSON.parse(stored) as { lyrics: string }).lyrics : null;
      }, DRAFT_STORAGE_KEY),
    )
    .toBe(lyrics);
}

/** The composer and the phone bar each render these; only one of each is on screen. */
export const generateButton = (page: Page) =>
  page.getByTestId('studio-generate').filter({ visible: true });

export const modelPill = (page: Page) =>
  page.getByRole('button', { name: /^Model:/ }).filter({ visible: true });

export const resultRow = (page: Page) =>
  page.getByTestId('track-row').filter({ hasText: STUB_ASSET_TITLE });
