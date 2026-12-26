import { randomUUID } from 'node:crypto';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { API_URL, E2E_WEB_ORIGIN } from '../support/env';
import { allFlags, stubFlags } from '../support/flagsMock';

const test = mergeTests(qaTest, mediaTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-speech';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };

const USER_PROFILE_URL = /\/users\/user_/;
const SPEECH_POST_URL = /\/generate\/audio\/speech\/?$/;
const MANIFEST_MODULE_URL = /\/src\/utils\/voiceSamples\.ts/;
const MANIFEST_LITERAL = /VOICE_SAMPLES\s*=\s*\{[^}]*\}/;
const CLIP_PATH = '/voice-samples/inworld/Dennis.mp3';
const DENNIS_MANIFEST = { 'inworld:Dennis': CLIP_PATH };
const CLIP_SECONDS = 20;
const CLIP_SAMPLE_RATE = 8000;

// Independent literals from the redesign spec and product copy, not read back from the app.
const NO_PREVIEW = 'Preview not available';
const INWORLD_VOICES = ['Ashley', 'Dennis', 'Alex', 'Darlene'];
const INWORLD_2 = 'Inworld TTS 2.0';
const MINIMAX_HD = 'Minimax Speech 2.8 HD';
const CHATTERBOX = 'Chatterbox Turbo';
const SCRIPT_CHARS = 1000;
// ceil(usd per 1,000 chars x 200 credits per USD): 0.025 USD and 0.10 USD.
const INWORLD_2_COST = 5;
const MINIMAX_HD_COST = 20;
const MAX_BAND_PX = 24;
const MIN_VISIBLE_CARDS = 3;
const EDGE_TOLERANCE_PX = 1;

/** One saved read, so the page opens as the split and not as the first-run hero. */
const SAVED_SPEECH: MediaAssetDto = {
  id: `e2e-saved-speech-${RUN}`,
  type: 'audio',
  feature: FeatureType.SPEECH,
  modelKey: 'INWORLD_TTS_2',
  title: `Voicemail greeting ${RUN}`,
  url: `${E2E_WEB_ORIGIN}/e2e-media/sample.mp3`,
  durationSec: 1,
  creditsCharged: 1,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

/** A silent mono PCM clip, long enough that playback is still running when asserted. */
function silentWav(seconds: number): Buffer {
  const data = CLIP_SAMPLE_RATE * seconds;
  const wav = Buffer.alloc(44 + data, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + data, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(CLIP_SAMPLE_RATE, 24);
  wav.writeUInt32LE(CLIP_SAMPLE_RATE, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(data, 40);
  return wav;
}

/** Every request that would generate speech or reach a TTS provider. */
function isGenerationOrTts(url: string): boolean {
  const { origin, host, pathname } = new URL(url);
  if (/replicate|inworld|minimax/i.test(host)) return true;
  return origin === new URL(API_URL).origin && /\/generate\/|tts|speech/i.test(pathname);
}

function recordGenerationRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'OPTIONS' && isGenerationOrTts(request.url())) {
      seen.push(`${request.method()} ${request.url()}`);
    }
  });
  return seen;
}

/** Keeps a handle on the detached audio elements the player creates. */
async function probeAudio(page: Page) {
  await page.addInitScript(() => {
    const elements = new Set<HTMLMediaElement>();
    (window as unknown as { __audio: Set<HTMLMediaElement> }).__audio = elements;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function probedPlay(this: HTMLMediaElement) {
      elements.add(this);
      return play.call(this);
    };
  });
}

const audioState = (page: Page) =>
  page.evaluate(() =>
    [...(window as unknown as { __audio: Set<HTMLMediaElement> }).__audio].map((el) => ({
      path: new URL(el.src).pathname,
      paused: el.paused,
      time: el.currentTime,
    })),
  );

const editor = (page: Page) => page.getByRole('textbox', { name: 'Speech text' });
const strip = (page: Page) => page.getByTestId('voice-strip');
const cards = (page: Page) => strip(page).getByTestId('voice-option');
const card = (page: Page, voiceId: string) =>
  strip(page).locator(`[data-testid="voice-option"][data-voice="${voiceId}"]`);
