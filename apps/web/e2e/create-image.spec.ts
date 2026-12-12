import type { Page } from '@playwright/test';

import { expect, test } from './fixtures/generation';
import { E2E_WEB_ORIGIN } from './support/env';

const CREATE_PATH = '/create/image';
const PROMPT = 'e2e create-image: misty harbor at dawn';
const IMPROVED_PROMPT = 'e2e improved: cinematic misty harbor at dawn with golden light';
const SAVED_PROMPT_TEXT = 'e2e saved prompt: ceramic vase on stone';
const SAVED_PROMPT_ID = 'e2e-saved-prompt-1';
const USER_PROFILE_URL = /\/users\/user_/;
const GENERIC_ERROR = 'Sorry, there was an error processing your request. Please try again.';
const ALT_PREFIX_LENGTH = 60;
const FIXTURE_IMAGE_URL = `${E2E_WEB_ORIGIN}/e2e-fixture.png`;

const API_CORS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
};

async function gotoSignedIn(page: Page, path: string) {
  await Promise.all([page.waitForResponse(USER_PROFILE_URL), page.goto(path)]);
}

async function readCreditBreakdown(
  page: Page,
): Promise<{ daily: number; paid: number; total: number }> {
  const title = (await page.getByTestId('credits-chip').getAttribute('title')) ?? '';
  const dailyMatch = title.match(/^(\d+)\s+daily/m);
  const paidMatch = title.match(/(\d+)\s+credits\s*$/m);
  const daily = Number.parseInt(dailyMatch?.[1] ?? '0', 10);
  const paid = Number.parseInt(paidMatch?.[1] ?? '0', 10);
  return { daily, paid, total: daily + paid };
}

async function readGenerationCost(page: Page): Promise<number> {
  const text = await page.getByTestId('generate-cta-credits').innerText();
  const match = text.match(/\d+/);
  if (!match) throw new Error(`Could not parse generation cost: ${text}`);
  return Number.parseInt(match[0], 10);
}

async function clickGenerate(page: Page) {
  await page.getByTestId('generate-cta').dispatchEvent('click');
}

async function fillAndGenerate(page: Page, prompt: string) {
  await page.getByTestId('composer-textarea-input').fill(prompt);
  await clickGenerate(page);
}

async function expectStubbedResult(page: Page, prompt: string) {
  await expect(page.getByAltText(prompt.slice(0, ALT_PREFIX_LENGTH)).first()).toBeVisible();
  await expect(page.getByTestId('result-next-actions')).toBeVisible();
}

function seedHistoryItem(user: Record<string, unknown>) {
  return {
    _id: 'e2e-profile-seed',
    userId: user.userId,
    prompt: 'seed history item',
    featureType: 'image',
    createdAt: new Date().toISOString(),
    modelName: 'Seed',
    imageType: 'horizontal',
    images: [
      {
        name: 'seed',
        aiImageUrl: FIXTURE_IMAGE_URL,
        resolution: '1x1',
        aspectRatio: '16:9',
        width: 1,
        height: 1,
        format: 'png',
      },
    ],
  };
}

async function stubUserProfile(
  page: Page,
  options: { credits: number; dailyCredits?: number; history?: unknown[] },
) {
  await page.route(USER_PROFILE_URL, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const user = (await response.json()) as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      headers: { ...API_CORS, 'Content-Type': 'application/json' },
      json: {
        ...user,
        credits: options.credits,
        dailyCredits: options.dailyCredits ?? 0,
        ...(options.history !== undefined ? { history: options.history } : {}),
      },
    });
  });
}

/** Clicks the dialog's verb CTA ("Upscale", "Remove background", "Create variations"). */
async function confirmChainAction(page: Page, ctaLabel: string) {
  const dialog = page.getByRole('dialog').filter({ hasText: ctaLabel });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole('button', { name: ctaLabel, exact: true }).click();
}

/**
 * Chain actions start the tool job straight from the confirm dialog, so its POST must be
 * stubbed. The progress stream is held until released, keeping the pending card on screen.
 */
async function stubChainTransform(page: Page, endpoint: RegExp) {
  let requestCount = 0;
  await page.route(endpoint, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: API_CORS });
    }
    requestCount += 1;
    return route.fulfill({ status: 202, headers: API_CORS, json: { jobId: 'e2e-chain-job' } });
  });
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/progress\?jobId=/, async (route) => {
    await held;
    await route.fallback();
  });
  return { requestCount: () => requestCount, releaseProgress: () => release() };
}

