/** Cross-screen sweep: motion, keyboard, 375 px, accessibility, contrast and request payloads. */
import { mergeTests, type Locator, type Page } from '@playwright/test';

import { test as generationTest } from '../fixtures/generation';
import { test as mediaTest, type MediaGenerationStub } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import {
  auditNames,
  installMotionProbe,
  readContrast,
  recordedMotion,
} from '../support/pageAudits';
import {
  compose,
  generateButton,
  LIBRARY_ASSETS,
  libraryOf,
  openScreen,
  REFERENCE_URL,
  resultOf,
  SCREENS,
  screenOf,
  STUDIOS,
  type Screen,
  type ScreenId,
} from '../support/redesignSweep';
import { setTheme, THEMES, waitForAnimations } from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);
/** Sketch generates on the image endpoint, whose stub owns the progress stream in these tests. */
const sketchTest = mergeTests(qaTest, mediaTest, generationTest);

const USER_MENU = 'user-menu-trigger';
/** Each arrow press seeks 5 s: further than playback alone can get while the assertion polls. */
const SEEK_PRESSES = 4;
const PRESSES_SECONDS = SEEK_PRESSES * 5;
const SHOT_DIR = 'test-results/qa/redesign-sweep';
const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_PHONE = { width: 375, height: 812 };
const MIN_TAP_PX = 44;
const EDGE_PX = 1;
const MAX_TAB_PRESSES = 120;
const TEXT = {
  prompt: 'e2e sweep calm rain',
  lyrics: '[Verse]\nRain on the window tonight',
};

/** Stubbed image requests answer with nothing for this; the sketch prompt is prefixed server-side. */
const SKETCH_PROMPT = `Use the reference sketch as composition guide. ${TEXT.prompt}`;

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });

const frame = (page: Page) => page.getByTestId('studio-frame');
const player = (page: Page) => page.getByTestId('mini-player');
const libraryTab = (page: Page, id: string) => page.getByTestId(`library-tab-${id}`);

test.use({ viewport: VIEWPORT_DESKTOP });

// ---- reduced motion ---------------------------------------------------------------------------

async function hoverEach(page: Page, targets: Locator[]) {
  for (const target of targets) {
    if ((await target.count()) === 0) continue;
    // Forced: the pointer goes where a user would put it, and an overlay there takes the hover.
    await target.first().hover({ force: true });
  }
}

/** Arrive on the empty studio, hover, generate, then hover what arrived. */
async function runStudio(page: Page, screen: Screen, stub: MediaGenerationStub) {
  await openScreen(page, screen, { stub, seeded: false });
  await compose(page, screen, TEXT);
  await hoverEach(page, [page.getByTestId('pill-button'), generateButton(page)]);
  await generateButton(page).click();
  await expect(resultOf(page, screen)).toBeVisible();
  await expect(frame(page)).toHaveAttribute('data-state', 'split');
  await expect(page.getByTestId('studio-hero')).toHaveCount(0);
  await hoverEach(page, [resultOf(page, screen), generateButton(page)]);
}

async function openAndCloseAccountMenu(page: Page) {
  const panel = page.getByTestId('user-menu-panel');
  await page.getByTestId(USER_MENU).click();
  await expect(panel).toBeVisible();
  await waitForAnimations(page);
  await page.getByTestId(USER_MENU).click();
  await expect(panel).toHaveCount(0);
}

async function runLibrary(page: Page, stub: MediaGenerationStub) {
  await openScreen(page, screenOf('library'), { stub });
  await openAndCloseAccountMenu(page);
  await hoverEach(page, [
    page.getByTestId('track-row'),
    page.getByTestId('track-row-play'),
    libraryTab(page, 'songs'),
  ]);
  await libraryTab(page, 'songs').click();
  await expect(libraryTab(page, 'songs')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('track-row')).toHaveCount(1);
  await page.getByTestId('library-select-toggle').click();
  await expect(page.getByTestId('library-select-check').first()).toBeVisible();
}