const generate = (page: Page) => page.getByTestId('studio-generate').filter({ visible: true });
const modelPill = (page: Page) =>
  page.getByRole('button', { name: /^Model:/ }).filter({ visible: true });
const pickerDialog = (page: Page) => page.getByRole('dialog', { name: 'Choose a speech model' });
const useModel = (page: Page) => pickerDialog(page).getByTestId('media-model-use');

/** Serves the sample map as `entries`, whatever clips the owner has recorded since. */
async function openStudio(page: Page, entries: Record<string, string>) {
  let served = false;
  await page.route(MANIFEST_MODULE_URL, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    expect(source).toMatch(MANIFEST_LITERAL);
    served = true;
    await route.fulfill({
      response,
      body: source.replace(MANIFEST_LITERAL, `VOICE_SAMPLES = ${JSON.stringify(entries)}`),
    });
  });
  await page.route('**/voice-samples/**', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(CLIP_SECONDS) }),
  );
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/audio/speech'),
  ]);
  await clerk.loaded({ page });
  await expect(editor(page)).toBeVisible();
  await expect(page.getByText(SAVED_SPEECH.title)).toBeVisible();
  expect(served, 'the voice manifest was not stubbed').toBe(true);
}

/** One input event, like a paste, so long scripts stay fast. */
async function typeScript(page: Page, length: number) {
  const head = `Take ${RUN} `;
  const text = `${head}${'word '.repeat(length).slice(0, length - head.length - 1)}a`;
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
}

async function highlightModel(page: Page, label: string) {
  await pickerDialog(page).getByRole('option').filter({ hasText: label }).click();
  await expect(pickerDialog(page).getByRole('heading', { name: label, exact: true })).toBeVisible();
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

/** True when nothing paints over the element at its centre or just inside its corners. */
const isUncovered = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const inset = 6;
    const xs = [box.left + inset, box.left + box.width / 2, box.right - inset];
    const ys = [box.top + inset, box.top + box.height / 2, box.bottom - inset];
    return xs.every((x) => ys.every((y) => el.contains(document.elementFromPoint(x, y))));
  });

/** Asserts every card showing in the row is whole, uncovered and above the Generate bar. */
async function expectStripFullyVisible(page: Page) {
  const list = await boxOf(strip(page).getByTestId('voice-list'));
  const column = await boxOf(page.getByTestId('studio-compose'));
  const bar = await boxOf(page.getByTestId('speech-action-row'));
  const showing: Locator[] = [];
  for (const entry of await cards(page).all()) {
    const box = await boxOf(entry);
    const overlap = Math.min(box.x + box.width, list.x + list.width) - Math.max(box.x, list.x);
    if (overlap > EDGE_TOLERANCE_PX) showing.push(entry);
  }
  expect(showing.length).toBeGreaterThanOrEqual(MIN_VISIBLE_CARDS);

  for (const entry of showing) {
    const box = await boxOf(entry);
    expect(box.x).toBeGreaterThanOrEqual(Math.max(list.x, column.x) - EDGE_TOLERANCE_PX);
    expect(box.x + box.width).toBeLessThanOrEqual(
      Math.min(list.x + list.width, column.x + column.width) + EDGE_TOLERANCE_PX,
    );
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + EDGE_TOLERANCE_PX);
    await expect(entry).toBeInViewport({ ratio: 1 });
    await expect(entry.getByTestId('voice-traits')).toBeInViewport({ ratio: 1 });
    await expect(entry.getByTestId('voice-audition')).toBeInViewport({ ratio: 1 });
    expect(await isUncovered(entry), 'a voice card is covered').toBe(true);
  }

  const selected = cards(page).filter({ has: page.locator('input:checked') });
  await expect(selected).toHaveCount(1);
  await expect(selected).toBeInViewport({ ratio: 1 });
  await expect(selected.getByTestId('voice-cast')).toHaveCSS('opacity', '1');
  await expect(selected.getByTestId('voice-outline')).toHaveCSS('opacity', '1');
}

