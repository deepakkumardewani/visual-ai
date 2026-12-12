import type { Page, Request } from '@playwright/test';

import { MODEL_REGISTRY } from '@visual-ai/shared';

import { mergeTests } from '@playwright/test';

import { test as generationTest, expect } from '../fixtures/generation';
import { test as qaTest } from '../fixtures/qa';
import { stubFeedbackApi } from '../support/readme-stubs';
import { gotoStudio } from '../support/studio';

// generationTest stubs POST /generate/image and /progress with page.route; the paid-call guard
// from the base fixture still fails the test if anything else reaches a paid endpoint.
const test = mergeTests(generationTest, qaTest);

const SHOT_DIR = 'test-results/qa/model-payload';

const SCHNELL_TITLE = 'Flux Schnell';
const NO_MULTI_OUTPUT_TITLE = 'Flux Fast';
const NO_MULTI_OUTPUT_KEY = 'FLUX_FAST';
const SCHNELL_KEY = 'FLUX_QUICK';
const OUTPUT_COUNT = 3;
// Wire names (stores/generate.ts): the output count travels as `numOfOutputs`.
const MODEL_DEPENDENT_KEYS = ['aspectRatio', 'numOfOutputs', 'outputFormat', 'outputQuality'];
// Always sent regardless of model; styleId / enhanceMode may be dropped when unset.
const ALWAYS_ALLOWED_KEYS = [
  'jobId',
  'userId',
  'modelId',
  'imageType',
  'modelName',
  'prompt',
  'styleId',
  'enhanceMode',
];

function aside(page: Page) {
  return page.getByTestId('image-generate-aside');
}

function isGeneratePost(request: Request): boolean {
  return request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/generate/image');
}

/** Passive listener: the stub still answers the request; this only records what the UI sent. */
function recordGenerateBodies(page: Page): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = [];
  page.on('request', (request) => {
    if (isGeneratePost(request)) bodies.push(request.postDataJSON() as Record<string, unknown>);
  });
  return bodies;
}

async function selectModel(page: Page, title: string) {
  await aside(page).getByTestId('model-chip').click();
  const listbox = page.getByRole('listbox', { name: 'Select a model' });
  await expect(listbox).toBeVisible();
  let option = listbox.getByRole('option', { name: new RegExp(title, 'i') }).first();
  if ((await option.count()) === 0) {
    await listbox.getByText('Black Forest Labs', { exact: true }).hover();
    option = page.getByRole('option', { name: new RegExp(title, 'i') }).first();
  }
  await expect(option).toBeVisible({ timeout: 15_000 });
  await option.click();
  await expect(aside(page).getByTestId('model-chip')).toContainText(title);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

async function generate(page: Page, prompt: string) {
  await page.getByTestId('composer-textarea-input').fill(prompt);
  const posted = page.waitForRequest(isGeneratePost);
  await page.getByTestId('generate-cta').dispatchEvent('click');
  await posted;
}

/** Every key must be a known base field or a model field the registry declares for this model. */
function expectOnlySupportedKeys(body: Record<string, unknown>, supportedModelKeys: string[]) {
  const unsupported = MODEL_DEPENDENT_KEYS.filter((key) => !supportedModelKeys.includes(key));
  for (const key of unsupported) expect(body, `unsupported key ${key}`).not.toHaveProperty(key);
  for (const key of supportedModelKeys) expect(body, `missing key ${key}`).toHaveProperty(key);
  const allowed = [...ALWAYS_ALLOWED_KEYS, ...supportedModelKeys];
  expect(Object.keys(body).filter((key) => !allowed.includes(key))).toEqual([]);
}

test.describe('model switch payload', () => {
  test.beforeEach(async ({ page }) => {
    // The post-generation feedback check hits a rate-limited real endpoint; unrelated to payloads.
    await stubFeedbackApi(page, { eligible: false });
  });

  test.beforeAll(() => {
    // Guards the premise: the two models differ in the fields they declare.
    expect(MODEL_REGISTRY[SCHNELL_KEY].fields.numOutputs).toBeDefined();
    expect(MODEL_REGISTRY[NO_MULTI_OUTPUT_KEY].fields.numOutputs).toBeUndefined();
  });

  test('Flux Schnell request body has only supported keys @critical', async ({
    page,
    generationStub,
  }) => {
    const prompt = `e2e payload schnell ${Date.now()}`;
    generationStub.setPrompt(prompt);
    const bodies = recordGenerateBodies(page);
    await gotoStudio(page);
    await selectModel(page, SCHNELL_TITLE);
    await aside(page).getByTestId('aspect-trigger').click();
    await page.getByTestId('aspect-1:1').click();
    await page
      .getByRole('group', { name: 'Number of images' })
      .getByRole('button', { name: String(OUTPUT_COUNT) })
      .click();

    await generate(page, prompt);

    expect(bodies).toHaveLength(1);
    const body = bodies[0];
    expect(body.modelId).toBe(SCHNELL_KEY);
    expect(body.prompt).toBe(prompt);
    expect(body.aspectRatio).toBe('1:1');
    expect(body.numOfOutputs).toBe(OUTPUT_COUNT);
    expect(MODEL_REGISTRY[SCHNELL_KEY].fields.outputFormat?.values).toContain(body.outputFormat);
    // Exact key set: nothing the registry does not declare for this model.
    expectOnlySupportedKeys(body, MODEL_DEPENDENT_KEYS);
    await shot(page, 'schnell-payload');
  });

  test('switching to a model without numOutputs drops noOfOutputs @high', async ({
    page,
    generationStub,
  }) => {
    const prompt = `e2e payload switch ${Date.now()}`;
    generationStub.setPrompt(prompt);
    const bodies = recordGenerateBodies(page);
    await gotoStudio(page);
    await selectModel(page, SCHNELL_TITLE);
    // A non-default count on the first model makes a stale value detectable after the switch.
    await page
      .getByRole('group', { name: 'Number of images' })
      .getByRole('button', { name: String(OUTPUT_COUNT) })
      .click();

    await selectModel(page, NO_MULTI_OUTPUT_TITLE);
    await expect(page.getByRole('group', { name: 'Number of images' })).toBeHidden();

    await generate(page, prompt);

    expect(bodies).toHaveLength(1);
    const body = bodies[0];
    expect(body.modelId).toBe(NO_MULTI_OUTPUT_KEY);
    expect(body).not.toHaveProperty('numOfOutputs');
    expect(body).not.toHaveProperty('noOfOutputs');
    expect(body).not.toHaveProperty('outputQuality');
    const declared = Object.keys(MODEL_REGISTRY[NO_MULTI_OUTPUT_KEY].fields);
    expect(declared).not.toContain('numOutputs');
    expect(declared).not.toContain('outputQuality');
    expectOnlySupportedKeys(body, ['aspectRatio', 'outputFormat']);
    await shot(page, 'switched-model-payload');
  });

  test('generate succeeds with a stubbed POST /generate/image @high', async ({
    page,
    generationStub,
  }) => {
    const prompt = `e2e payload result ${Date.now()}`;
    generationStub.setPrompt(prompt);
    await gotoStudio(page);
    await selectModel(page, SCHNELL_TITLE);

    await generate(page, prompt);

    await expect(page.getByAltText(prompt.slice(0, 60)).first()).toBeVisible();
    await expect(page.getByTestId('result-next-actions')).toBeVisible();
    await expect(page.getByTestId('generation-error')).toBeHidden();
    expect(generationStub.generateRequestCount()).toBe(1);
    await shot(page, 'stubbed-result');
  });
});