async function expectStill(page: Page, screen: Screen) {
  await waitForAnimations(page);
  expect(await recordedMotion(page), `transform motion on ${screen.name}`).toEqual([]);
  await shot(page, `reduced-${screen.id}`);
}

async function preferReducedMotion(page: Page, value: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion: value });
  await installMotionProbe(page);
}

test(
  'the motion probe records transform motion when reduced motion is not requested',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await preferReducedMotion(page, 'no-preference');
    await runStudio(page, screenOf('music'), mediaGenerationStub);
    await expect.poll(async () => (await recordedMotion(page)).length).toBeGreaterThan(0);
  },
);

for (const screen of STUDIOS.filter(({ id }) => id !== 'sketch')) {
  test(
    `reduced motion: no transform motion on ${screen.name} and its state still changes`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      await preferReducedMotion(page, 'reduce');
      await runStudio(page, screen, mediaGenerationStub);
      await expectStill(page, screen);
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    },
  );
}

sketchTest(
  'reduced motion: no transform motion on Sketch and its state still changes',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub, generationStub }) => {
    await preferReducedMotion(page, 'reduce');
    await runStudio(page, screenOf('sketch'), mediaGenerationStub);
    await expectStill(page, screenOf('sketch'));
    expect(generationStub.generateRequestCount()).toBe(1);
  },
);

test(
  'reduced motion: no transform motion on Library and its state still changes',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await preferReducedMotion(page, 'reduce');
    await runLibrary(page, mediaGenerationStub);
    await expectStill(page, screenOf('library'));
  },
);

// ---- keyboard only ----------------------------------------------------------------------------

async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < MAX_TAB_PRESSES; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

/** Tabs to every visible pill; each one that opens a popover also closes it with Escape. */
async function reachEveryPill(page: Page) {
  let opened = 0;
  const pills = page.getByTestId('pill-button').filter({ visible: true });
  await expect(pills.first()).toBeVisible();
  const total = await pills.count();

  for (let index = 0; index < total; index += 1) {
    const pill = pills.nth(index);
    await tabTo(page, pill);
    if ((await pill.getAttribute('aria-disabled')) === 'true') continue;
    // A pill without a popover is a plain toggle; reaching it is all there is to check.
    if ((await pill.getAttribute('aria-expanded')) === null) continue;
    await page.keyboard.press('Enter');
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
    await expect(pill).toBeFocused();
    opened += 1;
  }
  return opened;
}

const PILL_SCREENS: ScreenId[] = ['music', 'speech', 'video'];

for (const id of PILL_SCREENS) {
  const screen = screenOf(id);
  test(
    `keyboard only: reach every pill on ${screen.name}, Escape returns focus and Use model picks`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screen, { stub: mediaGenerationStub });
      expect(await reachEveryPill(page)).toBeGreaterThan(0);

      const modelPill = page.getByRole('button', { name: /^Model:/ }).filter({ visible: true });
      await tabTo(page, modelPill);
      const before = await modelPill.getAttribute('aria-label');
      await page.keyboard.press('Enter');
      const picker = page.getByRole('dialog', { name: /^Choose a/ });
      await expect(picker).toBeVisible();
      const options = picker.getByRole('option');
      const chosen = picker.locator('[role="option"][aria-selected="true"]');
      await tabTo(page, chosen);
      const keys = await options.evaluateAll((rows) =>
        rows.map((row) => row.getAttribute('data-model-key')),
      );
      const start = keys.indexOf(await chosen.getAttribute('data-model-key'));
      const step = start === keys.length - 1 ? -1 : 1;
      await page.keyboard.press(step === 1 ? 'ArrowDown' : 'ArrowUp');
      await expect(options.nth(start + step)).toHaveAttribute('aria-selected', 'true');
      await expect(chosen).toBeFocused();
      await tabTo(page, picker.getByTestId('media-model-use'));
      await shot(page, `keyboard-picker-${screen.id}`);
      await page.keyboard.press('Enter');
      await expect(picker).toHaveCount(0);
      await expect(modelPill).not.toHaveAttribute('aria-label', before!);
      await expect(modelPill).toBeFocused();
      expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
    },
  );
}

