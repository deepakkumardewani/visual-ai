import { randomUUID } from 'node:crypto';

import { clerk } from '@clerk/testing/playwright';
import { mergeTests, type Locator, type Page } from '@playwright/test';

import { test as generationTest, type GenerationStub } from '../fixtures/generation';
import { expect, test as qaTest } from '../fixtures/qa';
import {
  deleteOutput,
  expectFocusOn,
  moreButton,
  REFUSED_DELETE_ERRORS,
  stubDeletes,
} from '../support/deleteOutput';
import {
  expectDiscardDialogUsesBodyFont,
  expectNoticeUsesAppButtons,
  expectUnsavedNoticeRetries,
  REFUSED_DOWNLOAD_ERRORS,
  stubDownloads,
  stubUnsavedResult,
} from '../support/downloadOutput';
import { E2E_WEB_ORIGIN } from '../support/env';
import { stubFeedbackApi } from '../support/readme-stubs';
import { setTheme, THEMES, waitForAnimations } from '../support/toolClip';

const test = mergeTests(qaTest, generationTest);

const RUN = randomUUID().slice(0, 8);
const SHOT_DIR = 'test-results/qa/redesign-tool-sketch';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const VIEWPORT_PHONE_SHORT = { width: 375, height: 667 };
/** Either side of 640px, where the Draw / Upload switch moves between the heading and the paper. */
const VIEWPORT_ABOVE_SM = { width: 700, height: 812 };
const VIEWPORT_BELOW_SM = { width: 600, height: 812 };
const VIEWPORT_NARROW = { width: 320, height: 640 };
const VIEWPORT_NARROW_TALLER = { width: 320, height: 667 };
/** Smaller than this, a finger covers too much of the picture to draw it. */
const MIN_SQUARE_PX = 192;
const PROFILE_URL = /\/users\/user_[^/?]+(\?.*)?$/;
const GENERATE_URL = /\/generate\/image\/?$/;
const PLACEHOLDER_URL = `${E2E_WEB_ORIGIN}/e2e-media/placeholder.webp`;
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};

// Independent literals from the spec (R34a, R34b) and the shared limits.
const CANVAS_PX = 1024;
const OVER_LIMIT_BYTES = 5 * 1024 * 1024 + 1;
const TYPE_COPY = 'Choose a JPG, PNG or WEBP image.';
const SIZE_COPY = 'Image must be 5 MB or smaller.';
const UNREADABLE_COPY = "Couldn't read this image";
const DRAW_REASON = 'Draw something first.';
const UPLOAD_REASON = 'Add an image of your sketch first.';
const SEEDED_CREDITS = 1000;
const EARLIER_COUNT = 12;
const PROMPT = `e2e sketch ${RUN}`;
const GIF_BYTES = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const FORMATS = [
  { mimeType: 'image/png', name: `drawing-${RUN}.png` },
  { mimeType: 'image/jpeg', name: `drawing-${RUN}.jpg` },
  { mimeType: 'image/webp', name: `drawing-${RUN}.webp` },
];

interface SentFile {
  name: string;
  type: string;
  bytes: Buffer;
}

const generateButton = (page: Page) => page.getByTestId('studio-generate');
const reason = (page: Page) => page.getByTestId('studio-reason');
const canvas = (page: Page) => page.getByTestId('sketch-canvas');
const uploadInput = (page: Page) => page.getByTestId('sketch-upload-input');
const uploadPreview = (page: Page) => page.getByTestId('sketch-upload-preview');
const uploadError = (page: Page) => page.getByTestId('sketch-upload-error');
const result = (page: Page) => page.getByTestId('sketch-result');
const outputs = (page: Page) => page.getByTestId('tool-output');

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });

function earlierImage(index: number) {
  return {
    _id: `e2e-earlier-${index}-${RUN}`,
    userId: process.env.E2E_CLERK_USER_ID ?? '',
    prompt: `earlier picture ${index} ${RUN}`,
    featureType: 'image',
    // Newer than anything made in the test, so only the session grouping can put a result first.
    createdAt: '2099-01-01T00:00:00.000Z',
    modelName: 'E2E Stub',
    imageType: 'square',
    images: [
      {
        name: `earlier-${index}`,
        aiImageUrl: PLACEHOLDER_URL,
        resolution: '1x1',
        aspectRatio: '1:1',
        width: 1,
        height: 1,
        format: 'webp',
        bytes: 70,
      },
    ],
  };
}

/** The pane reads the profile's history; it and the balance are replaced in this browser only. */
async function stubAccount(page: Page, earlier: number) {
  await page.route(PROFILE_URL, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    const history = Array.from({ length: earlier }, (_, index) => earlierImage(index));
    const json = {
      ...(await response.json()),
      history,
      credits: SEEDED_CREDITS,
    };
    return route.fulfill({ response, json });
  });
  await page.route(/\/media\/assets(\?.*)?$/, (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }
    return route.fulfill({
      headers: CORS_HEADERS,
      json: { items: [], nextCursor: null },
    });
  });
  await page.route('**/e2e-media/placeholder.webp', (route) =>
    route.fulfill({
      path: 'e2e/fixtures/assets/placeholder.webp',
      headers: CORS_HEADERS,
    }),
  );
}

/**
 * Records the files the app puts in the reference upload. Read in the page, because Chromium does
 * not hand file parts of a multipart body to the route.
 */
