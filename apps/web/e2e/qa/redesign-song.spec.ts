import { randomUUID } from 'node:crypto';

import { mergeTests, type Locator, type Page } from '@playwright/test';
import type { MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { allFlags, stubFlags } from '../support/flagsMock';
import {
  expectLyrics,
  generateButton,
  lyricsPart,
  openSongStudio,
  SAVED_SONG,
  styleField,
  writeLyrics,
} from '../support/songStudio';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-song';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
// Independent literals from the redesign spec and product copy, not read back from the app.
const COMPOSER_COLUMN_PX = 520;
const STRIP_MAX_ROWS = 2;
const EDGE_TOLERANCE_PX = 1;
const HISTORY_STEPS = 50;
const STEPS_BEFORE_TYPING = 8;
const LYRICS_MAX = 3000;
// WCAG 1.4.3, small text.
const MIN_CONTRAST = 4.5;
const OVER_BUDGET_MESSAGE = 'Lyrics are over 3000 characters. Use Condense to shorten them.';
const STYLE = 'warm indie folk, acoustic guitar, hopeful';

const SONG_PARTS = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'];
const PART_LABELS = [
  'Intro',
  'Verse 1',
  'Chorus',
  'Verse 2',
  'Chorus',
  'Bridge',
  'Chorus',
  'Outro',
];

const DETAIL_LINE = `Paper lanterns over the harbour ${RUN}`;
const DETAIL_SONG: MediaAssetDto = {
  ...SAVED_SONG,
  id: `e2e-song-detail-${RUN}`,
  title: `Harbour lights ${RUN}`,
  prompt: 'dream pop, slow, shimmering synths',
  lyrics: `[Verse]\n${DETAIL_LINE}\n\n[Chorus]\nStay till the tide comes in`,
};

const tags = (page: Page) => page.getByTestId('structure-tag');
const blocks = (page: Page) => page.getByTestId('lyrics-block');
const undoButton = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true });
const redoButton = (page: Page) => page.getByRole('button', { name: 'Redo', exact: true });
const counter = (page: Page) => page.getByTestId('lyrics-counter');

async function addSection(page: Page, type: 'verse' | 'chorus' | 'bridge') {
  await page.getByTestId('structure-add').click();
  await page.getByTestId(`structure-add-${type}`).click();
}

async function expectParts(page: Page, labels: string[]) {
  await expect(tags(page)).toHaveText(labels);
}

/** Focus sits on the button first: undoing can remove the textarea that held it. */
async function pressHistoryShortcut(page: Page, button: Locator, shortcut: string) {
  await button.focus();
  await page.keyboard.press(shortcut);
}

async function repeat(times: number, action: () => Promise<void>) {
  for (let step = 0; step < times; step += 1) await action();
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });
}

/** A verse whose tagged string (`[Verse]\n` + body) is exactly `total` characters long. */
const verseOfLength = (total: number) => {
  const length = total - '[Verse]\n'.length;
  // Spaced words, ending on a letter so nothing is trimmed away.
  return `[Verse]\n${`${'la '.repeat(length).slice(0, length - 1)}a`}`;
};