// One model each, so there is nothing to switch to in a picker.
for (const id of ['song', 'sketch'] as const) {
  test(
    `keyboard only: reach every pill on ${screenOf(id).name} and Escape returns focus`,
    { tag: '@critical' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screenOf(id), { stub: mediaGenerationStub });
      expect(await reachEveryPill(page)).toBeGreaterThan(0);
      expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
    },
  );
}

test(
  'keyboard only: change Library tab with arrows, select and bulk delete',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    const library = await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
    await tabTo(page, libraryTab(page, 'all'));
    await page.keyboard.press('ArrowRight');
    const selected = page.locator(
      '[role="tab"][data-testid^="library-tab-"][aria-selected="true"]',
    );
    await expect(selected).not.toHaveAttribute('data-testid', 'library-tab-all');
    await expect(selected).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(libraryTab(page, 'all')).toHaveAttribute('aria-selected', 'true');
    await expect(libraryTab(page, 'all')).toBeFocused();

    await tabTo(page, page.getByTestId('library-select-toggle'));
    await page.keyboard.press('Enter');
    const [first, second] = LIBRARY_ASSETS;
    for (const asset of [first!, second!]) {
      const box = page.getByRole('checkbox', { name: `Select ${asset.title}`, exact: true });
      await tabTo(page, box);
      await page.keyboard.press('Space');
      await expect(box).toBeChecked();
    }
    await expect(page.getByTestId('library-bulk-count')).toContainText('2');
    await tabTo(page, page.getByTestId('library-bulk-delete'));
    await page.keyboard.press('Enter');
    const confirm = page.getByTestId('library-bulk-delete-confirm');
    await tabTo(page, confirm);
    await shot(page, 'keyboard-bulk-delete');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('track-row')).toHaveCount(LIBRARY_ASSETS.length - 2);
    expect(library.bulkDeleteRequests().map((ids) => [...ids].sort())).toEqual([
      [first!.id, second!.id].sort(),
    ]);
  },
);

test(
  'keyboard only: play a track and seek in the player',
  { tag: '@critical' },
  async ({ page, mediaGenerationStub }) => {
    await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
    const row = page.getByTestId('track-row').first();
    await tabTo(page, row.getByTestId('track-row-play'));
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('mini-player-title')).toHaveText(LIBRARY_ASSETS[0]!.title);

    const scrubber = page.getByTestId('mini-player-scrubber');
    await expect(scrubber).toHaveAttribute('aria-valuetext', /of 2:00$/);
    await tabTo(page, scrubber);
    const seconds = async () => Number(await scrubber.inputValue());
    const before = await seconds();
    for (let step = 0; step < SEEK_PRESSES; step += 1) await page.keyboard.press('ArrowRight');
    await expect.poll(seconds).toBeGreaterThanOrEqual(before + PRESSES_SECONDS);
    await shot(page, 'keyboard-seek');
  },
);

// ---- 375 px -----------------------------------------------------------------------------------

/**
 * True when nothing paints over the element along both of its centre lines. Corners are left out:
 * on a fully rounded button they fall outside its shape and hit the parent.
 */
const isUncovered = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const inset = 6;
    const middleX = box.left + box.width / 2;
    const middleY = box.top + box.height / 2;
    const points = [
      [middleX, middleY],
      [box.left + inset, middleY],
      [box.right - inset, middleY],
      [middleX, box.top + inset],
      [middleX, box.bottom - inset],
    ] as const;
    return points.every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
  });

async function expectNoSideScroll(page: Page) {
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
}

/**
 * The frame clips its overflow, which scrollWidth cannot see, so every control in it is measured.
 * Controls inside a sideways scroller are reachable by scrolling and are left out.
 */