async function recordSentFiles(page: Page) {
  const sent: SentFile[] = [];
  await page.exposeFunction('e2eSentFile', (name: string, type: string, base64: string) => {
    sent.push({ name, type, bytes: Buffer.from(base64, 'base64') });
  });
  await page.addInitScript(() => {
    const report = (window as unknown as { e2eSentFile: (...args: string[]) => Promise<void> })
      .e2eSentFile;
    const send = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/generate/reference-images') && init?.body instanceof FormData) {
        for (const file of init.body.getAll('images') as File[]) {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(file);
          });
          await report(file.name, file.type, dataUrl.slice(dataUrl.indexOf(',') + 1));
        }
      }
      return send(input, init);
    };
  });
  return sent;
}

/** The reference upload is not paid, but it would store a real file; answer it here. */
async function stubReferenceUpload(page: Page) {
  const urls: string[] = [];
  await page.route('**/generate/reference-images**', (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }
    const url = `https://cdn.invalid/sketch-${RUN}-${urls.length}.png`;
    urls.push(url);
    return route.fulfill({ headers: CORS_HEADERS, json: { urls: [url] } });
  });
  return { urls: () => [...urls] };
}

async function setup(page: Page, earlier = 1) {
  // Asked after every generation and rate limited per user (10 in 10 minutes).
  await stubFeedbackApi(page, { eligible: false });
  await stubAccount(page, earlier);
  const sent = await recordSentFiles(page);
  const references = await stubReferenceUpload(page);
  await openSketch(page, earlier ? 'split' : 'hero');
  return { sent, references };
}

async function openSketch(page: Page, layout: 'split' | 'hero' = 'split') {
  await Promise.all([
    page.waitForResponse((res) => PROFILE_URL.test(res.url()) && res.ok(), {
      timeout: 30_000,
    }),
    page.goto('/tools/sketch'),
  ]);
  await clerk.loaded({ page });
  await expect(page.getByRole('heading', { name: 'Sketch', level: 1 })).toBeVisible();
  // The stage is rebuilt when the frame leaves `loading`, so nothing is touched before that.
  await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', layout);
  await waitForAnimations(page);
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('the element has no box');
  return { ...box, bottom: box.y + box.height };
}

type Box = Awaited<ReturnType<typeof boxOf>>;

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.bottom && b.y < a.bottom;

const hideReferralBanner = (page: Page) =>
  page.addStyleTag({
    content: '[data-testid="referral-offer-mobile"] { display: none !important; }',
  });

/** A two-colour picture, encoded by the browser so every format is real. */
async function makeImage(page: Page, mimeType: string, width = 320, height = 240) {
  const base64 = await page.evaluate(
    ({ mimeType, width, height }) => {
      const el = document.createElement('canvas');
      el.width = width;
      el.height = height;
      const ctx = el.getContext('2d')!;
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(0, 0, width / 4, height / 4);
      return el.toDataURL(mimeType).split(',')[1];
    },
    { mimeType, width, height },
  );
  return Buffer.from(base64, 'base64');
}

/** Size of an encoded picture and the RGB of its top edge and centre. */
function inspectImage(page: Page, file: SentFile) {
  return page.evaluate(
    async ({ base64, type }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type }));
      const el = document.createElement('canvas');
      el.width = bitmap.width;
      el.height = bitmap.height;
      const ctx = el.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      const rgb = (x: number, y: number) =>
        Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
      return {
        width: bitmap.width,
        height: bitmap.height,
        top: rgb(bitmap.width / 2, 2),
        centre: rgb(bitmap.width / 2, bitmap.height / 2),
      };
    },
    { base64: file.bytes.toString('base64'), type: file.type },
  );
}

/** Dark pixels on the drawing canvas. */
const inkOn = (page: Page) =>
  canvas(page).evaluate((el) => {
    const { width, height } = el as HTMLCanvasElement;
    const { data } = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark += 1;
    return dark;
  });

/** The red channel of the drawing at a fraction of its width and height: 255 is bare paper. */
const shadeAt = (page: Page, x: number, y: number) =>
  canvas(page).evaluate(
    (el, at) => {
      const { width, height } = el as HTMLCanvasElement;
      const ctx = (el as HTMLCanvasElement).getContext('2d')!;
      return ctx.getImageData(Math.round(width * at.x), Math.round(height * at.y), 1, 1).data[0];
    },
    { x, y },
  );

async function drawStroke(page: Page) {
  await waitForAnimations(page);
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('sketch canvas has no box');
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.55, {
    steps: 8,
  });
  await page.mouse.up();
  await expect.poll(() => inkOn(page)).toBeGreaterThan(0);
}

async function switchTo(page: Page, mode: 'Draw' | 'Upload') {
  await page.getByRole('radio', { name: mode, exact: true }).check({ force: true });
  const [shown, gone] =
    mode === 'Draw'
      ? [canvas(page), page.getByTestId('sketch-upload-stage')]
      : [page.getByTestId('sketch-upload-stage'), canvas(page)];
  await expect(gone).toHaveCount(0);
  await expect(shown).toBeVisible();
}

async function attach(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await uploadInput(page).setInputFiles(file);
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
  await expect(page.getByRole('img', { name: `Your sketch: ${file.name}` })).toBeVisible();
}

/** A replacement for an attached image arrives by drag and drop: the picker is gone by then. */
async function drop(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const transfer = await page.evaluateHandle(
    ({ name, type, base64 }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], name, { type }));
      return data;
    },
    {
      name: file.name,
      type: file.mimeType,
      base64: file.buffer.toString('base64'),
    },
  );
  await uploadPreview(page).dispatchEvent('drop', { dataTransfer: transfer });
}