/** Line count and clipping of a button's own label. */
const labelLayout = (locator: Locator) =>
  locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = Array.from(range.getClientRects()).map((rect) => Math.round(rect.top));
    return { lines: new Set(tops).size, overflow: el.scrollWidth - el.clientWidth };
  });

/**
 * The tallest vertical stretch of the details pane with nothing painted in it, including the space
 * after the last content. Text, icons, filled or ringed boxes and divider lines count as content.
 */
const tallestBand = (details: Locator) =>
  details.evaluate((article) => {
    const pane = article.parentElement!;
    const origin = pane.getBoundingClientRect().top - pane.scrollTop;
    const spans: [number, number][] = [];
    const add = (top: number, bottom: number) => spans.push([top - origin, bottom - origin]);

    for (const el of Array.from(pane.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const style = getComputedStyle(el);
      const painted =
        el.matches('img, svg, button') ||
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        style.boxShadow !== 'none';
      if (painted) add(box.top, box.bottom);
      if (parseFloat(style.borderTopWidth) > 0) add(box.top, box.top + 1);
    }
    const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width > 1) add(rect.top, rect.bottom);
      }
    }

    spans.sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let tallest = 0;
    for (const [top, bottom] of spans) {
      tallest = Math.max(tallest, top - covered);
      covered = Math.max(covered, bottom);
    }
    return Math.round(Math.max(tallest, pane.scrollHeight - covered));
  });

test.use({ viewport: VIEWPORT_DESKTOP });

// Requesting the stub here installs the paid-POST intercepts before any test body runs.
test.beforeEach(async ({ page, mediaGenerationStub }) => {
  await stubFlags(page, allFlags(true));
  await mediaGenerationStub.stubLibrary([SAVED_SPEECH]);
});

test(
  'stubbed manifest voice plays through the bottom player with zero generate or TTS requests',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    const requests = recordGenerationRequests(page);
    await probeAudio(page);
    await openStudio(page, DENNIS_MANIFEST);
    await expect(page.getByTestId('mini-player')).toHaveCount(0);

    await card(page, 'Dennis').getByRole('button', { name: 'Preview Dennis' }).click();

    await expect(page.getByTestId('mini-player-title')).toHaveText('Dennis');
    await expect(page.getByTestId('mini-player')).toContainText(`Voice preview · ${INWORLD_2}`);
    await expect
      .poll(async () => (await audioState(page)).map(({ path, paused }) => ({ path, paused })))
      .toEqual([{ path: CLIP_PATH, paused: false }]);
    await expect.poll(async () => (await audioState(page))[0]?.time ?? 0).toBeGreaterThan(0);
    // Auditioning is not casting.
    await expect(card(page, 'Ashley').getByRole('radio')).toBeChecked();
    await shot(page, 'audition-playing');

    await card(page, 'Dennis').getByRole('button', { name: 'Pause preview of Dennis' }).click();
    await expect.poll(async () => (await audioState(page))[0]?.paused).toBe(true);
    expect(requests).toEqual([]);
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'voice without a manifest entry is disabled with "Preview not available"',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openStudio(page, DENNIS_MANIFEST);
    await expect(card(page, 'Dennis').getByTestId('voice-audition')).toBeEnabled();

    const silent = card(page, 'Alex');
    const audition = silent.getByRole('button', { name: `${NO_PREVIEW} for Alex` });
    await expect(audition).toBeDisabled();
    await expect(audition).toHaveAttribute('title', NO_PREVIEW);
    await expect(silent.getByRole('radio')).not.toBeChecked();
    await expect(silent.getByRole('radio')).toHaveAccessibleDescription(NO_PREVIEW);
    const hint = silent.getByText(NO_PREVIEW, { exact: true });
    await expect(hint).toBeVisible();
    await expect(hint).toHaveCSS('opacity', '1');
    await shot(page, 'no-preview');
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'empty manifest renders and every audition is disabled',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await openStudio(page, {});
    await expect(cards(page)).toHaveCount(INWORLD_VOICES.length);

    for (const voiceId of INWORLD_VOICES) {
      await expect(
        card(page, voiceId).getByRole('button', { name: `${NO_PREVIEW} for ${voiceId}` }),
      ).toBeDisabled();
    }
    await shot(page, 'empty-manifest');
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'selected voice id reaches the speech request unchanged',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    const requests = recordGenerationRequests(page);
    await openStudio(page, {});
    await typeScript(page, SCRIPT_CHARS);
    const send = async () => {
      const posted = page.waitForRequest(
        (req) => req.method() === 'POST' && SPEECH_POST_URL.test(req.url()),
      );
      await generate(page).click();
      return (await posted).postDataJSON() as { modelKey: string; voice: string };
    };

    await card(page, 'Darlene').getByRole('radio').check();
    expect(await send()).toMatchObject({ modelKey: 'INWORLD_TTS_2', voice: 'Darlene' });
    await expect(page.getByTestId('track-row').filter({ hasText: 'E2E stub asset' })).toBeVisible();

    // Minimax's id differs from the label on its card, so a label sent by mistake would show.
    await modelPill(page).click();
    await highlightModel(page, MINIMAX_HD);
    await useModel(page).click();
    await expect(card(page, 'English_Wiselady')).toContainText('English Wiselady');
    await expect(card(page, 'English_Wiselady').getByRole('radio')).toBeChecked();
    expect(await send()).toMatchObject({
      modelKey: 'MINIMAX_SPEECH_28_HD',
      voice: 'English_Wiselady',
    });

    // Also shows the recorder used by the audition test does see a speech request.
    expect(requests).toHaveLength(2);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(2);
  },
);