/** WCAG contrast of an element's text against the nearest painted background. Runs in the page. */
function contrastRatio(element: Element): number {
  const luminance = (color: string) => {
    const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((value) => {
      const channel = Number(value) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let node: Element | null = element;
  while (node && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') {
    node = node.parentElement;
  }
  const text = luminance(getComputedStyle(element).color);
  const back = luminance(getComputedStyle(node ?? document.body).backgroundColor);
  return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
}

test.use({ viewport: VIEWPORT_DESKTOP });

// Requesting the stub here installs the paid-POST intercepts before any test body runs.
test.beforeEach(async ({ page, mediaGenerationStub }) => {
  await stubFlags(page, allFlags(true));
  await mediaGenerationStub.stubLibrary([DETAIL_SONG]);
  await openSongStudio(page);
});

test.afterEach(async ({ mediaGenerationStub }) => {
  expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
});

test(
  'add, reorder, delete a section and undo/redo 50 steps',
  { tag: '@critical' },
  async ({ page }) => {
    await expect(tags(page)).toHaveCount(0);
    await expect(undoButton(page)).toBeDisabled();
    await expect(redoButton(page)).toBeDisabled();

    // Steps 1-6: three parts, each with its words.
    await addSection(page, 'verse');
    await lyricsPart(page, 'Verse 1').fill('Alpha');
    await addSection(page, 'chorus');
    await lyricsPart(page, 'Chorus').fill('Bravo');
    await addSection(page, 'bridge');
    await lyricsPart(page, 'Bridge').fill('Charlie');
    await expectParts(page, ['Verse 1', 'Chorus', 'Bridge']);
    await expectLyrics(page, '[Verse]\nAlpha\n\n[Chorus]\nBravo\n\n[Bridge]\nCharlie');

    // Step 7: reorder from the keyboard.
    await page.getByRole('button', { name: 'Move Bridge', exact: true }).press('ArrowUp');
    await expectParts(page, ['Verse 1', 'Bridge', 'Chorus']);
    await expectLyrics(page, '[Verse]\nAlpha\n\n[Bridge]\nCharlie\n\n[Chorus]\nBravo');
    await shot(page, 'reordered');

    // Step 8: delete.
    await page.getByRole('button', { name: 'Delete Chorus', exact: true }).click();
    await expectParts(page, ['Verse 1', 'Bridge']);
    await expect(blocks(page)).toHaveCount(2);
    await expectLyrics(page, '[Verse]\nAlpha\n\n[Bridge]\nCharlie');

    // Steps 9-50: alternating parts, so no two edits merge into one undo step.
    const typed = HISTORY_STEPS - STEPS_BEFORE_TYPING;
    for (let step = 1; step <= typed; step += 1) {
      await lyricsPart(page, step % 2 ? 'Verse 1' : 'Bridge').fill(`line ${step}`);
    }
    const final = `[Verse]\nline ${typed - 1}\n\n[Bridge]\nline ${typed}`;
    await expectLyrics(page, final);

    await pressHistoryShortcut(page, undoButton(page), 'ControlOrMeta+z');
    await expectLyrics(page, `[Verse]\nline ${typed - 1}\n\n[Bridge]\nline ${typed - 2}`);
    await repeat(typed - 1, () => undoButton(page).click());
    await expectLyrics(page, '[Verse]\nAlpha\n\n[Bridge]\nCharlie');
    await repeat(STEPS_BEFORE_TYPING, () => undoButton(page).click());
    await expectLyrics(page, '');
    await expect(tags(page)).toHaveCount(0);
    await expect(undoButton(page)).toBeDisabled();
    await shot(page, 'undone-50');

    await pressHistoryShortcut(page, redoButton(page), 'Shift+ControlOrMeta+z');
    await expectParts(page, ['Verse 1']);
    await repeat(HISTORY_STEPS - 1, () => redoButton(page).click());
    await expectLyrics(page, final);
    await expectParts(page, ['Verse 1', 'Bridge']);
    await expect(redoButton(page)).toBeDisabled();
    await shot(page, 'redone-50');
  },
);

test(
  'structure strip unclipped at 520 px in a 1440 viewport',
  { tag: '@high' },
  async ({ page }) => {
    await writeLyrics(page, SONG_PARTS.map((part) => `[${part}]\nla la`).join('\n\n'));
    await expect(tags(page)).toHaveText(PART_LABELS);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const column = await boxOf(page.getByTestId('studio-compose'));
    expect(column.width).toBe(COMPOSER_COLUMN_PX);
    const tokens = [...(await tags(page).all()), page.getByTestId('structure-add')];
    expect(tokens).toHaveLength(PART_LABELS.length + 1);

    // Tokens on one row differ by sub-pixels; a new row starts a whole token lower.
    const rowTops: number[] = [];
    for (const token of tokens) {
      await expect(token).toBeInViewport({ ratio: 1 });
      const box = await boxOf(token);
      expect(box.x).toBeGreaterThanOrEqual(column.x - EDGE_TOLERANCE_PX);
      expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + EDGE_TOLERANCE_PX);
      if (!rowTops.some((top) => Math.abs(top - box.y) < box.height / 2)) rowTops.push(box.y);
    }
    expect(rowTops.length).toBeLessThanOrEqual(STRIP_MAX_ROWS);

    for (const [index, label] of PART_LABELS.entries()) {
      const clippedPx = await tags(page)
        .nth(index)
        .getByText(label, { exact: true })
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(clippedPx, `"${label}" is cut off`).toBeLessThanOrEqual(0);
    }
    await shot(page, 'strip-1440');
  },
);

test('budget counter and over-budget message', { tag: '@high' }, async ({ page }) => {
  await styleField(page).fill(STYLE);
  await writeLyrics(page, verseOfLength(LYRICS_MAX));
  await expect(counter(page)).toHaveText(`${LYRICS_MAX} / ${LYRICS_MAX}`);
  await expect(generateButton(page)).toBeEnabled();
  const condense = page.getByTestId('lyrics-ai-fit');
  await expect(condense).toBeDisabled();

  const verse = lyricsPart(page, 'Verse 1');
  await verse.fill(`${await verse.inputValue()}a`);
  await expect(counter(page)).toHaveText(`${LYRICS_MAX + 1} / ${LYRICS_MAX}`);
  await expect(generateButton(page)).toBeDisabled();
  await expect(generateButton(page)).toHaveAccessibleDescription(OVER_BUDGET_MESSAGE);
  await expect(condense).toBeEnabled();
  await counter(page).scrollIntoViewIfNeeded();
  await shot(page, 'over-budget-1440');

  await page.setViewportSize(VIEWPORT_PHONE);
  const reason = page.getByTestId('mobile-generate-reason');
  await expect(reason).toHaveText(OVER_BUDGET_MESSAGE);
  await expect(reason).toBeInViewport({ ratio: 1 });
  await shot(page, 'over-budget-375');
});

test('over-budget message is visible on desktop', { tag: '@high' }, async ({ page }) => {
  await styleField(page).fill(STYLE);
  await writeLyrics(page, verseOfLength(LYRICS_MAX + 1));
  await expect(counter(page)).toHaveText(`${LYRICS_MAX + 1} / ${LYRICS_MAX}`);
  await expect(generateButton(page)).toHaveAccessibleDescription(OVER_BUDGET_MESSAGE);

  // A screen-reader-only node is 1px wide, which `toBeVisible` would accept.
  await expect
    .poll(async () => {
      const widths = await page
        .getByText(OVER_BUDGET_MESSAGE)
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
      return Math.max(0, ...widths);
    })
    .toBeGreaterThan(EDGE_TOLERANCE_PX);
  const reason = page.getByTestId('song-disabled-reason').filter({ visible: true });
  // Pinned with Generate, so it stays in sight however long the lyrics are.
  await expect(reason).toBeInViewport({ ratio: 1 });
  expect(await reason.evaluate(contrastRatio)).toBeGreaterThanOrEqual(MIN_CONTRAST);
});

test('over-budget counter stays readable', { tag: '@high' }, async ({ page }) => {
  // Control: under the limit the same measurement passes, so a failure below is the colour.
  await writeLyrics(page, '[Verse]\nla la');
  await expect
    .poll(() => counter(page).evaluate(contrastRatio))
    .toBeGreaterThanOrEqual(MIN_CONTRAST);

  await lyricsPart(page, 'Verse 1').fill(verseOfLength(LYRICS_MAX + 1).slice('[Verse]\n'.length));
  await expect(counter(page)).toHaveText(`${LYRICS_MAX + 1} / ${LYRICS_MAX}`);

  await expect
    .poll(() => counter(page).evaluate(contrastRatio))
    .toBeGreaterThanOrEqual(MIN_CONTRAST);
});

test('open track detail by Enter', { tag: '@medium' }, async ({ page }) => {
  const row = page.getByTestId('track-row').filter({ hasText: DETAIL_SONG.title });
  const title = row.getByTestId('track-row-title');
  await expect(page.getByTestId('track-detail')).toHaveCount(0);
  await title.press('Enter');

  const detail = page.getByTestId('track-detail');
  await expect(title).toHaveAttribute('aria-expanded', 'true');
  await expect(detail.getByRole('heading', { name: DETAIL_SONG.title })).toBeVisible();
  await expect(detail.getByRole('listitem').filter({ hasText: 'dream pop' })).toBeVisible();
  await expect(detail.getByText(DETAIL_LINE)).toBeVisible();
  await expect(detail.getByTestId('track-detail-edit')).toBeVisible();
  // Enter on the title opens details; it must not start playback like a row click does.
  await expect(page.getByTestId('mini-player')).toHaveCount(0);
  await detail.scrollIntoViewIfNeeded();
  await shot(page, 'track-detail');

  await title.press('Enter');
  await expect(detail).toHaveCount(0);
  await expect(title).toHaveAttribute('aria-expanded', 'false');
});

test('lyric sections survive a reload', { tag: '@medium' }, async ({ page }) => {
  const lyrics = `[Verse]\nKept verse ${RUN}\n\n[Chorus]\nKept chorus ${RUN}`;
  await writeLyrics(page, lyrics);
  await expectLyrics(page, lyrics);

  await page.reload();

  await expectParts(page, ['Verse 1', 'Chorus']);
  await expect(lyricsPart(page, 'Verse 1')).toHaveValue(`Kept verse ${RUN}`);
  await expect(lyricsPart(page, 'Chorus')).toHaveValue(`Kept chorus ${RUN}`);
});

test.describe('phone', () => {
  test.use({ viewport: VIEWPORT_PHONE });

  test(
    '375 Generate bar inside viewport at the end of long lyrics',
    { tag: '@high' },
    async ({ page }) => {
      const verses = Array.from(
        { length: 8 },
        (_, part) => `[Verse]\n${`line of part ${part + 1}\n`.repeat(8).trim()}`,
      );
      await styleField(page).fill(STYLE);
      await writeLyrics(page, verses.join('\n\n'));
      await expect(blocks(page)).toHaveCount(verses.length);

      const lastVerse = lyricsPart(page, `Verse ${verses.length}`);
      await lastVerse.focus();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

      const bar = page.getByTestId('mobile-generate-bar');
      const generate = bar.getByTestId('studio-generate');
      await expect(generate).toBeInViewport({ ratio: 1 });
      await expect(generate).toBeEnabled();
      // Trial click fails if anything covers the button.
      await generate.click({ trial: true });
      await shot(page, 'mobile-bar-scroll-end');

      await lastVerse.scrollIntoViewIfNeeded();
      await lastVerse.press('ControlOrMeta+ArrowDown');
      await expect(generate).toBeInViewport({ ratio: 1 });
      await shot(page, 'mobile-bar-last-verse');
    },
  );
});