async function generate(page: Page, stub: GenerationStub) {
  const before = stub.generateRequestCount();
  await page.getByTestId('sketch-prompt').fill(PROMPT);
  const posted = page.waitForRequest(
    (req) => GENERATE_URL.test(req.url()) && req.method() === 'POST',
  );
  await generateButton(page).click();
  const body = (await posted).postDataJSON() as {
    referenceImageUrls?: string[];
  };
  await expect(result(page)).toBeVisible();
  expect(stub.generateRequestCount()).toBe(before + 1);
  return body;
}

test.describe('redesign: sketch to image', () => {
  test.use({ viewport: VIEWPORT_DESKTOP });

  test('@critical PNG, JPG and WEBP fixtures each produce a mocked generation whose request carries the uploaded file, not the canvas', async ({
    page,
    generationStub,
  }) => {
    // Three page loads and three generations in one scenario.
    test.slow();
    const { sent, references } = await setup(page);
    expect(FORMATS).toHaveLength(3);

    for (const [index, format] of FORMATS.entries()) {
      if (index > 0) await openSketch(page);
      const buffer = await makeImage(page, format.mimeType);
      await drawStroke(page);
      await switchTo(page, 'Upload');
      await attach(page, { ...format, buffer });
      const body = await generate(page, generationStub);

      expect(sent).toHaveLength(index + 1);
      expect(sent[index].name).toBe(format.name);
      expect(sent[index].type).toBe(format.mimeType);
      expect(sent[index].bytes.equals(buffer)).toBe(true);
      expect(body.referenceImageUrls).toEqual([references.urls()[index]]);
    }
    expect(generationStub.generateRequestCount()).toBe(3);
    await expect(result(page).getByAltText('The image you uploaded')).toBeVisible();
    await waitForAnimations(page);
    await shot(page, 'upload-result');
  });

  test('@critical GIF and over-limit files rejected with existing copy', async ({
    page,
    generationStub,
  }) => {
    const { sent, references } = await setup(page);
    await switchTo(page, 'Upload');
    await page.getByTestId('sketch-prompt').fill(PROMPT);
    const gif = {
      name: `anim-${RUN}.gif`,
      mimeType: 'image/gif',
      buffer: GIF_BYTES,
    };
    const huge = {
      name: `huge-${RUN}.png`,
      mimeType: 'image/png',
      buffer: Buffer.alloc(OVER_LIMIT_BYTES),
    };

    await uploadInput(page).setInputFiles(gif);
    await expect(uploadError(page)).toContainText(TYPE_COPY);
    await expect(uploadPreview(page)).toHaveCount(0);
    await expect(reason(page)).toHaveText(UPLOAD_REASON);
    await expect(generateButton(page)).toBeDisabled();

    await uploadInput(page).setInputFiles(huge);
    await expect(uploadError(page)).toContainText(SIZE_COPY);
    await expect(uploadPreview(page)).toHaveCount(0);
    await expect(generateButton(page)).toBeDisabled();
    await waitForAnimations(page);
    await shot(page, 'rejected');

    const good = { ...FORMATS[0], buffer: await makeImage(page, 'image/png') };
    await attach(page, good);
    const src = await uploadPreview(page).getAttribute('src');
    expect(src).toMatch(/^blob:/);
    for (const [file, copy] of [
      [gif, TYPE_COPY],
      [huge, SIZE_COPY],
    ] as const) {
      await drop(page, file);
      await expect(uploadError(page)).toContainText(copy);
      await expect(uploadPreview(page)).toHaveAttribute('src', src!);
      await uploadError(page).getByRole('button', { name: 'Dismiss' }).click();
      await expect(uploadError(page)).toHaveCount(0);
    }
    await expect(page.getByTestId('sketch-file-chip')).toContainText(good.name);
    expect(sent).toHaveLength(0);
    expect(references.urls()).toHaveLength(0);
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  test('@high a 6000 px image is sent downscaled to at most SKETCH_CANVAS_SIZE', async ({
    page,
    generationStub,
  }) => {
    const { sent } = await setup(page);
    await switchTo(page, 'Upload');
    const buffer = await makeImage(page, 'image/png', 6000, 3000);
    // The IHDR width and height of what is picked.
    expect([buffer.readUInt32BE(16), buffer.readUInt32BE(20)]).toEqual([6000, 3000]);
    await attach(page, {
      name: `large-${RUN}.png`,
      mimeType: 'image/png',
      buffer,
    });
    await generate(page, generationStub);

    expect(sent).toHaveLength(1);
    expect(sent[0].type).toBe('image/png');
    expect(await inspectImage(page, sent[0])).toEqual({
      width: CANVAS_PX,
      height: CANVAS_PX,
      top: [255, 255, 255],
      centre: [255, 0, 0],
    });
  });

  test('@high Draw/Upload switching keeps both inputs; Clear and Remove are scoped', async ({
    page,
    generationStub,
  }) => {
    const { sent } = await setup(page);
    await page.getByTestId('sketch-prompt').fill(PROMPT);
    await drawStroke(page);
    const ink = await inkOn(page);

    await switchTo(page, 'Upload');
    await expect(reason(page)).toHaveText(UPLOAD_REASON);
    await expect(page.getByTestId('sketch-toolbar')).toHaveCount(0);
    const file = { ...FORMATS[0], buffer: await makeImage(page, 'image/png') };
    await attach(page, file);
    await expect(generateButton(page)).toBeEnabled();

    await switchTo(page, 'Draw');
    await expect.poll(() => inkOn(page)).toBe(ink);
    await expect(page.getByTestId('sketch-upload-remove')).toHaveCount(0);
    await page.getByTestId('sketch-clear').click();
    await expect.poll(() => inkOn(page)).toBe(0);
    await expect(reason(page)).toHaveText(DRAW_REASON);
    await expect(generateButton(page)).toBeDisabled();

    await switchTo(page, 'Upload');
    await expect(page.getByRole('img', { name: `Your sketch: ${file.name}` })).toBeVisible();
    await expect(generateButton(page)).toBeEnabled();

    await switchTo(page, 'Draw');
    await drawStroke(page);
    const redrawn = await inkOn(page);
    await switchTo(page, 'Upload');
    await page.getByTestId('sketch-upload-remove').click();
    await expect(uploadPreview(page)).toHaveCount(0);
    await expect(reason(page)).toHaveText(UPLOAD_REASON);
    await switchTo(page, 'Draw');
    await expect.poll(() => inkOn(page)).toBe(redrawn);
    await waitForAnimations(page);
    await shot(page, 'draw-kept');

    await generate(page, generationStub);
    expect(sent).toHaveLength(1);
    expect(sent[0].name).toBe('sketch.png');
  });

  test('@critical running again after a failed run sends what is on screen, not the failed request', async ({
    page,
    generationStub,
  }) => {
    const { sent } = await setup(page);
    const bodies: Record<string, unknown>[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && GENERATE_URL.test(req.url())) bodies.push(req.postDataJSON());
    });
    const failure = page.getByTestId('studio-error-state');
    const prompt = page.getByTestId('sketch-prompt');
    await drawStroke(page);
    await prompt.fill(PROMPT);
    generationStub.setNextProgressError();
    await generateButton(page).click();
    await expect(failure).toBeVisible();

    // Nothing changed: the card's button runs the same drawing and settings as a new job.
    generationStub.setNextProgressError();
    await failure.getByTestId('studio-error-action').click();
    await expect.poll(() => bodies.length).toBe(2);
    // The same words twice are still two failures, not a dropped connection.
    await expect(failure).toContainText('No credits were used.');
    const { jobId: firstJob, referenceImageUrls: _first, ...first } = bodies[0]!;
    const { jobId: secondJob, referenceImageUrls: _second, ...second } = bodies[1]!;
    expect(second).toEqual(first);
    expect(secondJob).not.toBe(firstJob);
    expect(sent[1]!.bytes.equals(sent[0]!.bytes)).toBe(true);

    // An edit takes the outdated card away without taking the field from under the cursor.
    await prompt.fill(`New ${PROMPT}`);
    await expect(failure).toHaveCount(0);
    await expect(prompt).toBeFocused();
    generationStub.setNextProgressError();
    await generateButton(page).click();
    await expect.poll(() => bodies.length).toBe(3);
    expect(bodies[2]!.prompt).toContain(`New ${PROMPT}`);
    await expect(failure).toBeVisible();

    // So does a setting.
    await page.getByRole('button', { name: /^Style/ }).click();
    const strength = page.getByTestId('sketch-strength');
    await strength.focus();
    await page.keyboard.press('ArrowRight');
    await expect(failure).toHaveCount(0);
    await page.keyboard.press('Escape');
    await waitForAnimations(page);
    await generateButton(page).click();
    await expect(result(page)).toBeVisible();
    await expect.poll(() => bodies.length).toBe(4);
    expect(bodies[3]!.prompt).not.toBe(bodies[2]!.prompt);
  });

  test('@high a picture is only compared with the sketch it was made from', async ({
    page,
    generationStub,
  }) => {
    const made = `paired ${RUN}`;
    generationStub.setPrompt(made);
    await setup(page);
    const picture = outputs(page)
      .first()
      .getByRole('button', { name: `Open ${made}` });
    await drawStroke(page);
    await generate(page, generationStub);
    await page.getByTestId('sketch-edit').click();
    await picture.click();
    await expect(page.getByTestId('before-after')).toBeVisible();

    // The failed run has replaced the sketch, so the earlier picture opens on its own.
    await page.getByTestId('sketch-edit').click();
    generationStub.setNextProgressError();
    await generateButton(page).click();
    await expect(page.getByTestId('studio-error-state')).toBeVisible();
    await picture.click();
    await expect(page.getByTestId('tool-output-view')).toBeVisible();
    await expect(page.getByTestId('before-after')).toHaveCount(0);
  });

  test('@high keyboard focus survives the buttons that remove themselves', async ({
    page,
    generationStub,
  }) => {
    await setup(page);
    const edit = page.getByTestId('sketch-edit');
    const stage = page.getByRole('group', { name: 'Sketch stage' });
    await drawStroke(page);
    await generate(page, generationStub);
    await edit.focus();
    await page.keyboard.press('Enter');
    await expect(edit).toHaveCount(0);
    await expect(stage).toBeFocused();

    // The finished job card takes clicks until it has faded out.
    await waitForAnimations(page);
    await switchTo(page, 'Upload');
    await attach(page, { ...FORMATS[0], buffer: await makeImage(page, 'image/png') });
    await generate(page, generationStub);
    await expect(edit).toHaveText('Back to your image');
    await edit.focus();
    await page.keyboard.press('Enter');
    await expect(edit).toHaveCount(0);
    await expect(stage).toBeFocused();

    const remove = page.getByTestId('sketch-upload-remove');
    await remove.focus();
    await page.keyboard.press('Enter');
    await expect(remove).toHaveCount(0);
    await expect(page.getByTestId('sketch-upload-pick')).toBeFocused();
  });

  test('@high keyboard focus stays on Undo, Redo and Clear when they run out', async ({ page }) => {
    await setup(page);
    await drawStroke(page);
    const ink = await inkOn(page);
    for (const { id, left } of [
      { id: 'sketch-undo', left: 0 },
      { id: 'sketch-redo', left: ink },
      { id: 'sketch-clear', left: 0 },
    ]) {
      const button = page.getByTestId(id);
      await button.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => inkOn(page)).toBe(left);
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      await expect(button).toBeFocused();
    }
    // Pressing a used-up button changes nothing, so one Undo still brings the sketch back.
    await page.keyboard.press('Enter');
    await page.getByTestId('sketch-undo').click();
    await expect.poll(() => inkOn(page)).toBe(ink);
  });

  test('@medium the tool rail fits a 320 px screen and clears the sticky bar on focus', async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORT_NARROW);
    await setup(page);
    const rail = page.getByTestId('sketch-toolbar');
    const [stage, box] = [
      await page.getByTestId('tool-stage-box').boundingBox(),
      await rail.boundingBox(),
    ];
    if (!stage || !box) throw new Error('the stage or the rail has no box');
    expect(box.x).toBeGreaterThanOrEqual(stage.x);
    expect(box.x + box.width).toBeLessThanOrEqual(stage.x + stage.width);

    await page.getByTestId('sketch-tool-brush').focus();
    await page.keyboard.press('Tab');
    const bottom = async (id: string) => {
      const target = await page.getByTestId(id).boundingBox();
      return target ? target.y + target.height : 0;
    };
    const barTop = (await page.getByTestId('sketch-mobile-bar').boundingBox())!.y;
    await expect.poll(() => bottom('sketch-toolbar')).toBeLessThanOrEqual(barTop);
  });

  for (const viewport of [VIEWPORT_PHONE, VIEWPORT_PHONE_SHORT, VIEWPORT_NARROW_TALLER]) {
    for (const banner of ['shown', 'hidden'] as const) {
      test(`@high the rail and the upload error clear the sticky bar on arrival, at ${viewport.width}x${viewport.height}, referral banner ${banner}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await setup(page);
        await expect(page.getByTestId('referral-offer-mobile')).toBeVisible();
        if (banner === 'hidden') await hideReferralBanner(page);
        const bar = page.getByTestId('sketch-mobile-bar');
        const expectClearOfBar = (target: Locator) =>
          expect(async () => {
            expect((await boxOf(target)).bottom).toBeLessThanOrEqual((await boxOf(bar)).y);
          }).toPass({ timeout: 5_000 });

        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        await expectClearOfBar(page.getByTestId('sketch-toolbar'));

        // The whole picture stays drawable: still square, and none of it cut off by the stage.
        const [sheet, stage] = [
          await boxOf(canvas(page)),
          await boxOf(page.getByTestId('tool-stage-box')),
        ];
        expect(Math.abs(sheet.width - sheet.height)).toBeLessThanOrEqual(1);
        expect(sheet.y).toBeGreaterThanOrEqual(stage.y - 1);
        expect(sheet.bottom).toBeLessThanOrEqual(stage.bottom + 1);

        const name = `clear-${viewport.width}x${viewport.height}-banner-${banner}`;
        for (const theme of THEMES) {
          await setTheme(page, theme);
          await waitForAnimations(page);
          await shot(page, `${name}-rail-${theme}`);
        }

        await switchTo(page, 'Upload');
        await uploadInput(page).setInputFiles({
          name: `broken-${RUN}.png`,
          mimeType: 'image/png',
          buffer: Buffer.from('not a png'),
        });
        await expect(uploadError(page)).toContainText(UNREADABLE_COPY);
        await waitForAnimations(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        const card = uploadError(page).getByTestId('studio-error-state');
        await expectClearOfBar(card);
        // The way on is not under the card, and the mode switch is not over the button.
        const pick = await boxOf(page.getByTestId('sketch-upload-pick'));
        expect(pick.bottom).toBeLessThanOrEqual((await boxOf(card)).y);
        const modes = await boxOf(page.getByRole('radiogroup').filter({ hasText: 'Upload' }));
        expect(modes.bottom).toBeLessThanOrEqual(pick.y);
        for (const theme of THEMES) {
          await setTheme(page, theme);
          await waitForAnimations(page);
          await shot(page, `${name}-upload-error-${theme}`);
        }
      });
    }
  }

  for (const viewport of [VIEWPORT_PHONE, VIEWPORT_PHONE_SHORT]) {
    for (const banner of ['shown', 'hidden'] as const) {
      test(`@high nothing sits on the drawing square, at ${viewport.width}x${viewport.height}, referral banner ${banner}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await setup(page);
        await expect(page.getByTestId('referral-offer-mobile')).toBeVisible();
        if (banner === 'hidden') await hideReferralBanner(page);
        await waitForAnimations(page);

        const square = await boxOf(canvas(page));
        for (const control of [
          page.getByRole('radiogroup', { name: 'Sketch source' }),
          page.getByTestId('sketch-toolbar'),
        ]) {
          expect(intersects(await boxOf(control), square)).toBe(false);
        }
        expect(square.width).toBeGreaterThanOrEqual(MIN_SQUARE_PX);
        const hint = await boxOf(page.getByTestId('sketch-hint').locator('p').first());
        expect(hint.y).toBeGreaterThanOrEqual(square.y);
        expect(hint.bottom).toBeLessThanOrEqual(square.bottom);
      });

      test(`@high a line can start near the top and bottom edges, at ${viewport.width}x${viewport.height}, referral banner ${banner}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await setup(page);
        await expect(page.getByTestId('referral-offer-mobile')).toBeVisible();
        if (banner === 'hidden') await hideReferralBanner(page);
        await waitForAnimations(page);

        const square = await boxOf(canvas(page));
        // Where the switch and the rail used to be.
        for (const at of [0.06, 0.94]) {
          const ink = await inkOn(page);
          const y = square.y + square.height * at;
          await page.mouse.move(square.x + square.width * 0.45, y);
          await page.mouse.down();
          await page.mouse.move(square.x + square.width * 0.55, y, { steps: 6 });
          await page.mouse.up();
          await expect.poll(() => inkOn(page)).toBeGreaterThan(ink);
        }
        await expect(page.getByRole('radio', { name: 'Draw', exact: true })).toBeChecked();
        await expect(page.getByTestId('sketch-tool-brush')).toBeChecked();
      });
    }
  }

  test('@high strokes stay where they were drawn when the paper changes size', async ({ page }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await setup(page);
    await drawStroke(page);
    const picture = () => canvas(page).evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    const [drawn, tall] = [await picture(), await boxOf(canvas(page))];

    await page.setViewportSize(VIEWPORT_PHONE_SHORT);
    await expect.poll(async () => (await boxOf(canvas(page))).width).toBeLessThan(tall.width);
    expect(await picture()).toBe(drawn);

    // The pointer still lands where it points on the smaller square.
    const line = { from: 0.3, to: 0.7, y: 0.8 };
    expect(await shadeAt(page, 0.5, line.y)).toBe(255);
    await waitForAnimations(page);
    const small = await boxOf(canvas(page));
    const y = small.y + small.height * line.y;
    await page.mouse.move(small.x + small.width * line.from, y);
    await page.mouse.down();
    await page.mouse.move(small.x + small.width * line.to, y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => shadeAt(page, 0.5, line.y)).toBeLessThan(128);
    // Only between its two ends, and the first stroke is still there.
    expect(await shadeAt(page, line.from - 0.05, line.y)).toBe(255);
    expect(await shadeAt(page, line.to + 0.05, line.y)).toBe(255);
    expect(await shadeAt(page, 0.5, 0.425)).toBeLessThan(128);
  });

  test.describe('crossing 640px, where the Draw / Upload switch moves', () => {
    const modeSwitch = (page: Page) => page.getByRole('radiogroup', { name: 'Sketch source' });

    /** The switch is above the paper on a phone and floats on it from 640px up. */
    async function resizeAcross(page: Page, viewport: typeof VIEWPORT_ABOVE_SM) {
      await page.setViewportSize(viewport);
      const isOnPaper = viewport.width >= 640;
      await expect(async () => {
        const [control, stage] = [
          await boxOf(modeSwitch(page)),
          await boxOf(page.getByTestId('tool-stage-box')),
        ];
        expect(intersects(control, stage)).toBe(isOnPaper);
      }).toPass({ timeout: 5_000 });
      await expect(modeSwitch(page)).toHaveCount(1);
    }

    for (const mode of ['Draw', 'Upload'] as const) {
      test(`@high keyboard focus stays on ${mode}`, async ({ page }) => {
        await page.setViewportSize(VIEWPORT_ABOVE_SM);
        await setup(page);
        await switchTo(page, mode);
        const radio = page.getByRole('radio', { name: mode, exact: true });
        await radio.focus();

        for (const viewport of [VIEWPORT_BELOW_SM, VIEWPORT_ABOVE_SM]) {
          await resizeAcross(page, viewport);
          await expect(radio).toBeFocused();
        }

        // The switch it landed on still works from the keyboard.
        const other = mode === 'Draw' ? 'Upload' : 'Draw';
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('radio', { name: other, exact: true })).toBeFocused();
      });
    }

    test('@high focus anywhere else is left alone', async ({ page }) => {
      await page.setViewportSize(VIEWPORT_ABOVE_SM);
      await setup(page);
      const controls = [
        page.getByTestId('sketch-tool-eraser'),
        page.getByTestId('sketch-undo'),
        page.getByTestId('sketch-mobile-bar').getByRole('button', { name: /Style/ }),
      ];
      for (const control of controls) {
        await control.focus();
        for (const viewport of [VIEWPORT_BELOW_SM, VIEWPORT_ABOVE_SM]) {
          await resizeAcross(page, viewport);
          await expect(control).toBeFocused();
        }
      }

      const isNothingFocused = () => page.evaluate(() => document.activeElement === document.body);
      await controls[controls.length - 1].blur();
      expect(await isNothingFocused()).toBe(true);
      await resizeAcross(page, VIEWPORT_BELOW_SM);
      expect(await isNothingFocused()).toBe(true);
    });
  });

  // The app header is in the page flow from 640 to 767px, which leaves the tool less height.
  for (const width of [640, 767, 768]) {
    test(`@high recent images start below the tool, at ${width}x900`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await setup(page, EARLIER_COUNT);
      await expect(outputs(page)).toHaveCount(EARLIER_COUNT);

      const recent = await boxOf(page.getByTestId('sketch-recent'));
      for (const id of ['tool-stage-box', 'sketch-toolbar', 'sketch-prompt']) {
        expect((await boxOf(page.getByTestId(id))).bottom, id).toBeLessThanOrEqual(recent.y);
      }

      await outputs(page).last().scrollIntoViewIfNeeded();
      await expect(outputs(page).last()).toBeInViewport({ ratio: 0.5 });
      await expect(page.getByTestId('sketch-mobile-bar')).toBeInViewport({ ratio: 1 });
      await shot(page, `recent-${width}-scrolled`);
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const theme of THEMES) {
        await setTheme(page, theme);
        await waitForAnimations(page);
        await shot(page, `recent-${width}-${theme}`);
      }
    });
  }

  test('@high session sketch results listed first', async ({ page, generationStub }) => {
    const made = `made here ${RUN}`;
    generationStub.setPrompt(made);
    await setup(page, 2);
    await expect(outputs(page)).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'This session' })).toHaveCount(0);

    await drawStroke(page);
    await generate(page, generationStub);

    await expect(outputs(page)).toHaveCount(3);
    const recent = page.getByTestId('sketch-recent');
    await expect(recent.getByRole('heading', { level: 3 })).toHaveText(['This session', 'Earlier']);
    await expect(
      outputs(page)
        .first()
        .getByRole('button', { name: `Open ${made}` }),
    ).toBeVisible();
    await waitForAnimations(page);
    await shot(page, 'session-first');
  });

  test('@high 375 sticky pill bar and sheet', async ({ page, generationStub }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await setup(page, EARLIER_COUNT);
    const bar = page.getByTestId('sketch-mobile-bar');
    const barBottom = async () => {
      const box = await bar.boundingBox();
      return box ? Math.round(box.y + box.height) : 0;
    };

    await expect(page.getByTestId('tool-inspector')).toHaveCount(0);
    await expect(page.getByTestId('sketch-prompt-bar')).toHaveCount(0);
    await expect(bar).toBeInViewport({ ratio: 1 });
    await expect(bar.getByTestId('pill-button')).toBeVisible();
    await expect(bar.getByTestId('studio-generate')).toBeVisible();
    expect(await barBottom()).toBe(VIEWPORT_PHONE.height);

    const stage = await page.getByTestId('tool-stage-box').boundingBox();
    const rail = await page.getByTestId('sketch-toolbar').boundingBox();
    if (!stage || !rail) throw new Error('the stage or the rail has no box');
    expect(rail.y).toBeGreaterThanOrEqual(stage.y);
    expect(rail.y + rail.height).toBeLessThanOrEqual(stage.y + stage.height);
    await shot(page, 'mobile-375');

    await expect(outputs(page)).toHaveCount(EARLIER_COUNT);
    await expect(outputs(page).last()).not.toBeInViewport();
    await outputs(page).last().scrollIntoViewIfNeeded();
    await expect(outputs(page).last()).toBeInViewport();
    await expect(bar).toBeInViewport({ ratio: 1 });
    expect(await barBottom()).toBe(VIEWPORT_PHONE.height);

    await bar.getByTestId('pill-button').click();
    const sheet = page.getByRole('dialog', { name: 'Style' });
    await expect(sheet.getByTestId('bottom-sheet-handle')).toBeVisible();
    await expect(sheet.getByTestId('sketch-strength')).toBeVisible();
    await expect(sheet.getByTestId('sketch-model')).toBeVisible();
    expect(THEMES).toHaveLength(2);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await waitForAnimations(page);
      await shot(page, `mobile-375-sheet-${theme}`);
    }
    await sheet.getByTestId('tool-settings-done').click();
    await expect(page.getByTestId('bottom-sheet')).toHaveCount(0);
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  test('@medium a file that cannot be decoded says so and attaches nothing', async ({
    page,
    generationStub,
  }) => {
    const { sent } = await setup(page);
    await switchTo(page, 'Upload');
    await page.getByTestId('sketch-prompt').fill(PROMPT);
    await uploadInput(page).setInputFiles({
      name: `broken-${RUN}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from('not a png'),
    });
    await expect(uploadError(page)).toContainText(UNREADABLE_COPY);
    await expect(uploadPreview(page)).toHaveCount(0);
    await expect(generateButton(page)).toBeDisabled();
    expect(sent).toHaveLength(0);
    expect(generationStub.generateRequestCount()).toBe(0);
  });

  for (const width of [1440, 375]) {
    test(`@high keyboard focus stays on the stage through a first run that fails, at ${width}`, async ({
      page,
      generationStub,
    }) => {
      await page.setViewportSize({ width, height: 812 });
      const stage = page.getByRole('group', { name: 'Sketch stage' });
      await setup(page, 0);
      await drawStroke(page);
      generationStub.setNextProgressError();
      await page.getByTestId('sketch-prompt').fill(PROMPT);
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
      await expect(page.getByTestId('studio-error-state')).toBeVisible();
      await expect(stage).toBeFocused();
      expect(generationStub.generateRequestCount()).toBe(1);
    });
  }

  test.describe('a refused download', () => {
    test.use({ expectedConsoleErrors: REFUSED_DOWNLOAD_ERRORS });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high a result that was not saved can be tried again, at ${viewport.width}`, async ({
        page,
        generationStub,
      }) => {
        await page.setViewportSize(viewport);
        await setup(page);
        // No `_id`: the history had no room for it.
        const { _id, ...unsaved } = earlierImage(0);
        await stubUnsavedResult(page, { image: { ...unsaved, prompt: PROMPT } });
        const downloads = await stubDownloads(page);
        await drawStroke(page);
        await generate(page, generationStub);
        await expectUnsavedNoticeRetries(page, downloads, {
          noun: 'image',
          onRefused: async () => {
            await waitForAnimations(page);
            await shot(page, `unsaved-refused-${viewport.width}`);
          },
        });
        expect(generationStub.generateRequestCount()).toBe(1);
      });
    }
  });

  test('@high at 375 the notice and its dialog use the app’s buttons and font', async ({
    page,
    generationStub,
  }) => {
    await page.setViewportSize(VIEWPORT_PHONE);
    await setup(page);
    const { _id, ...unsaved } = earlierImage(0);
    await stubUnsavedResult(page, { image: { ...unsaved, prompt: PROMPT } });
    await drawStroke(page);
    await generate(page, generationStub);
    await expect(page.getByTestId('unsaved-result-notice')).toBeVisible();
    await expectNoticeUsesAppButtons(page);

    // Back to drawing under the notice, the tools are still on screen without a scroll.
    await page.getByTestId('sketch-edit').click();
    await expect(page.getByTestId('sketch-toolbar')).toBeVisible();
    await waitForAnimations(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect
      .poll(async () => (await boxOf(page.getByTestId('sketch-toolbar'))).bottom)
      .toBeLessThanOrEqual((await boxOf(page.getByTestId('sketch-mobile-bar'))).y);

    await page.getByTestId('unsaved-dismiss').press('Enter');
    await expectDiscardDialogUsesBodyFont(page);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await waitForAnimations(page);
      await shot(page, `unsaved-dialog-375-${theme}`);
    }
  });

  test('@critical only a confirmed discard drops a picture that was not saved', async ({
    page,
    generationStub,
  }) => {
    await setup(page);
    const { _id, ...unsaved } = earlierImage(0);
    await stubUnsavedResult(page, { image: { ...unsaved, prompt: PROMPT } });
    await drawStroke(page);
    await generate(page, generationStub);
    const notice = page.getByTestId('unsaved-result-notice');
    await expect(notice).toContainText(/this image wasn't saved/i);

    await page.reload();
    await clerk.loaded({ page });
    await expect(notice).toContainText(/your last image wasn't saved/i);
    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      await page.setViewportSize(viewport);
      await notice.scrollIntoViewIfNeeded();
      for (const theme of ['light', 'dark']) {
        await page.evaluate(
          (isDark) => document.documentElement.classList.toggle('tw-dark', isDark),
          theme === 'dark',
        );
        await waitForAnimations(page);
        await shot(page, `unsaved-after-reload-${viewport.width}-${theme}`);
      }
    }
    await page.setViewportSize(VIEWPORT_DESKTOP);
    await drawStroke(page);
    await generate(page, generationStub);

    // Another sketch, then another page.
    await page.getByTestId('sketch-edit').click();
    await switchTo(page, 'Upload');
    await attach(page, {
      name: 'another.png',
      mimeType: 'image/png',
      buffer: await makeImage(page, 'image/png'),
    });
    await expect(notice).toBeVisible();
    await page.getByRole('tab', { name: 'Explore' }).click();
    await expect(page).not.toHaveURL(/tools\/sketch/);
    await page.goBack();
    await expect(notice).toBeVisible();

    const dismiss = page.getByTestId('unsaved-dismiss');
    await dismiss.press('Enter');
    await page.keyboard.press('Escape');
    await expectFocusOn(page, dismiss);
    await dismiss.press('Enter');
    await page.getByTestId('unsaved-discard-confirm').press('Enter');
    await expect(notice).toHaveCount(0);
    await expectFocusOn(page, page.getByTestId('tool-stage-box'));
  });

  test.describe('deleting an output', () => {
    test.use({ expectedConsoleErrors: REFUSED_DELETE_ERRORS });

    for (const viewport of [VIEWPORT_DESKTOP, VIEWPORT_PHONE]) {
      test(`@high only deleting the output on the stage takes it off, at ${viewport.width}`, async ({
        page,
        generationStub,
      }) => {
        await page.setViewportSize(viewport);
        const made = `deleted ${RUN}`;
        const earlier = earlierImage(0).prompt;
        generationStub.setPrompt(made);
        await setup(page);
        const deletes = await stubDeletes(page);
        await drawStroke(page);
        await generate(page, generationStub);

        deletes.failNext();
        await deleteOutput(page, made, /^Could not delete/);
        await expect(result(page)).toBeVisible();
        await deleteOutput(page, earlier);
        await expect(outputs(page)).toHaveCount(1);
        await expect(result(page)).toBeVisible();
        await expectFocusOn(page, moreButton(page, made));

        await deleteOutput(page, made);
        await expect(result(page)).toHaveCount(0);
        await expect(canvas(page)).toBeVisible();
        expect(await inkOn(page)).toBeGreaterThan(0);
        await expect(outputs(page)).toHaveCount(0);
        await expectFocusOn(page, page.getByRole('heading', { name: 'Recent images' }));
        expect(deletes.accepted()).toBe(2);
        await waitForAnimations(page);
        await shot(page, `deleted-${viewport.width}`);
      });
    }

    test('@high deleting an earlier output that is open empties the stage', async ({
      page,
      generationStub,
    }) => {
      await setup(page);
      await stubDeletes(page);
      const earlier = earlierImage(0).prompt;
      await page.getByRole('button', { name: `Open ${earlier}` }).click();
      await expect(page.getByTestId('tool-output-view')).toBeVisible();
      await deleteOutput(page, earlier);
      await expect(page.getByTestId('tool-output-view')).toHaveCount(0);
      await expect(canvas(page)).toBeVisible();
      await expectFocusOn(page, page.getByRole('heading', { name: 'Recent images' }));
    });
  });
});
