import { randomUUID } from 'node:crypto';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { readCredits } from '../support/proPerksSeed';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const RUN = randomUUID().slice(0, 8);
const USER_PROFILE_URL = /\/users\/user_/;
const SPEECH_PATH = '/audio/speech';
const MUSIC_PATH = '/audio/music';
const SPEECH_POST_URL = /\/generate\/audio\/speech\/?$/;
const WIDTH_PHONE = 375;
const HEIGHT_PHONE = 812;
const WIDTH_DESKTOP = 1440;
const HEIGHT_DESKTOP = 900;
const NO_SPEECH_REASON = 'Add some words to speak. Tags alone make no sound.';
const MIN_TAP_PX = 44;
/** Cue buttons beside the script, before More. */
const QUICK_CUE_COUNT = 6;
/** Everything Inworld TTS 2.0 performs: 6 sounds and 18 directions. */
const INWORLD_2_CUE_COUNT = 24;
const INWORLD_VOICE_COUNT = 4;
const MAX_TAB_PRESSES = 150;
const VOICE_SAMPLES_MODULE_URL = /\/src\/utils\/voiceSamples\.ts/;
const PREVIEW_VOICE_KEY = 'inworld:Dennis';
const PREVIEW_VOICE_NAME = 'Dennis';
const NO_CREDITS_USED = 'No credits were used.';
const STUB_ASSET_TITLE = 'E2E stub asset';

// Model labels as shown in the picker and on the model pill.
const INWORLD_2 = 'Inworld TTS 2.0';
const INWORLD_15 = 'Inworld TTS 1.5 Max';
const MINIMAX_HD = 'Minimax Speech 2.8 HD';
const CHATTERBOX = 'Chatterbox Turbo';

/** One saved read, so the page opens as the split and not as the first-run hero. */
const SAVED_SPEECH: MediaAssetDto = {
  id: 'e2e-saved-speech',
  type: 'audio',
  feature: FeatureType.SPEECH,
  modelKey: 'INWORLD_TTS_2',
  title: 'Voicemail greeting',
  url: `${E2E_WEB_ORIGIN}/e2e-media/sample.mp3`,
  durationSec: 1,
  creditsCharged: 1,
  saved: true,
  createdAt: '2026-01-05T09:00:00.000Z',
};

/** Plays from the music page, so the player is already open when Speech first loads. */
const SAVED_MUSIC: MediaAssetDto = {
  ...SAVED_SPEECH,
  id: 'e2e-saved-music',
  feature: FeatureType.MUSIC,
  modelKey: 'LYRIA_2',
  title: 'Rain on the tin roof',
};

// Independent of the app's cost function: ceil(usd per 1,000 chars x chars / 1,000 x 200 credits per USD).
const INWORLD_2_COST_1000_CHARS = 5; // 0.025 USD
const MINIMAX_HD_COST_1000_CHARS = 20; // 0.10 USD
const SCRIPT_CHARS = 1000;
const CHATTERBOX_LIMIT = 500;
const NEAR_LIMIT_CHARS = 460;
const OVER_LIMIT_CHARS = 510;
const PAUSE_RANGE_MESSAGE = 'Pause must be between 0.1 and 10 seconds.';

// Evidence PNGs land in the repo-level agent_docs/qa tree (playwright runs from apps/web).
const shotPath = (name: string) => `../../agent_docs/qa/speech-studio/${name}.png`;

/** A script of exactly `length` characters that is unique to this run. */
function script(length: number): string {
  const head = `Take ${RUN} `;
  return head + 'x'.repeat(length - head.length);
}