async function expectNothingClipped(page: Page) {
  const audit = await frame(page).evaluate((root, edge) => {
    const scrolls = (el: Element) => {
      for (let node = el.parentElement; node && node !== root; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
      }
      return false;
    };
    const controls = [...root.querySelectorAll('button, input, textarea, [role=textbox]')].filter(
      (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    );
    const outside = controls.filter((el) => {
      const box = el.getBoundingClientRect();
      const isSized = box.width > 1 && box.height > 1;
      return isSized && !scrolls(el) && (box.left < -edge || box.right > innerWidth + edge);
    });
    return { scanned: controls.length, outside: outside.map((el) => el.outerHTML.slice(0, 160)) };
  }, EDGE_PX);
  expect(audit.scanned).toBeGreaterThan(0);
  expect(audit.outside).toEqual([]);
}

/** Inside the viewport sideways and at least 44 px both ways. */
async function expectTapTargets(targets: Locator) {
  const all = await targets.filter({ visible: true }).all();
  expect(all.length, `no target for ${String(targets)}`).toBeGreaterThan(0);
  for (const target of all) {
    const box = (await target.boundingBox())!;
    expect(box.height, `height of ${String(targets)}`).toBeGreaterThanOrEqual(MIN_TAP_PX - 0.5);
    expect(box.width, `width of ${String(targets)}`).toBeGreaterThanOrEqual(MIN_TAP_PX - 0.5);
    expect(box.x).toBeGreaterThanOrEqual(-EDGE_PX);
    expect(box.x + box.width).toBeLessThanOrEqual(VIEWPORT_PHONE.width + EDGE_PX);
  }
}

/** A reload would drop the player, so the studio is reached through the app's own router. */
async function goWithPlayer(page: Page, screen: Screen) {
  await page.evaluate((to) => {
    const root = document.querySelector('#app') as Element & {
      __vue_app__: { config: { globalProperties: { $router: { push: (path: string) => void } } } };
    };
    root.__vue_app__.config.globalProperties.$router.push(to);
  }, screen.path);
  await expect(page).toHaveURL(new RegExp(`${screen.path}$`));
}

async function playFromLibrary(page: Page) {
  await page.getByTestId('track-row').first().getByTestId('track-row-play').click();
  await expect(page.getByTestId('mini-player-title')).toHaveText(LIBRARY_ASSETS[0]!.title);
}

test.describe('phone', () => {
  test.use({ viewport: VIEWPORT_PHONE });

  for (const screen of STUDIOS) {
    test(
      `375: ${screen.name} has no side scroll, 44 px targets and Generate clear of the player`,
      { tag: '@high' },
      async ({ page, mediaGenerationStub }) => {
        // With its own saved work the studio is in its split layout, the one with the Generate bar.
        const own = libraryOf(screen).filter(({ id }) => !LIBRARY_ASSETS.some((a) => a.id === id));
        const assets = [...LIBRARY_ASSETS, ...own];
        await openScreen(page, screenOf('library'), { stub: mediaGenerationStub, assets });
        await playFromLibrary(page);
        await goWithPlayer(page, screen);
        if (screen.asset) await expect(frame(page)).toHaveAttribute('data-state', 'split');
        await expect(generateButton(page)).toBeVisible();
        await expect(player(page)).toBeVisible();
        await waitForAnimations(page);

        await expectNoSideScroll(page);
        await expectNothingClipped(page);
        await expectTapTargets(generateButton(page));
        const generate = generateButton(page);
        await expect(generate).toBeInViewport({ ratio: 1 });
        const button = (await generate.boundingBox())!;
        const bar = (await player(page).boundingBox())!;
        expect(button.y + button.height).toBeLessThanOrEqual(bar.y + EDGE_PX);
        expect(await isUncovered(generate)).toBe(true);
        await shot(page, `375-${screen.id}`);

        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await expectNoSideScroll(page);
        await expect(generate).toBeInViewport({ ratio: 1 });
        await expect.poll(() => isUncovered(generate)).toBe(true);
      },
    );
  }

  // Audio in the player but no saved video: the Video studio is still on its first-run hero,
  // where there is no sticky bar and Generate is reached by scrolling.
  test(
    '375: Generate on the empty Video studio scrolls clear of the player',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
      await playFromLibrary(page);
      await goWithPlayer(page, screenOf('video'));
      await expect(frame(page)).toHaveAttribute('data-state', 'hero');
      await expect(player(page)).toBeVisible();
      await waitForAnimations(page);
      await expectNoSideScroll(page);
      await expectNothingClipped(page);
      const generate = generateButton(page);
      await generate.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await expect(generate).toBeInViewport({ ratio: 1 });
      await expect.poll(() => isUncovered(generate)).toBe(true);
    },
  );

  test(
    '375: Library has no side scroll and 44 px tabs and player control',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
      await playFromLibrary(page);
      await waitForAnimations(page);
      await expectNoSideScroll(page);
      // The tab strip scrolls sideways by design (R74), so each tab is brought into view first.
      for (const tab of await page.getByTestId('library-tabs').getByRole('tab').all()) {
        await tab.scrollIntoViewIfNeeded();
        await expectTapTargets(tab);
      }
      await expectTapTargets(player(page).getByRole('button', { name: /^(Play|Pause)/ }));
      await shot(page, '375-library');
    },
  );

  test(
    '375: the Play control on a Library track row is a 44 px target',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
      await expectTapTargets(page.getByTestId('track-row-play'));
    },
  );

  test(
    '375: the Library Select toggle is a 44 px target',
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
      await expectTapTargets(page.getByTestId('library-select-toggle'));
    },
  );
});