test(
  'voice strip fully visible at 1440x900',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await openStudio(page, DENNIS_MANIFEST);
    // Long enough that the script surface has to stop growing.
    await typeScript(page, SCRIPT_CHARS * 2);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    await expectStripFullyVisible(page);
    await shot(page, 'strip-default-1440');

    await card(page, 'Dennis').getByRole('button', { name: 'Preview Dennis' }).click();
    await expect(page.getByTestId('mini-player-title')).toHaveText('Dennis');
    await expect(page.getByTestId('mini-player')).toBeInViewport({ ratio: 1 });
    await expectStripFullyVisible(page);
    await shot(page, 'strip-audition-1440');
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  '"Use model" on one line at 1440 and 375',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await openStudio(page, {});
    await typeScript(page, SCRIPT_CHARS);

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      await page.setViewportSize(viewport);
      await modelPill(page).click();
      await highlightModel(page, MINIMAX_HD);
      const button = useModel(page);
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect(button).toHaveCSS('white-space', 'nowrap');
      expect(await labelLayout(button)).toEqual({ lines: 1, overflow: 0 });
      await shot(page, `use-model-${viewport.width}`);
      await page.keyboard.press('Escape');
      await expect(pickerDialog(page)).toHaveCount(0);
    }
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);

test(
  'the speech model picker details pane shows mini voice cards and live cost with no empty band over 24 px',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await openStudio(page, {});
    await typeScript(page, SCRIPT_CHARS);
    await modelPill(page).click();
    const details = pickerDialog(page).getByTestId('media-model-details');
    const minis = details.getByTestId('voice-mini');
    const cost = details.getByTestId('media-model-cost');

    await highlightModel(page, INWORLD_2);
    await expect(minis).toHaveCount(INWORLD_VOICES.length);
    await expect(minis).toContainText(INWORLD_VOICES);
    await expect(cost).toContainText(`${INWORLD_2_COST} credits for this script`);
    await expect.poll(() => tallestBand(details)).toBeLessThanOrEqual(MAX_BAND_PX);
    await shot(page, 'picker-inworld');

    await highlightModel(page, MINIMAX_HD);
    await expect(minis).toHaveCount(1);
    await expect(minis).toContainText(['English Wiselady']);
    await expect(cost).toContainText(`${MINIMAX_HD_COST} credits for this script`);
    await expect.poll(() => tallestBand(details)).toBeLessThanOrEqual(MAX_BAND_PX);
    await shot(page, 'picker-minimax');

    await highlightModel(page, CHATTERBOX);
    await expect(minis.filter({ hasText: 'Andy' })).toHaveCount(1);
    await expect.poll(() => tallestBand(details)).toBeLessThanOrEqual(MAX_BAND_PX);
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);