async function openSpeechStudio(page: Page) {
  await Promise.all([
    page.waitForResponse((res) => USER_PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto(SPEECH_PATH),
  ]);
  await clerk.loaded({ page });
  await expect(editor(page)).toBeVisible();
}

const editor = (page: Page) => page.getByRole('textbox', { name: 'Speech text' });
/** The composer and the phone bar each render these; only one of each is on screen. */
const generate = (page: Page) => page.getByTestId('studio-generate').filter({ visible: true });
const modelPill = (page: Page) =>
  page.getByRole('button', { name: /^Model:/ }).filter({ visible: true });
const resultRow = (page: Page) =>
  page.getByTestId('track-row').filter({ hasText: STUB_ASSET_TITLE });

async function chooseModel(page: Page, label: string) {
  await modelPill(page).click();
  const picker = page.getByTestId('media-model-picker');
  await picker.getByRole('option').filter({ hasText: label }).click();
  await picker.getByTestId('media-model-use').click();
  await expect(picker).toHaveCount(0);
}

const expectModel = (page: Page, label: string) => expect(modelPill(page)).toContainText(label);

const tagButton = (page: Page, tag: string) =>
  page.locator(`[data-testid="tag-insert"][data-tag="${tag}"]`);
/** The theme's danger colour, resolved the way the browser reports computed colours. */
const dangerColor = (page: Page) =>
  page.evaluate(() => {
    const [r, g, b] = getComputedStyle(document.documentElement)
      .getPropertyValue('--tw-danger')
      .trim()
      .split(/\s+/);
    return `rgb(${r}, ${g}, ${b})`;
  });
const chip = (page: Page, label: string) => page.getByRole('group', { name: `Tag: ${label}` });

/** Types into the editor as a paste would: one input event, so long scripts stay fast. */
async function typeScript(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
}

async function tabUntilFocused(page: Page, target: ReturnType<Page['getByTestId']>) {
  for (let presses = 0; presses < MAX_TAB_PRESSES; presses += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`target not reachable by keyboard within ${MAX_TAB_PRESSES} Tab presses`);
}

/** Cue buttons are drawn small with a larger touch area, so this probes what a finger would hit. */
function tapHeight(target: Locator): Promise<number> {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const middle = box.y + box.height / 2;
    const hits = (y: number) => el.contains(document.elementFromPoint(x, y));
    const reach = (step: number) => {
      let distance = 0;
      while (hits(middle + step * (distance + 1))) distance += 1;
      return distance;
    };
    return reach(-1) + reach(1) + 1;
  });
}