// ---- accessibility ----------------------------------------------------------------------------

async function expectLandmarks(page: Page, screen: Screen) {
  await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toHaveCount(1);
  if (screen.id === 'library') {
    await expect(page.getByRole('tablist', { name: 'Library type' })).toMatchAriaSnapshot(`
      - tablist "Library type":
        - tab /All/ [selected]
    `);
    return;
  }
  await expect(generateButton(page)).toMatchAriaSnapshot(
    `- button /Generate|Make|Watermark|Add captions/`,
  );
}

for (const screen of SCREENS) {
  test(
    `accessibility: ${screen.name} has named controls, alt text, unique ids and its landmarks`,
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      await openScreen(page, screen, { stub: mediaGenerationStub });
      await waitForAnimations(page);
      await expectLandmarks(page, screen);
      const audit = await auditNames(page);
      expect(audit.scanned).toBeGreaterThan(3);
      expect(audit.problems).toEqual([]);
    },
  );
}

test(
  'accessibility: the header user menu button has a name when the user has no avatar',
  { tag: '@high' },
  async ({ page, mediaGenerationStub }) => {
    await openScreen(page, screenOf('library'), { stub: mediaGenerationStub });
    await expect(page.getByTestId(USER_MENU)).toHaveAccessibleName(/\S/);
  },
);

// ---- contrast ---------------------------------------------------------------------------------

/** Entrance fades would otherwise be measured half way, or skipped as invisible. */
const effectiveOpacity = (locator: Locator) =>
  locator.evaluate((el) => {
    let opacity = 1;
    for (let node: Element | null = el; node; node = node.parentElement) {
      opacity *= Number(getComputedStyle(node).opacity);
    }
    return opacity;
  });