async function clickChainAction(page: Page, label: string) {
  await resultActions(page).getByRole('button', { name: label }).dispatchEvent('click');
}

function resultActions(page: Page) {
  return page.getByTestId('result-next-actions');
}

async function openStylePicker(page: Page) {
  await page.getByTestId('style-picker').locator('button, [role="button"]').first().click();
}

async function openEnhancePicker(page: Page) {
  await page.getByTestId('prompt-enhance-picker').getByRole('button').first().click();
}

test.describe('create image scenarios', () => {
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await stubUserProfile(page, { credits: 500, dailyCredits: 30, history: [] });
  });

  test('generate from prompt shows result and decreases credits', async ({
    page,
    generationStub,
  }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);

    const before = await readCreditBreakdown(page);
    const cost = await readGenerationCost(page);
    generationStub.setUserCreditsRemaining(before.paid - cost);

    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);
    expect(generationStub.generateRequestCount()).toBe(1);
    await expect(page.getByTestId('credits-chip')).toContainText(String(before.total - cost));
  });

  test('empty prompt does not start generation', async ({ page, generationStub }) => {
    await gotoSignedIn(page, CREATE_PATH);
    await expect(page.getByTestId('generate-cta')).toBeDisabled();
    await page.getByTestId('generate-cta').dispatchEvent('click');
    expect(generationStub.generateRequestCount()).toBe(0);
    await expect(page).toHaveURL(new RegExp(`${CREATE_PATH.replace('/', '\\/')}$`));
  });

  test('keyboard shortcut submits the current prompt', async ({ page, generationStub }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    const composer = page.getByTestId('composer-textarea-input');
    await composer.fill(PROMPT);
    await composer.press('Control+Enter');
    await expectStubbedResult(page, PROMPT);
    expect(generationStub.generateRequestCount()).toBe(1);
  });

  test('low credits shows dialog instead of generating', async ({ page, generationStub }) => {
    await stubUserProfile(page, { credits: 0, dailyCredits: 0, history: [] });
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expect(page.getByRole('heading', { name: 'Low credits' })).toBeVisible();
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  test('low credits dialog opens buy-credits packs', async ({ page }) => {
    await stubUserProfile(page, { credits: 0, dailyCredits: 0, history: [] });
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await page.getByRole('button', { name: 'Buy Credits' }).click();
    await expect(page.getByRole('heading', { name: 'Buy more credits' }).first()).toBeVisible();
    const buyDialog = page.getByRole('dialog').filter({ hasText: 'Buy more credits' }).first();
    await expect(buyDialog.locator('.buy__pkg')).toHaveCount(4);
  });

  test('failed generation can be retried', async ({ page, generationStub }) => {
    generationStub.setPrompt(PROMPT);
    generationStub.setNextProgressError(GENERIC_ERROR);
    await page.route(USER_PROFILE_URL, async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const user = (await response.json()) as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        headers: { ...API_CORS, 'Content-Type': 'application/json' },
        json: { ...user, credits: 500, dailyCredits: 30, history: [seedHistoryItem(user)] },
      });
    });
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expect(page.getByTestId('generation-error')).toContainText(GENERIC_ERROR);
    expect(generationStub.generateRequestCount()).toBe(1);
    await expect(page.getByTestId('generate-cta')).not.toHaveAttribute('aria-busy', 'true');

    const secondGenerate = page.waitForResponse(
      (res) => res.url().includes('/generate/image') && res.request().method() === 'POST',
    );
    await page.getByTestId('generation-error-retry').dispatchEvent('click');
    await secondGenerate;
    expect(generationStub.generateRequestCount()).toBe(2);
    await expectStubbedResult(page, PROMPT);
  });

  test('starter prompt fills the composer', async ({ page }) => {
    await gotoSignedIn(page, CREATE_PATH);
    await expect(page.getByTestId('starter-prompts-grid')).toBeVisible();
    await page.getByTestId('starter-prompt-workshop').click();
    const composer = page.getByTestId('composer-textarea-input');
    await expect(composer).toHaveValue(/wood workshop/i);
  });

  test('model and output options persist after reload', async ({ page }) => {
    await gotoSignedIn(page, CREATE_PATH);
    await page.getByTestId('composer-textarea-input').fill(PROMPT);
    await page.getByTestId('aspect-trigger').click();
    await page.getByTestId('aspect-1:1').click();
    await page.getByRole('button', { name: 'HD', exact: true }).click();
    await page
      .getByRole('group', { name: 'Number of images' })
      .getByRole('button', { name: '3' })
      .click();
    await page
      .getByRole('group', { name: 'Output format' })
      .getByRole('button', { name: 'PNG' })
      .click();

    await page.reload();
    await page.waitForResponse(USER_PROFILE_URL);

    await expect(page.getByTestId('composer-textarea-input')).toHaveValue(PROMPT);
    await expect(page.getByTestId('model-picker')).toContainText('Flux');
    await expect(page.getByTestId('aspect-trigger-value')).toHaveText('1:1');
    await page.getByTestId('aspect-trigger').click();
    await expect(page.getByTestId('aspect-1:1')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'HD', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.getByRole('group', { name: 'Number of images' }).getByRole('button', { name: '3' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('group', { name: 'Output format' }).getByRole('button', { name: 'PNG' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('picking 16:9 sends aspectRatio 16:9 in the generate request @P1', async ({
    page,
    generationStub,
  }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    await page.getByTestId('composer-textarea-input').fill(PROMPT);

    await page.getByTestId('aspect-trigger').click();
    await page.getByTestId('aspect-16:9').click();
    await expect(page.getByTestId('aspect-trigger-value')).toHaveText('16:9');

    // The fixture has already stubbed POST /generate/image, so this only records the payload.
    const posted = page.waitForRequest(
      (request) =>
        request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/generate/image'),
    );
    await clickGenerate(page);
    const body = (await posted).postDataJSON() as Record<string, unknown>;

    expect(body.aspectRatio).toBe('16:9');
    expect(body.prompt).toBe(PROMPT);
    await expectStubbedResult(page, PROMPT);
    expect(generationStub.generateRequestCount()).toBe(1);
  });

  test('style and enhance choices persist after reload', async ({ page }) => {
    await gotoSignedIn(page, CREATE_PATH);
    await openStylePicker(page);
    await page.getByTestId('style-cinematic').click();
    await openEnhancePicker(page);
    await page.getByTestId('enhance-off').click();

    await page.reload();
    await page.waitForResponse(USER_PROFILE_URL);

    await expect(page.getByTestId('style-picker')).toContainText('Cinematic');
    await expect(page.getByTestId('prompt-enhance-picker')).toContainText('Off');
  });

  test('improve rewrites the prompt', async ({ page }) => {
    await gotoSignedIn(page, CREATE_PATH);
    await page.locator('[data-testid="prompt-ai-trigger"]:visible').first().click();
    await expect(page.getByTestId('prompt-ai-panel')).toBeVisible();

    await page.route(/\/prompt\/improve/, async (route) => {
      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: API_CORS });
      }
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      return route.fulfill({
        status: 200,
        headers: { ...API_CORS, 'Content-Type': 'application/json' },
        json: { text: IMPROVED_PROMPT },
      });
    });

    await page.getByTestId('prompt-ai-improve').click();
    await expect(page.getByTestId('composer-textarea-input')).toHaveValue(IMPROVED_PROMPT, {
      timeout: 15_000,
    });
  });

  test('saved prompt can be inserted', async ({ page }) => {
    await page.route(/\/saved-prompts$/, async (route) => {
      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: API_CORS });
      }
      if (route.request().method() === 'GET') {
        return route.fulfill({
          status: 200,
          headers: { ...API_CORS, 'Content-Type': 'application/json' },
          json: {
            prompts: [
              {
                id: SAVED_PROMPT_ID,
                name: 'E2E saved',
                prompt: SAVED_PROMPT_TEXT,
                modelId: 'FLUX_BASIC',
              },
            ],
          },
        });
      }
      await route.continue();
    });

    await gotoSignedIn(page, CREATE_PATH);
    await page.locator('[data-testid="prompt-ai-trigger"]:visible').first().click();
    await page.locator('[data-testid="prompt-ai-saved"]:visible').click();
    await page.getByTestId(`saved-prompt-item-${SAVED_PROMPT_ID}`).click();
    await expect(page.getByTestId('composer-textarea-input')).toHaveValue(SAVED_PROMPT_TEXT);
  });

  test('result can be downloaded', async ({ page, generationStub }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      resultActions(page).getByRole('button', { name: 'Download' }).dispatchEvent('click'),
    ]);
    expect(download.suggestedFilename()).toMatch(/^image-\d+\.(png|jpg)$/);
  });

  test('copy prompt copies result prompt to clipboard', async ({
    page,
    generationStub,
    context,
  }) => {
    generationStub.setPrompt(PROMPT);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);

    await resultActions(page).getByRole('button', { name: 'Copy prompt' }).dispatchEvent('click');
    await expect(page.getByRole('status')).toContainText('Prompt copied');
    await expect.poll(async () => page.evaluate(() => navigator.clipboard.readText())).toBe(PROMPT);
  });

  test('more like this starts a related generation', async ({ page, generationStub }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);

    await clickChainAction(page, 'More like this');
    await confirmChainAction(page, 'Create variations');
    await expect(page.getByTestId('generation-error')).toHaveCount(0);
    expect(generationStub.generateRequestCount()).toBe(2);
  });

  test('upscale this opens upscaler with the result image', async ({ page, generationStub }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);

    await expect(page.getByAltText(PROMPT.slice(0, ALT_PREFIX_LENGTH)).first()).toHaveAttribute(
      'src',
      /e2e-fixture\.png/,
    );

    const transform = await stubChainTransform(page, /\/generate\/upscale\/image$/);
    await clickChainAction(page, 'Upscale this');
    await confirmChainAction(page, 'Upscale');
    await expect(page).toHaveURL(/\/create\/upscale/, { timeout: 20_000 });
    await expect(page.getByTestId('upscale-aside')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Upload preview' })).toBeVisible();
    await expect(page.getByTestId('pending-generation-row')).toContainText('Upscaling');
    expect(transform.requestCount()).toBe(1);
    transform.releaseProgress();
    await expect(page.getByTestId('pending-generation-row')).toHaveCount(0);
  });

  test('remove background opens remove-bg with the result image', async ({
    page,
    generationStub,
  }) => {
    generationStub.setPrompt(PROMPT);
    await gotoSignedIn(page, CREATE_PATH);
    await fillAndGenerate(page, PROMPT);
    await expectStubbedResult(page, PROMPT);

    const transform = await stubChainTransform(page, /\/generate\/remove-bg\/image$/);
    await clickChainAction(page, 'Remove background');
    await confirmChainAction(page, 'Remove background');
    await expect(page).toHaveURL(/\/create\/remove_bg/, { timeout: 20_000 });
    await expect(page.getByTestId('remove-bg-aside')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Upload preview' })).toBeVisible();
    await expect(page.getByTestId('pending-generation-row')).toContainText('Removing background');
    expect(transform.requestCount()).toBe(1);
    transform.releaseProgress();
    await expect(page.getByTestId('pending-generation-row')).toHaveCount(0);
  });

  test('unknown create tool slug returns to image generator', async ({ page }) => {
    await gotoSignedIn(page, '/create/not-a-real-tool');
    await expect(page).toHaveURL(/\/create$/);
    await expect(page.getByTestId('image-generate-aside')).toBeVisible();
  });
});