test.describe('speech studio', () => {
  test.beforeEach(async ({ page, mediaGenerationStub }) => {
    await mediaGenerationStub.stubLibrary([SAVED_SPEECH]);
    await openSpeechStudio(page);
  });

  test('@critical generate speech sends the text only and charges the server-computed cost once', async ({
    page,
    mediaGenerationStub,
    snap,
  }) => {
    const before = await readCredits(E2E_USER_ID);
    mediaGenerationStub.setVariant('slow', { credits: INWORLD_2_COST_1000_CHARS });
    const text = script(SCRIPT_CHARS);
    await typeScript(page, text);
    await expect(page.getByTestId('speech-counter')).toHaveText('1,000/2,000');
    await expect(generate(page)).toContainText(String(INWORLD_2_COST_1000_CHARS));
    await expect(page.getByTestId('advisor-estimate')).toHaveCount(0);

    const posted = page.waitForRequest((req) => SPEECH_POST_URL.test(req.url()));
    await generate(page).click();
    const body = (await posted).postDataJSON() as Record<string, unknown>;
    expect(body).toMatchObject({ modelKey: 'INWORLD_TTS_2', text });
    // The server recounts the text and prices it; the client never sends a quantity or a price.
    expect(Object.keys(body).filter((key) => /char|cost|credit|count/i.test(key))).toEqual([]);

    await expect(page.getByTestId('pending-row')).toBeVisible();
    await expect(resultRow(page)).toBeVisible();

    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    // The stub answers the POST, so the real API never ran: the stored balance cannot have moved.
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await snap('speech-success');
    await page.screenshot({ path: shotPath('success') });
  });

  test.describe('insufficient credits', () => {
    // The browser logs the deliberate 402 as a failed resource load.
    test.use({ expectedConsoleErrors: [/status of 402|→ 402/] });

    test('@critical insufficient credits opens the low-credits dialog and queues nothing', async ({
      page,
      mediaGenerationStub,
    }) => {
      mediaGenerationStub.setVariant('insufficient', {
        required: INWORLD_2_COST_1000_CHARS,
        available: 2,
      });
      const before = await readCredits(E2E_USER_ID);

      await typeScript(page, script(SCRIPT_CHARS));
      await generate(page).click();

      const dialog = page.getByRole('dialog', { name: 'Low credits' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`${INWORLD_2_COST_1000_CHARS} credits are required`);
      await expect(dialog).toContainText('2 credits available');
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

    await typeScript(page, script(SCRIPT_CHARS));
    await generate(page).click();

    const error = page.getByTestId('studio-error-state');
    await expect(error).toBeVisible();
    await expect(error).toContainText(NO_CREDITS_USED);
    await expect(resultRow(page)).toHaveCount(0);
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
    await page.screenshot({ path: shotPath('failure-no-charge') });
  });

  test('@high pause chip insert and range validation', async ({ page, mediaGenerationStub }) => {
    const before = await readCredits(E2E_USER_ID);
    mediaGenerationStub.setVariant('success', { credits: 1 });
    // Inworld 2 has no pause tag; 1.5 Max does (no tags in the text yet, so no dialog).
    await expect(tagButton(page, 'pause')).toHaveCount(0);
    await chooseModel(page, INWORLD_15);
    await expectModel(page, INWORLD_15);

    await editor(page).click();
    await page.keyboard.insertText(`Hello ${RUN} `);
    await tagButton(page, 'pause').click();
    const pause = chip(page, 'pause');
    await expect(pause).toHaveCount(1);
    const value = pause.getByLabel('Pause length in seconds');
    await expect(value).toHaveValue('1');

    for (const invalid of ['0.05', '10.1', '']) {
      await value.fill(invalid);
      await expect(pause.getByRole('alert')).toHaveText(PAUSE_RANGE_MESSAGE);
      await expect(value).toHaveCSS('outline-color', await dangerColor(page));
      await expect(value).toHaveAttribute('aria-invalid', 'true');
      await value.press('Enter');
      // Not applied: the chip still holds the rejected raw value while the error shows.
      await expect(pause.getByRole('alert')).toBeVisible();
    }
    await page.screenshot({ path: shotPath('pause-invalid') });

    // Both boundaries are valid.
    await value.fill('0.1');
    await expect(pause.getByRole('alert')).toBeHidden();
    await value.fill('10');
    await expect(pause.getByRole('alert')).toBeHidden();
    await value.fill('2.5');
    await value.press('Enter');
    await expect(chip(page, 'pause').getByLabel('Pause length in seconds')).toHaveValue('2.5');

    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText('world');

    const posted = page.waitForRequest((req) => SPEECH_POST_URL.test(req.url()));
    await generate(page).click();
    const body = (await posted).postDataJSON() as { modelKey: string; text: string };
    expect(body.modelKey).toBe('INWORLD_TTS_15_MAX');
    expect(body.text).toContain(`Hello ${RUN}`);
    expect(body.text).toContain('<break time="2.5s" />');
    expect(body.text).toContain('world');
    expect(body.text).not.toContain('0.05');
    await expect(resultRow(page)).toBeVisible();
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high model switch dialog convert and cancel', async ({ page, mediaGenerationStub }) => {
    const before = await readCredits(E2E_USER_ID);
    await editor(page).click();
    await page.keyboard.insertText(`Breathe in ${RUN} `);
    // Inworld 2 can express "breathe"; Minimax cannot.
    await tagButton(page, 'breathe').click();
    await expect(chip(page, 'breathe')).toHaveCount(1);

    // Cancel with the button: text and model stay.
    await chooseModel(page, MINIMAX_HD);
    const dialog = page.getByRole('dialog', { name: `Switch to ${MINIMAX_HD}?` });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('convert-dropped')).toContainText('breathe');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await page.screenshot({ path: shotPath('convert-dialog') });
    await page.getByTestId('convert-keep').click();
    await expect(dialog).toBeHidden();
    await expectModel(page, INWORLD_2);
    await expect(chip(page, 'breathe')).toHaveCount(1);
    await expect(modelPill(page)).toBeFocused();

    // Cancel with Escape: same result.
    await chooseModel(page, MINIMAX_HD);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expectModel(page, INWORLD_2);
    await expect(chip(page, 'breathe')).toHaveCount(1);

    // Convert applies the switch and drops the tag; Undo restores both.
    await chooseModel(page, MINIMAX_HD);
    await page.getByTestId('convert-apply').click();
    await expect(dialog).toBeHidden();
    await expectModel(page, MINIMAX_HD);
    await expect(chip(page, 'breathe')).toHaveCount(0);
    const banner = page.getByTestId('converted-banner');
    await expect(banner).toContainText(`Tags converted for ${MINIMAX_HD}.`);
    await expect(page.getByTestId('advisor-estimate')).toBeVisible();
    await page.screenshot({ path: shotPath('converted') });

    await banner.getByRole('button', { name: 'Undo' }).click();
    await expect(banner).toHaveCount(0);
    await expectModel(page, INWORLD_2);
    await expect(chip(page, 'breathe')).toHaveCount(1);
    await expect(editor(page)).toContainText(`Breathe in ${RUN}`);

    // A model that supports every tag in the text switches with no dialog.
    await chooseModel(page, INWORLD_15);
    await expectModel(page, INWORLD_15);
    await expect(dialog).toHaveCount(0);
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high over-limit text disables Generate and is not truncated', async ({
    page,
    mediaGenerationStub,
  }) => {
    const before = await readCredits(E2E_USER_ID);
    await chooseModel(page, CHATTERBOX);
    await expectModel(page, CHATTERBOX);

    const text = script(CHATTERBOX_LIMIT + 1);
    await typeScript(page, text);

    const counter = page.getByTestId('speech-counter');
    await expect(counter).toHaveText('501/500');
    await expect(counter).toHaveCSS('font-weight', '600');
    await expect(generate(page)).toBeDisabled();
    await expect(generate(page)).toHaveAccessibleDescription(/1 characters over the 500 limit/);
    // Never truncated: the editor still holds the whole script.
    await expect(editor(page)).toHaveText(text);
    await page.screenshot({ path: shotPath('over-limit') });

    // Backing off to the limit re-enables Generate.
    await editor(page).press('Backspace');
    await expect(counter).toHaveText('500/500');
    await expect(generate(page)).toBeEnabled();
    await expect(generate(page)).toHaveAccessibleDescription('');
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high a script of cues with no words shows why Generate is off', async ({
    page,
    mediaGenerationStub,
  }) => {
    const reason = page.getByTestId('speech-disabled-reason');
    const stripBottom = async () => {
      const box = await page.getByTestId('voice-strip').boundingBox();
      if (!box) throw new Error('voice strip is not on screen');
      return box.y + box.height;
    };
    await page.setViewportSize({ width: WIDTH_DESKTOP, height: HEIGHT_DESKTOP });
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await tagButton(page, 'laugh').click();

    await expect(generate(page)).toBeDisabled();
    await expect(reason).toHaveText(NO_SPEECH_REASON);
    await expect(reason).toBeInViewport({ ratio: 1 });
    // Screen-reader-only text is clipped to a 1px box.
    expect((await reason.boundingBox())?.height).toBeGreaterThan(1);
    const row = await page.getByTestId('speech-action-row').boundingBox();
    expect(await stripBottom()).toBeLessThanOrEqual(row?.y ?? 0);

    await editor(page).press('End');
    await page.keyboard.insertText(' hello');
    await expect(reason).toHaveCount(0);
    await expect(generate(page)).toBeEnabled();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
  });

  test('@high keyboard-only compose', async ({ page, mediaGenerationStub }) => {
    const before = await readCredits(E2E_USER_ID);
    mediaGenerationStub.setVariant('success', { credits: 1 });

    await tabUntilFocused(page, editor(page));
    await page.keyboard.type(`Keyboard take ${RUN} `);
    await expect(editor(page)).toContainText(`Keyboard take ${RUN}`);

    // The slash menu inserts a tag chip with the keyboard alone.
    await page.keyboard.type('/');
    await expect(page.getByTestId('tts-slash-menu')).toBeVisible();
    await expect(page.getByTestId('tts-slash-option').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('group', { name: /^Tag: / })).toHaveCount(1);

    await tabUntilFocused(page, generate(page));
    await expect(generate(page)).toBeEnabled();
    await expect(generate(page)).toHaveCSS('outline-style', 'solid');
    const posted = page.waitForRequest((req) => SPEECH_POST_URL.test(req.url()));
    await page.keyboard.press('Enter');
    expect(((await posted).postDataJSON() as { text: string }).text).toContain(
      `Keyboard take ${RUN}`,
    );

    await expect(resultRow(page)).toBeVisible();
    expect(mediaGenerationStub.acceptedRequestCount()).toBe(1);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });

  test('@high the player names the playing row, and a voice preview marks no row', async ({
    page,
  }) => {
    const playerTitle = page.getByTestId('mini-player-title');
    const currentRow = page.locator('[data-testid="track-row"][aria-current="true"]');

    // No clip is recorded yet, so serve the sample map with one entry pointing at the fixture audio.
    await page.route(VOICE_SAMPLES_MODULE_URL, async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const body = source.replace(
        /VOICE_SAMPLES\s*=\s*\{\}/,
        `VOICE_SAMPLES = ${JSON.stringify({ [PREVIEW_VOICE_KEY]: SAVED_SPEECH.url })}`,
      );
      expect(body).not.toBe(source);
      await route.fulfill({ response, body });
    });
    await openSpeechStudio(page);

    const row = page.getByTestId('track-row').filter({ hasText: SAVED_SPEECH.title });
    await row.hover();
    await row
      .getByRole('button', { name: `Play ${SAVED_SPEECH.title}` })
      .first()
      .click();
    await expect(playerTitle).toHaveText(SAVED_SPEECH.title);
    await expect(currentRow).toHaveCount(1);
    await expect(currentRow).toContainText(SAVED_SPEECH.title);

    await page.getByRole('button', { name: `Preview ${PREVIEW_VOICE_NAME}` }).click();
    await expect(playerTitle).toHaveText(PREVIEW_VOICE_NAME);
    await expect(currentRow).toHaveCount(0);
  });

  test('@medium 375px layout', async ({ page }) => {
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });
    await openSpeechStudio(page);
    await typeScript(page, script(SCRIPT_CHARS));
    await expect(generate(page)).toBeEnabled();

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    // Counted first: all() does not wait, so the loop below could otherwise measure nothing.
    const tags = page.getByTestId('tag-insert');
    const voices = page.getByTestId('voice-option');
    await expect(tags).toHaveCount(QUICK_CUE_COUNT);
    await expect(voices).toHaveCount(INWORLD_VOICE_COUNT);
    const targets = [
      generate(page),
      page.getByTestId('advisor-faq'),
      ...(await tags.all()),
      modelPill(page),
      ...(await voices.all()),
    ];
    for (const target of targets) {
      // Centred, because "if needed" counts a target behind the pinned bar as already in view.
      await target.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
      expect(await tapHeight(target)).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
    await page.screenshot({ path: shotPath('mobile-375') });

    // A link reached by keyboard must not land behind the pinned Generate bar.
    const help = page.getByTestId('advisor-faq');
    await help.evaluate((el) =>
      window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight),
    );
    expect(await tapHeight(help)).toBeLessThan(MIN_TAP_PX);
    await help.focus();
    expect(await tapHeight(help)).toBeGreaterThanOrEqual(MIN_TAP_PX);
  });

  test('@medium at 375px More opens every cue in a bottom sheet and inserts at the caret', async ({
    page,
  }) => {
    await page.setViewportSize({ width: WIDTH_PHONE, height: HEIGHT_PHONE });
    await typeScript(page, 'Hello there');
    for (const _ of 'Hello there') await page.keyboard.press('ArrowLeft');
    const more = page.getByTestId('tag-more');
    await more.click();

    const sheet = page.getByRole('dialog', { name: 'More cues' });
    await expect(sheet).toHaveAttribute('data-testid', 'bottom-sheet');
    // Edge to edge, resting on the bottom of the screen, once it has arrived.
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox();
        return box && [box.x, box.width, Math.round(box.y + box.height)];
      })
      .toEqual([0, WIDTH_PHONE, HEIGHT_PHONE]);
    const cues = sheet.getByTestId('tag-insert');
    await expect(cues).toHaveCount(INWORLD_2_CUE_COUNT);
    for (const cue of await cues.all()) {
      expect(await tapHeight(cue)).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
    await page.screenshot({ path: shotPath('cues-sheet-375') });

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(more).toBeFocused();

    await more.click();
    await sheet.locator('[data-tag="laugh"]').click();
    await expect(sheet).toBeHidden();
    await expect(editor(page)).toBeFocused();
    await expect(editor(page)).toHaveText(/^\s*laugh.*Hello there$/);
  });

  test('@medium the script placeholder offers a pause only on models that have one', async ({
    page,
  }) => {
    const hint = editor(page).locator('[data-placeholder]');
    await expect(hint).toHaveAttribute(
      'data-placeholder',
      'Write what they should say. Type / for a cue.',
    );
    await chooseModel(page, INWORLD_15);
    await expect(hint).toHaveAttribute(
      'data-placeholder',
      'Write what they should say. Type / for a pause or a cue.',
    );
  });

  test('@medium advisor warnings', async ({ page, mediaGenerationStub }) => {
    const before = await readCredits(E2E_USER_ID);
    const length = page.getByTestId('advisor-length');
    const warning = page.getByTestId('advisor-warning');

    // 75 spoken words at 150 words a minute read as 30 s; 150 words as 1 min.
    await typeScript(page, Array.from({ length: 75 }, () => 'a').join(' '));
    await expect(length).toContainText('30 s');
    await typeScript(page, Array.from({ length: 150 }, () => 'a').join(' '));
    await expect(length).toContainText('1 min');
    await expect(warning).toHaveCount(0);
    await expect(page.getByTestId('advisor-split')).toHaveCount(0);
    await expect(page.getByTestId('advisor-estimate')).toHaveCount(0);

    // Near the limit: a warning with the remaining characters, Generate still available.
    await chooseModel(page, CHATTERBOX);
    await typeScript(page, 'x'.repeat(NEAR_LIMIT_CHARS));
    await expect(warning).toHaveText(
      `${CHATTERBOX_LIMIT - NEAR_LIMIT_CHARS} characters left for ${CHATTERBOX}.`,
    );
    await expect(page.getByTestId('advisor-split')).toBeVisible();
    await expect(generate(page)).toBeEnabled();
    await page.screenshot({ path: shotPath('advisor-near-limit') });

    // Over the limit: the advisor points at the reason; only the limit rule disables Generate.
    await typeScript(page, 'x'.repeat(OVER_LIMIT_CHARS));
    await expect(warning).toHaveText(
      `Over the ${CHATTERBOX} limit by ${OVER_LIMIT_CHARS - CHATTERBOX_LIMIT} characters. Shorten it to generate.`,
    );
    await expect(generate(page)).toBeDisabled();

    // Minimax cost is an estimate and the advisor says why.
    await chooseModel(page, MINIMAX_HD);
    await typeScript(page, script(SCRIPT_CHARS));
    await expect(page.getByTestId('advisor-estimate')).toContainText('Estimated');
    await expect(page.getByTestId('advisor-estimate')).toContainText('tokens');
    await expect(generate(page)).toContainText(String(MINIMAX_HD_COST_1000_CHARS));
    await expect(warning).toHaveCount(0);
    await expect(generate(page)).toBeEnabled();
    expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
    expect(await readCredits(E2E_USER_ID)).toEqual(before);
  });
});

test('@high the start screen keeps the whole action row above the player, with the disabled reason showing', async ({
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
  await page.getByTestId('nav-menu-item-audio-speech').click();
  await expect(page.getByTestId('studio-hero')).toBeVisible();

  const gapAbovePlayer = async () => {
    const row = await page.getByTestId('speech-action-row').boundingBox();
    const bar = await player.boundingBox();
    if (!row || !bar) throw new Error('The action row or the player is not laid out');
    return bar.y - (row.y + row.height);
  };
  await expect.poll(gapAbovePlayer).toBeGreaterThan(0);
  // This model has no pause and no voice has a clip yet, so the intro offers neither.
  const intro = page.getByTestId('studio-hero').getByText(/^Write the lines like a script/);
  await expect(intro).toBeVisible();
  await expect(intro).not.toContainText(/pause|audition/i);

  await tagButton(page, 'laugh').click();
  await expect(page.getByText(NO_SPEECH_REASON).filter({ visible: true })).toBeVisible();
  await expect.poll(gapAbovePlayer).toBeGreaterThan(0);
  expect(mediaGenerationStub.interceptedPosts()).toHaveLength(0);
});