for (const screen of STUDIOS) {
  for (const theme of THEMES) {
    test(
      `contrast: the ${screen.name} hero composer and pills meet AA in ${theme}`,
      { tag: '@high' },
      async ({ page, mediaGenerationStub }) => {
        await openScreen(page, screen, { stub: mediaGenerationStub, seeded: false });
        await setTheme(page, theme);
        await waitForAnimations(page);
        const pill = page.getByTestId('pill-button').filter({ visible: true });
        if ((await pill.count()) > 0)
          await expect.poll(() => effectiveOpacity(pill.first())).toBe(1);
        // The generate button is dimmed while disabled; its wrapper carries the entrance fade.
        await expect.poll(() => effectiveOpacity(generateButton(page).locator('..'))).toBe(1);
        const readings = await readContrast(frame(page));
        expect(readings.length).toBeGreaterThan(2);
        await shot(page, `contrast-${screen.id}-${theme}`);
        const low = readings
          .filter(({ ratio, required }) => ratio < required)
          .map(({ text, ratio }) => `"${text}" ${ratio.toFixed(2)}`);
        expect(low).toEqual([]);
      },
    );
  }
}

// ---- unchanged requests -----------------------------------------------------------------------

/** Literals taken from the composers as they were before the redesign (commit 4ec2a38). */
const PAYLOADS: Record<Exclude<ScreenId, 'library' | 'sketch'>, [string, object]> = {
  song: ['/generate/audio/song', { prompt: TEXT.prompt, lyrics: TEXT.lyrics }],
  music: ['/generate/audio/music', { modelKey: 'LYRIA_2', prompt: TEXT.prompt }],
  speech: [
    '/generate/audio/speech',
    { modelKey: 'INWORLD_TTS_2', text: TEXT.prompt, voice: 'Ashley' },
  ],
  video: [
    '/generate/video',
    { modelKey: 'P_VIDEO', prompt: TEXT.prompt, durationSec: 5, resolution: '720p', draft: true },
  ],
  'image-watermark': [
    '/generate/tools/image-watermark',
    {
      uploadId: 'e2e-sweep-upload',
      watermarkText: TEXT.prompt,
      position: 'bottom-right',
      scale: 0.18,
      opacity: 0.65,
    },
  ],
  'video-watermark': [
    '/generate/tools/video-watermark',
    { uploadId: 'e2e-sweep-upload', watermarkText: TEXT.prompt, size: 40 },
  ],
  autocaption: ['/generate/tools/autocaption', { uploadId: 'e2e-sweep-upload' }],
};

async function submit(page: Page, screen: Screen, stub: MediaGenerationStub) {
  await openScreen(page, screen, { stub, seeded: false });
  await compose(page, screen, TEXT);
  const posted = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      /\/generate\//.test(request.url()) &&
      !request.url().includes('reference-images'),
  );
  await generateButton(page).click();
  const request = await posted;
  await expect(resultOf(page, screen)).toBeVisible();
  return { path: new URL(request.url()).pathname, body: request.postDataJSON() as object };
}

for (const screen of STUDIOS.filter(({ id }) => id !== 'sketch')) {
  test(
    `unchanged request: ${screen.name} posts the same path and payload as before the redesign`,
    { tag: '@high' },
    async ({ page, mediaGenerationStub }) => {
      const [path, body] = PAYLOADS[screen.id as keyof typeof PAYLOADS];
      const sent = await submit(page, screen, mediaGenerationStub);
      expect(sent.path).toBe(path);
      expect(sent.body).toEqual({ ...body, jobId: expect.any(String) });
      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);
    },
  );
}

sketchTest(
  'unchanged request: Sketch posts the same path and payload as before the redesign',
  { tag: '@high' },
  async ({ page, mediaGenerationStub, generationStub }) => {
    const sent = await submit(page, screenOf('sketch'), mediaGenerationStub);
    expect(sent.path).toBe('/generate/image');
    expect(sent.body).toEqual({
      jobId: expect.any(String),
      userId: process.env.E2E_CLERK_USER_ID,
      modelId: 'SEEDREAM_4',
      modelName: expect.any(String),
      imageType: 'square',
      prompt: SKETCH_PROMPT,
      aspectRatio: '1:1',
      numOfOutputs: 1,
      enhanceMode: 'auto',
      styleId: expect.anything(),
      referenceImageUrls: [REFERENCE_URL],
      source: 'sketch',
    });
    expect(generationStub.generateRequestCount()).toBe(1);
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  },
);