const MOBILE_VIEWPORT = { width: 375, height: 812 };
const RAIL_SHOT_DIR = 'test-results/qa/create-image';
const RAIL_ASPECT = '9:16';

/** Records every POST /generate/image body; the fixture still fulfils the request, nothing is sent upstream. */
function recordGenerateBodies(page: Page): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = [];
  page.on('request', (request) => {
    if (request.method() !== 'POST') return;
    if (!new URL(request.url()).pathname.endsWith('/generate/image')) return;
    bodies.push(request.postDataJSON() as Record<string, unknown>);
  });
  return bodies;
}

/** Holds the progress stream so the in-flight (busy) state stays observable; paid POST stays stubbed by the fixture. */
async function holdProgress(page: Page) {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/progress\?jobId=/, async (route) => {
    await held;
    await route.fallback();
  });
  return () => release();
}

test.describe('create image rail generate button (F13)', () => {
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await stubUserProfile(page, { credits: 500, dailyCredits: 30, history: [] });
  });

  test('rail generate sits after the settings and mirrors the prompt-bar state @P1', async ({
    page,
    generationStub,
  }) => {
    await gotoSignedIn(page, CREATE_PATH);
    const rail = page.getByTestId('generate-cta-rail');
    const bar = page.getByTestId('generate-cta');
    const aside = page.getByTestId('image-generate-aside');

    await expect(rail).toBeVisible();
    await expect(aside.getByTestId('generate-cta-rail')).toHaveCount(1);
    await expect(aside.getByTestId('generate-cta')).toHaveCount(0);
    await expect(rail).toBeDisabled();
    await expect(bar).toBeDisabled();

    const pickerBox = await page.getByTestId('aspect-ratio-picker').boundingBox();
    const railBox = await rail.boundingBox();
    expect(pickerBox).not.toBeNull();
    expect(railBox).not.toBeNull();
    expect(railBox!.y).toBeGreaterThan(pickerBox!.y + pickerBox!.height);

    await page.getByTestId('composer-textarea-input').fill(PROMPT);
    await expect(rail).toBeEnabled();
    await expect(bar).toBeEnabled();
    const railCost = await page.getByTestId('generate-cta-rail-credits').innerText();
    expect(railCost.match(/\d+/)?.[0]).toBe(String(await readGenerationCost(page)));

    await page.screenshot({ path: `${RAIL_SHOT_DIR}/rail-generate-desktop.png` });
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  test('rail generate sends the chosen prompt, model and aspect ratio in one request @P1', async ({
    page,
    generationStub,
  }) => {
    generationStub.setPrompt(PROMPT);
    const bodies = recordGenerateBodies(page);
    await gotoSignedIn(page, CREATE_PATH);
    const releaseProgress = await holdProgress(page);
    await page.getByTestId('composer-textarea-input').fill(PROMPT);
    await page.getByTestId('aspect-trigger').click();
    await page.getByTestId(`aspect-${RAIL_ASPECT}`).click();
    await expect(page.getByTestId('aspect-trigger-value')).toHaveText(RAIL_ASPECT);

    await page.getByTestId('generate-cta-rail').click();

    await expect(page.getByTestId('generate-cta')).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByTestId('generate-cta-rail')).toHaveAttribute('aria-busy', 'true');
    expect(bodies).toHaveLength(1);
    expect(bodies[0].prompt).toBe(PROMPT);
    expect(bodies[0].aspectRatio).toBe(RAIL_ASPECT);
    expect(bodies[0].modelId).toEqual(expect.any(String));
    expect(bodies[0].modelId).not.toBe('');
    expect(generationStub.generateRequestCount()).toBe(1);

    releaseProgress();
    await expectStubbedResult(page, PROMPT);
    expect(bodies).toHaveLength(1);
  });

  test('keyboard shortcut submits once with both buttons mounted @P1', async ({
    page,
    generationStub,
  }) => {
    generationStub.setPrompt(PROMPT);
    const bodies = recordGenerateBodies(page);
    await gotoSignedIn(page, CREATE_PATH);
    await expect(page.getByTestId('generate-cta-rail')).toBeVisible();
    await expect(page.getByTestId('generate-cta')).toBeVisible();
    const composer = page.getByTestId('composer-textarea-input');
    await composer.fill(PROMPT);
    await composer.press('Control+Enter');
    await expectStubbedResult(page, PROMPT);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].prompt).toBe(PROMPT);
    expect(generationStub.generateRequestCount()).toBe(1);
  });

  test('rail generate with no credits shows the low credits dialog @P2', async ({
    page,
    generationStub,
  }) => {
    await stubUserProfile(page, { credits: 0, dailyCredits: 0, history: [] });
    await gotoSignedIn(page, CREATE_PATH);
    await page.getByTestId('composer-textarea-input').fill(PROMPT);
    await page.getByTestId('generate-cta-rail').click();
    await expect(page.getByRole('heading', { name: 'Low credits' })).toBeVisible();
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  test('rail generate is hidden on mobile while the prompt bar stays @P2', async ({
    page,
    generationStub,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await gotoSignedIn(page, CREATE_PATH);
    await expect(page.getByTestId('generate-cta')).toBeVisible();
    await expect(page.getByTestId('generate-cta-rail')).toBeHidden();
    await page.screenshot({ path: `${RAIL_SHOT_DIR}/rail-generate-mobile-hidden.png` });
    expect(generationStub.generateRequestCount()).toBe(0);
  });
});

test.describe('create image rail generate button, signed out (F13)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('signed-out click opens the signup dialog from the rail button @P2', async ({
    page,
    generationStub,
  }) => {
    const bodies = recordGenerateBodies(page);
    await page.goto(CREATE_PATH);
    await page.getByTestId('composer-textarea-input').fill(PROMPT);
    await page.getByTestId('generate-cta-rail').click();

    await expect(page.getByRole('dialog', { name: 'Sign up for free' })).toBeVisible();
    await expect(page).toHaveURL(/\/create\/image/);
    expect(bodies).toHaveLength(0);
    expect(generationStub.generateRequestCount()).toBe(0);
  });
});
