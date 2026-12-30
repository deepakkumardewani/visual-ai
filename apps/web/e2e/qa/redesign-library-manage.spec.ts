import { mergeTests, type Locator, type Page, type Route } from '@playwright/test';
import { CURRENT_INTRO_VERSION, FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { test as mediaTest, type MediaGenerationStub } from '../fixtures/media';
import { expect, test as qaTest } from '../fixtures/qa';
import { E2E_WEB_ORIGIN, requireEnv } from '../support/env';
import { allFlags, stubFlags } from '../support/flagsMock';
import { setTheme, THEMES } from '../support/toolClip';

const test = mergeTests(qaTest, mediaTest);

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const SHOT_DIR = 'test-results/qa/redesign-library-manage';
const MEDIA_URL = `${E2E_WEB_ORIGIN}/e2e-media`;
const URL_BY_TYPE: Record<MediaAssetDto['type'], string> = {
  audio: `${MEDIA_URL}/sample.mp3`,
  video: `${MEDIA_URL}/placeholder.mp4`,
  image: `${MEDIA_URL}/placeholder.webp`,
};
const API_CORS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};
// The shared sample.mp3 is about a second long; playback must outlast every check.
const LONG_TONE_URL = `${MEDIA_URL}/manage-long-tone.wav`;
const LONG_TONE_SEC = 120;
const LONG_TONE_RATE_HZ = 8000;
const WAV_HEADER_BYTES = 44;
const PCM_8BIT_SILENCE = 128;
const FLAKY_AUDIO_URL = `${MEDIA_URL}/manage-flaky-tone.wav`;
/** MEDIA_TITLE_MAX is 120 (SPEC R46). */
const LONG_TITLE = 'An extremely long track title '.repeat(4);
const RENAME_EMPTY_MESSAGE = "Title can't be empty";
const RENAME_FAILED_MESSAGE = "Couldn't rename the track. Try again.";
const AUDIO_ERROR_MESSAGE = "Couldn't load audio";
/** Mirrors the page size of the history store, so one more item needs a second page. */
const MEDIA_PAGE_SIZE = 50;
/** The shared ease-out curve of the motion spec, as the browser reports it. */
const OUT_EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** Enough for a three-digit count in the select bar. */
const MANY_IMAGES = 120;
/** The free plan's history cap, where the "History full" note appears. */
const FREE_HISTORY_CAP = 100;
/** WCAG AA for small text. */
const MIN_TEXT_CONTRAST = 4.5;
/** --tw-accent, the same copper in both themes. */
const ACCENT_RING = '2px solid rgb(201, 138, 90)';
/** Upper bound on Tab presses needed to reach any control of the page. */
const MAX_TAB_PRESSES = 80;

/** A cold load boots the app, signs in through Clerk and fetches flags and data: more than 5s. */
const FIRST_LOAD_TIMEOUT_MS = 20_000;

/** Both pages render ImageActionButtons on their image tiles. */
const IMAGE_TILE_PAGES = [
  { name: 'Create', path: '/create' },
  { name: 'Account favorites', path: '/profile?tab=favorites' },
];

const PHONE = { width: 375, height: 700 };
/** Enough rows above Cedar that its details open past the bottom of a phone screen. */
const PHONE_TITLES = ['Amber', 'Birch', 'Dune', 'Cedar', 'Elm', 'Fern'];

type AssetOptions = {
  title: string;
  type?: MediaAssetDto['type'];
  /** Higher is older, so list order in a test reads newest to oldest. */
  age: number;
  url?: string;
};

function asset({ title, type = 'audio', age, url }: AssetOptions): MediaAssetDto {
  return {
    id: `manage-${age}-${type}`,
    type,
    feature: type === 'video' ? FeatureType.VIDEO : FeatureType.MUSIC,
    modelKey: 'E2E_STUB',
    title,
    prompt: `${title} prompt`,
    url: url ?? URL_BY_TYPE[type],
    durationSec: 30,
    favorite: false,
    creditsCharged: 0,
    saved: true,
    createdAt: new Date(Date.UTC(2026, 0, 20 - age, 12)).toISOString(),
  };
}

/** Legacy image generations come with the profile, not with /media/assets. */
function imageGeneration(prompt: string, index: number, isFavorite: boolean) {
  const id = `manage-generation-${index + 1}`;
  return {
    _id: id,
    userId: E2E_USER_ID,
    prompt,
    featureType: FeatureType.IMAGE,
    isFavorite,
    createdAt: new Date(Date.UTC(2026, 0, 10, 12, 0, -index)).toISOString(),
    images: [
      {
        name: id,
        aiImageUrl: URL_BY_TYPE.image,
        aiImagePublicId: `e2e/${id}`,
        resolution: '1x1',
        aspectRatio: '1:1',
        width: 1,
        height: 1,
        format: 'webp',
        bytes: 0,
      },
    ],
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  if (route.request().method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: API_CORS });
  }
  return route.fulfill({ status, headers: API_CORS, json: body });
}

interface AccountOptions {
  imagePrompts?: string[];
  areImagesFavorite?: boolean;
  failImageDelete?: boolean;
  albumNames?: string[];
  failAlbumAdd?: boolean;
}

/**
 * The profile and every legacy image mutation, kept in memory so a reload shows what the page
 * saved. Returns what the image bulk deletes, favorite toggles and album adds asked for.
 */
async function stubAccount(page: Page, options: AccountOptions = {}) {
  const { imagePrompts = [], failImageDelete = false, albumNames = [], failAlbumAdd } = options;
  const { areImagesFavorite = false } = options;
  let history = imagePrompts.map((prompt, index) =>
    imageGeneration(prompt, index, areImagesFavorite),
  );
  const imageBulkDeletes: string[][] = [];
  const imageFavorites: string[] = [];
  const albumAdds: { albumId: string; imageIds: string[] }[] = [];
  const albums = albumNames.map((name, index) => ({
    id: `manage-album-${index + 1}`,
    name,
    imageIds: [] as string[],
    count: 0,
    coverImageIds: [],
  }));
  await stubFlags(page, allFlags(true));
  await page.route(`**/users/${E2E_USER_ID}`, (route) => {
    if (!['GET', 'OPTIONS'].includes(route.request().method())) return route.fallback();
    return fulfillJson(route, {
      userId: E2E_USER_ID,
      userName: 'e2e_user',
      firstName: 'E2E',
      lastName: 'User',
      fullName: 'E2E User',
      email: 'e2e@example.com',
      credits: 100,
      dailyCredits: 10,
      referralCode: 'E2E',
      // Otherwise the intro modal opens over the page.
      seenIntroVersion: CURRENT_INTRO_VERSION,
      referrals: [],
      payments: [],
      history,
      favorites: [],
      activities: [],
    });
  });
  await page.route('**/collections?**', (route) =>
    fulfillJson(route, { success: true, collections: albums }),
  );
  await page.route(/\/collections\/[^/]+\/images$/, (route) => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, null);
    const albumId = new URL(route.request().url()).pathname.split('/').at(-2) ?? '';
    const { imageIds } = route.request().postDataJSON() as {
      imageIds: string[];
    };
    albumAdds.push({ albumId, imageIds });
    if (failAlbumAdd) return fulfillJson(route, { message: 'Add failed' }, 500);
    const album = albums.find(({ id }) => id === albumId);
    return fulfillJson(route, { success: true, collection: { ...album, imageIds } });
  });
  // Not under test, and the one unstubbed read that answers 401 (a console error) on a slow sign-in.
  await page.route(/\/explore\/feed/, (route) =>
    fulfillJson(route, { items: [], nextCursor: null }),
  );
  await page.route(/\/image\/favorite$/, (route) => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, null);
    const { imageId } = route.request().postDataJSON() as { imageId: string };
    imageFavorites.push(imageId);
    history = history.map((item) =>
      item._id === imageId ? { ...item, isFavorite: !item.isFavorite } : item,
    );
    return fulfillJson(route, {
      isFavorite: history.find((item) => item._id === imageId)?.isFavorite ?? false,
    });
  });
  await page.route(/\/image\/delete(\/bulk)?$/, (route) => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, null);
    const body = route.request().postDataJSON() as {
      imageIds?: string[];
      image?: { _id: string };
    };
    const ids = body.imageIds ?? [body.image?._id ?? ''];
    if (body.imageIds) imageBulkDeletes.push(ids);
    if (failImageDelete) return fulfillJson(route, { message: 'Delete failed' }, 500);
    history = history.filter((item) => !ids.includes(item._id));
    return fulfillJson(route, { success: true });
  });
  return {
    imageBulkDeletes: () => imageBulkDeletes.map((ids) => [...ids]),
    imageFavorites: () => [...imageFavorites],
    albumAdds: () => [...albumAdds],
  };
}

/** A silent mono 8-bit PCM WAV, so long playback needs no binary asset in the repo. */
function silentWav(seconds: number): Buffer {
  const dataBytes = seconds * LONG_TONE_RATE_HZ;
  const wav = Buffer.alloc(WAV_HEADER_BYTES + dataBytes, PCM_8BIT_SILENCE);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(WAV_HEADER_BYTES - 8 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(LONG_TONE_RATE_HZ, 24);
  wav.writeUInt32LE(LONG_TONE_RATE_HZ, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

const fulfillTone = (route: Route) =>
  route.fulfill({
    status: 200,
    contentType: 'audio/wav',
    headers: { 'Access-Control-Allow-Origin': E2E_WEB_ORIGIN },
    body: silentWav(LONG_TONE_SEC),
  });

type ProbeWindow = Window & { __audio: Set<HTMLMediaElement> };

/** The player's audio element is never attached to the DOM, so record it when it plays. */
async function installAudioProbe(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as ProbeWindow;
    win.__audio = new Set();
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      win.__audio.add(this);
      return originalPlay.call(this);
    };
  });
}

const playingCount = (page: Page) =>
  page.evaluate(
    () => [...(window as unknown as ProbeWindow).__audio].filter((el) => !el.paused).length,
  );
const audioTime = (page: Page) =>
  page.evaluate(() => [...(window as unknown as ProbeWindow).__audio][0]?.currentTime ?? 0);
/** True once an unpaused element has really advanced through the given file. */
const isAudible = (page: Page, url: string) =>
  page.evaluate(
    (src) =>
      [...(window as unknown as ProbeWindow).__audio].some(
        (el) => el.currentSrc === src && !el.paused && el.currentTime > 0,
      ),
    url,
  );
const mediaSessionTitle = (page: Page) =>
  page.evaluate(() => navigator.mediaSession.metadata?.title ?? null);

const view = (page: Page) => page.getByTestId('library-view');
/** The header count shows only once sign-in and every page of the library are in. */
const libraryCount = (page: Page) => page.getByTestId('library-count');
/** The More button of each image tile. */
const tileMore = (page: Page) => page.getByRole('button', { name: 'More actions', exact: true });
const trackRows = (page: Page) => page.getByTestId('track-row');
const trackRow = (page: Page, title: string) =>
  trackRows(page).filter({
    has: page.getByRole('button', { name: `More actions for ${title}` }),
  });
const trackTitles = (page: Page) => page.getByTestId('track-row-title');
const prints = (page: Page) => page.getByTestId('visual-grid-print');
const player = (page: Page) => page.getByTestId('mini-player');
const playerTitle = (page: Page) => page.getByTestId('mini-player-title');
const favoriteToggle = (page: Page, title: string) =>
  page.getByRole('button', { name: `Favorite ${title}`, exact: true });
const trackDetail = (page: Page) => page.getByTestId('track-detail');
const renameInput = (page: Page) => page.getByTestId('inline-rename-input');
const emptyRenameError = (page: Page) => page.getByTestId('inline-rename-error');
const selectBox = (page: Page, title: string) =>
  page.getByRole('checkbox', { name: `Select ${title}`, exact: true });

interface TransitionStyle {
  duration: string;
  easing: string;
}
type FadeWindow = Window & { fades?: Record<string, TransitionStyle> };

/** What the browser computes, so a class that loses the cascade shows up. */
async function transitionOf(target: Locator): Promise<TransitionStyle> {
  return target.evaluate((element) => {
    const { transitionDuration, transitionTimingFunction } = getComputedStyle(element);
    return { duration: transitionDuration, easing: transitionTimingFunction };
  });
}

/** Notes the computed transition of every library item that starts to fade, by asset id. */
async function recordFades(page: Page) {
  await page.evaluate(() => {
    const fades: Record<string, TransitionStyle> = {};
    (window as FadeWindow).fades = fades;
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (!(target instanceof HTMLElement) || propertyName !== 'opacity') return;
      const id = target.dataset.assetId;
      if (!id) return;
      const { transitionDuration, transitionTimingFunction } = getComputedStyle(target);
      fades[id] = {
        duration: transitionDuration.split(',')[0]!,
        easing: transitionTimingFunction,
      };
    });
  });
}

async function recordedFades(page: Page) {
  return page.evaluate(() => (window as FadeWindow).fades);
}

interface RunningTransition extends TransitionStyle {
  property: string;
}
type TransitionWindow = Window & { transitions?: RunningTransition[] };

/** Notes every transition that really starts on elements matching the selector. */
async function recordTransitions(page: Page, selector: string) {
  await page.evaluate((watched) => {
    const seen: RunningTransition[] = [];
    (window as TransitionWindow).transitions = seen;
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (!(target instanceof Element) || !target.matches(watched)) return;
      const running = target
        .getAnimations()
        .find((item) => item instanceof CSSTransition && item.transitionProperty === propertyName);
      const timing = running?.effect?.getTiming();
      seen.push({
        property: propertyName,
        duration: `${Number(timing?.duration)}ms`,
        easing: timing?.easing ?? '',
      });
    });
  }, selector);
}

const recordedTransitions = (page: Page) =>
  page.evaluate(() =>
    ((window as TransitionWindow).transitions ?? []).sort((a, b) =>
      a.property.localeCompare(b.property),
    ),
  );

/**
 * Text contrast against the stacked background colours of the element and its ancestors, plus the
 * element's own `::before` wash at its current opacity.
 */
async function contrastOf(target: Locator): Promise<number> {
  return target.evaluate((element) => {
    const context = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    })!;
    const layers: { color: string; opacity: number }[] = [];
    for (let node: Element | null = element; node; node = node.parentElement)
      layers.unshift({ color: getComputedStyle(node).backgroundColor, opacity: 1 });
    const wash = getComputedStyle(element, '::before');
    if (wash.content !== 'none')
      layers.push({ color: wash.backgroundColor, opacity: Number(wash.opacity) });
    const paint = (stack: typeof layers) => {
      context.clearRect(0, 0, 1, 1);
      for (const { color, opacity } of stack) {
        context.globalAlpha = opacity;
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (channels: number[]) => {
      const [red, green, blue] = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const background = luminance(paint(layers));
    const text = luminance(
      paint([...layers, { color: getComputedStyle(element).color, opacity: 1 }]),
    );
    return (Math.max(background, text) + 0.05) / (Math.min(background, text) + 0.05);
  });
}

/** Hovers and waits for the wash to finish fading in, so contrast is read against it. */
async function hoverUntilWashed(target: Locator) {
  await target.hover();
  await expect
    .poll(() => target.evaluate((element) => getComputedStyle(element, '::before').opacity))
    .toBe('1');
}

async function expectReadable(target: Locator, name: string) {
  await expect(target).toBeVisible();
  const ratio = await contrastOf(target);
  test.info().annotations.push({ type: 'contrast', description: `${name}: ${ratio.toFixed(2)}` });
  expect.soft(ratio, `${name} contrast`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
}

/** The 2px copper ring shows at once on keyboard focus. */
async function expectAccentRing(page: Page, target: Locator, name: string) {
  // The browser shows focus rings only after a key press.
  await page.keyboard.press('Shift');
  await target.focus();
  const ring = await target.evaluate((element) => {
    const { outlineWidth, outlineStyle, outlineColor } = getComputedStyle(element);
    return `${outlineWidth} ${outlineStyle} ${outlineColor}`;
  });
  expect.soft(ring, `${name} focus ring`).toBe(ACCENT_RING);
}

/** Holds the pointer down without clicking, so nothing is triggered. */
async function expectShrinksOnPress(page: Page, target: Locator, name: string) {
  await target.hover();
  await page.mouse.down();
  await expect
    .soft(target, `${name} press state`)
    .toHaveCSS('transform', /^matrix\(0\.9\d*, 0, 0, 0\.9\d*, 0, 0\)$/);
  await page.mouse.move(0, 0);
  await page.mouse.up();
}

/** Starts select mode when it is off, then ticks each item. */
async function selectItems(page: Page, titles: string[]) {
  await page.getByTestId('library-select-toggle').click();
  for (const title of titles) {
    await selectBox(page, title).click();
    await expect(selectBox(page, title)).toHaveAttribute('aria-checked', 'true');
  }
}

/** Fully on screen from side to side, once its entrance has finished. */
async function expectInsideScreen(page: Page, target: Locator) {
  const { width } = page.viewportSize()!;
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  expect(box.x, `left edge of ${width}px`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `right edge of ${width}px`).toBeLessThanOrEqual(width);
}

/**
 * For the wait that follows a cold load only; every check after it keeps the default timeout. The
 * wait also adds to the test's budget, so a slow load leaves the checks their own time.
 */
async function waitForFirstLoad(ready: Locator) {
  test.setTimeout(test.info().timeout + FIRST_LOAD_TIMEOUT_MS);
  await expect(ready).toBeVisible({ timeout: FIRST_LOAD_TIMEOUT_MS });
}

interface OpenLibraryOptions {
  path?: string;
  /** Override when the count cannot show, for example while a later page is missing. */
  ready?: Locator;
}

async function openLibrary(page: Page, options: OpenLibraryOptions = {}) {
  const { path = '/library', ready = libraryCount(page) } = options;
  await page.goto(path);
  await waitForFirstLoad(ready);
  await expect(view(page)).toHaveAttribute('data-state', 'list');
  await expect(view(page)).toHaveAttribute('data-state', 'list');
}

async function reloadLibrary(page: Page) {
  await page.reload();
  await waitForFirstLoad(libraryCount(page));
  await expect(view(page)).toHaveAttribute('data-state', 'list');
}

async function openImageTiles(page: Page, path: string) {
  await page.goto(path);
  await waitForFirstLoad(tileMore(page).first());
}

/**
 * Holds each press, and the gap between the two, this long. The first click opens the details, and
 * the second release, two of these after that click, must beat the 350ms pause before they scroll into view.
 */
const DOUBLE_CLICK_PACE_MS = 100;

/**
 * Both clicks go to the same point of the screen, as a hand does. locator.dblclick() has no pause,
 * and a second locator click would follow a title that had moved away.
 */
async function doubleClickInPlace(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, {
    clickCount: 2,
    delay: DOUBLE_CLICK_PACE_MS,
  });
}

/** Longer than the pause before open details scroll into view, so that scroll is over too. */
const STILL_MS = 500;

async function waitUntilStill(target: Locator) {
  await target.evaluate(async (element, stillMs) => {
    let top = element.getBoundingClientRect().top;
    let since = performance.now();
    while (performance.now() - since < stillMs) {
      await new Promise(requestAnimationFrame);
      const next = element.getBoundingClientRect().top;
      if (next !== top) since = performance.now();
      top = next;
    }
  }, STILL_MS);
}

const saved = (page: Page, method: 'PATCH' | 'PUT' | 'DELETE', path: RegExp) =>
  page.waitForResponse(
    (response) => response.request().method() === method && path.test(response.url()),
  );
const ASSET_PATH = /\/media\/assets\/[^/]+$/;

async function openRowMenu(page: Page, title: string) {
  await page.getByRole('button', { name: `More actions for ${title}` }).click();
  await expect(page.getByRole('menu', { name: `Actions for ${title}` })).toBeVisible();
}

async function deleteTrack(page: Page, title: string) {
  await openRowMenu(page, title);
  await page.getByTestId('row-menu-delete').click();
  await page.getByTestId('library-delete-confirm').click();
}

async function playTrack(page: Page, title: string) {
  await trackRow(page, title).getByTestId('track-row-play').click();
  await expect(playerTitle(page)).toHaveText(title);
  await expect.poll(() => playingCount(page)).toBe(1);
  await expect.poll(() => audioTime(page)).toBeGreaterThan(0);
}

/** Keyboard only: walks the tab order until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < MAX_TAB_PRESSES; presses += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(target).toBeFocused();
}

/** Waits for every finite animation, so a screenshot never catches a cross-fade. */
async function shoot(page: Page, name: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

test.use({ viewport: { width: 1440, height: 900 } });

test.describe('without paid requests', () => {
  test.afterEach(async ({ mediaGenerationStub }) => {
    // Mock-only guard: managing the library never reaches a paid generate endpoint.
    expect(mediaGenerationStub.interceptedPosts()).toEqual([]);
  });

  test(
    'favorite an image and a media asset persists across reload',
    { tag: ['@critical'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page, { imagePrompts: ['Lighthouse print'] });
      const library = await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      await openLibrary(page);
      await expect(favoriteToggle(page, 'Cedar')).toHaveAttribute('aria-pressed', 'false');
      await expect(favoriteToggle(page, 'Lighthouse print')).toHaveAttribute(
        'aria-pressed',
        'false',
      );

      const trackSaved = saved(page, 'PATCH', ASSET_PATH);
      await favoriteToggle(page, 'Cedar').click();
      await trackSaved;
      const imageSaved = saved(page, 'PUT', /\/image\/favorite$/);
      await prints(page).hover();
      await favoriteToggle(page, 'Lighthouse print').click();
      await imageSaved;
      expect(library.assets().map((row) => row.favorite)).toEqual([true]);

      await reloadLibrary(page);
      await expect(favoriteToggle(page, 'Cedar')).toHaveAttribute('aria-pressed', 'true');
      await expect(favoriteToggle(page, 'Lighthouse print')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await prints(page).hover();
      await shoot(page, 'favorites-after-reload');
    },
  );

  test(
    'inline rename persists and rejects empty',
    { tag: ['@critical'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page);
      const library = await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      const patches: unknown[] = [];
      page.on('request', (request) => {
        if (request.method() === 'PATCH') patches.push(request.postDataJSON());
      });
      await openLibrary(page);

      await trackTitles(page).dblclick();
      await renameInput(page).fill('   ');
      await renameInput(page).press('Enter');
      await expect(emptyRenameError(page)).toHaveText(RENAME_EMPTY_MESSAGE);
      await expect(renameInput(page)).toHaveAttribute('aria-invalid', 'true');
      await shoot(page, 'rename-empty-rejected');
      expect(patches).toEqual([]);

      const renamed = saved(page, 'PATCH', ASSET_PATH);
      await renameInput(page).fill('  Maple at dawn  ');
      await renameInput(page).press('Enter');
      await renamed;
      expect(patches).toEqual([{ title: 'Maple at dawn' }]);
      expect(library.assets().map((row) => row.title)).toEqual(['Maple at dawn']);

      await reloadLibrary(page);
      await expect(trackTitles(page)).toHaveText(['Maple at dawn']);
    },
  );

  for (const { name, path } of [
    { name: 'All', path: '/library' },
    { name: 'Music', path: '/library?tab=music' },
  ]) {
    test(
      `double-click renames a track on a phone, ${name} tab`,
      { tag: ['@critical'] },
      async ({ page, mediaGenerationStub }) => {
        await page.setViewportSize(PHONE);
        await stubAccount(page);
        const library = await mediaGenerationStub.stubLibrary(
          PHONE_TITLES.map((title, index) => asset({ title, age: index + 1 })),
        );
        await openLibrary(page, { path });
        const title = trackRow(page, 'Cedar').getByTestId('track-row-title');

        await title.dblclick();
        await expect(renameInput(page)).toHaveValue('Cedar');
        await renameInput(page).press('Escape');
        await expect(renameInput(page)).toHaveCount(0);

        // The details the first gesture opened are still closing, which can move the row.
        await waitUntilStill(title);
        await doubleClickInPlace(page, title);
        await expect(renameInput(page)).toBeFocused();
        await expect(renameInput(page)).toHaveValue('Cedar');
        await expect(trackDetail(page)).toHaveCount(0);
        await shoot(page, `rename-phone-${name.toLowerCase()}`);

        const renamed = saved(page, 'PATCH', ASSET_PATH);
        await renameInput(page).fill('Maple at dawn');
        await renameInput(page).press('Enter');
        await renamed;
        expect(library.assets().map((row) => row.title)).toContain('Maple at dawn');
      },
    );
  }

  for (const viewport of [PHONE, { width: 1440, height: 900 }]) {
    test(
      `double-click renames a track below open details, ${viewport.width}px`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await page.setViewportSize(viewport);
        await stubAccount(page);
        await mediaGenerationStub.stubLibrary(
          PHONE_TITLES.map((title, index) => asset({ title, age: index + 1 })),
        );
        await openLibrary(page);
        await trackRow(page, 'Amber').getByTestId('track-row-title').click();
        await expect(trackDetail(page).getByRole('heading', { name: 'Amber' })).toBeFocused();
        const title = trackRow(page, 'Cedar').getByTestId('track-row-title');
        await waitUntilStill(title);

        await doubleClickInPlace(page, title);

        await expect(renameInput(page)).toHaveValue('Cedar');
      },
    );
  }

  test(
    'one click on a phone opens the details at once and brings them into view',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await page.setViewportSize(PHONE);
      await stubAccount(page);
      await mediaGenerationStub.stubLibrary(
        PHONE_TITLES.map((title, index) => asset({ title, age: index + 1 })),
      );
      await openLibrary(page);
      const title = trackRow(page, 'Cedar').getByTestId('track-row-title');
      await title.scrollIntoViewIfNeeded();

      // Read one frame after the click: opening must not wait to rule out a double-click.
      const isOpenAtOnce = await title.evaluate(async (element: HTMLElement) => {
        element.click();
        await new Promise(requestAnimationFrame);
        return element.getAttribute('aria-expanded');
      });
      expect(isOpenAtOnce).toBe('true');

      const heading = trackDetail(page).getByRole('heading', { name: 'Cedar' });
      await expect(heading).toBeFocused();
      await waitUntilStill(heading);
      await expect(heading).toBeInViewport({ ratio: 1 });
      await shoot(page, 'details-phone');
    },
  );

  test.describe('with a failing image delete', () => {
    test.use({
      expectedConsoleErrors: [/bulkDelete failed|status of 500|ERROR api .* 500/],
    });

    test(
      'select 3 mixed items and bulk delete with a partial-failure toast',
      { tag: ['@critical'] },
      async ({ page, mediaGenerationStub }) => {
        const account = await stubAccount(page, {
          imagePrompts: ['Lighthouse print'],
          failImageDelete: true,
        });
        const library = await mediaGenerationStub.stubLibrary([
          asset({ title: 'Cedar', age: 1 }),
          asset({ title: 'Kite Video', type: 'video', age: 2 }),
        ]);
        await openLibrary(page);
        await expect(prints(page)).toHaveCount(2);
        await expect(trackRows(page)).toHaveCount(1);

        await page.getByTestId('library-select-toggle').click();
        for (const title of ['Cedar', 'Kite Video', 'Lighthouse print']) {
          await selectBox(page, title).click();
          await expect(selectBox(page, title)).toHaveAttribute('aria-checked', 'true');
        }
        await expect(page.getByTestId('library-bulk-count')).toHaveText('3 selected');
        await page.getByTestId('library-bulk-delete').click();
        await expect(page.getByRole('alertdialog')).toContainText('Delete 3 items?');
        await shoot(page, 'bulk-delete-confirm');
        await page.getByTestId('library-bulk-delete-confirm').click();

        await expect(page.getByText('1 item could not be deleted.')).toBeVisible();
        await shoot(page, 'bulk-delete-partial-failure');
        await expect(trackRows(page)).toHaveCount(0);
        await expect(prints(page)).toHaveCount(1);
        expect(library.bulkDeleteRequests()).toHaveLength(1);
        expect([...library.bulkDeleteRequests()[0]!].sort()).toEqual([
          'manage-1-audio',
          'manage-2-video',
        ]);
        expect(account.imageBulkDeletes()).toEqual([['manage-generation-1']]);

        await reloadLibrary(page);
        await expect(prints(page)).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Open Lighthouse print' })).toBeVisible();
        await expect(trackRows(page)).toHaveCount(0);
      },
    );
  });

  test(
    'selecting and deleting items move at the speed and easing of the motion spec',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page);
      await mediaGenerationStub.stubLibrary([
        asset({ title: 'Cedar', age: 1 }),
        asset({ title: 'Kite Video', type: 'video', age: 2 }),
      ]);
      await openLibrary(page);
      const image = page.getByRole('button', { name: 'Open Kite Video' }).locator('> span');
      // M8: the hover zoom shares this element and stays slower than the select scale.
      expect(await transitionOf(image)).toEqual({ duration: '0.38s', easing: OUT_EXPO });

      await selectItems(page, ['Cedar', 'Kite Video']);
      expect(await transitionOf(image)).toEqual({ duration: '0.26s', easing: OUT_EXPO });

      await recordFades(page);
      await page.getByTestId('library-bulk-delete').click();
      await page.getByTestId('library-bulk-delete-confirm').click();
      await expect(trackRows(page)).toHaveCount(0);
      await expect(prints(page)).toHaveCount(0);
      const expected = { duration: '0.26s', easing: OUT_EXPO };
      expect(await recordedFades(page)).toEqual({
        'manage-1-audio': expected,
        'manage-2-video': expected,
      });
    },
  );

  for (const { level, count } of [
    { level: 'near', count: FREE_HISTORY_CAP - 1 },
    { level: 'full', count: FREE_HISTORY_CAP },
  ]) {
    test(
      `the ${level} history note on Create reads clearly and Upgrade shows focus and press`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page, {
          imagePrompts: Array.from({ length: count }, (_, index) => `Print ${index + 1}`),
        });
        await mediaGenerationStub.stubLibrary([]);
        await page.goto('/create');
        const note = page.getByTestId('history-full-note');
        await waitForFirstLoad(note);
        const upgrade = page.getByTestId('history-full-upgrade');
        await expect(note).toHaveAttribute('data-level', level);
        for (const theme of THEMES) {
          await setTheme(page, theme);
          await expectReadable(note.locator('span'), `${theme} warning`);
          await expectReadable(upgrade, `${theme} Upgrade`);
          await expectAccentRing(page, upgrade, `${theme} Upgrade`);
          await shoot(page, `history-${level}-${theme}`);
        }
        await expectShrinksOnPress(page, upgrade, 'Upgrade');
      },
    );
  }

  for (const { name, path } of IMAGE_TILE_PAGES) {
    test(
      `image tile buttons and their More menu look and move like the Library on ${name}`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page, { imagePrompts: ['Lighthouse print'], areImagesFavorite: true });
        await mediaGenerationStub.stubLibrary([]);
        await openImageTiles(page, path);
        const more = tileMore(page);
        const menu = page.getByRole('menu', { name: 'More image actions' });
        const remove = menu.getByRole('menuitem', { name: 'Delete' });
        await expect(more).toHaveCount(1);
        for (const label of [
          'Copy prompt',
          'Download image',
          'Remove from favorites',
          'More actions',
        ])
          await expectAccentRing(
            page,
            page.getByRole('button', { name: label, exact: true }),
            label,
          );

        await recordTransitions(page, '[role="menu"]');
        await more.click();
        await expect(menu).toBeVisible();
        await expect.soft
          .poll(() => recordedTransitions(page), 'M15')
          .toEqual([
            { property: 'opacity', duration: '260ms', easing: OUT_EXPO },
            { property: 'transform', duration: '260ms', easing: OUT_EXPO },
          ]);
        for (const theme of THEMES) {
          await setTheme(page, theme);
          await page.mouse.move(0, 0);
          await expectReadable(remove, `${theme} Delete`);
          await expectAccentRing(page, remove, `${theme} Delete`);
          await hoverUntilWashed(remove);
          await expectReadable(remove, `${theme} hovered Delete`);
          const share = menu.getByRole('menuitem', { name: 'Copy link' });
          await hoverUntilWashed(share);
          await expectReadable(share, `${theme} hovered Copy link`);
          await shoot(page, `tile-menu-${name.replace(' ', '-').toLowerCase()}-${theme}`);
        }
        await expectShrinksOnPress(page, remove, 'Delete');

        await more.click();
        await expect(menu).toHaveCount(0);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await recordTransitions(page, '[role="menu"]');
        await more.click();
        await expect(menu).toBeVisible();
        await expect.soft
          .poll(() => recordedTransitions(page), 'M15 reduced')
          .toEqual([{ property: 'opacity', duration: '150ms', easing: OUT_EXPO }]);
      },
    );
  }

  for (const { name, path } of IMAGE_TILE_PAGES) {
    test(
      `the image tile More menu works from the keyboard on ${name}`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page, { imagePrompts: ['Lighthouse print'], areImagesFavorite: true });
        // Without a share sheet, Copy link always goes to the clipboard.
        await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'share'));
        await mediaGenerationStub.stubLibrary([]);
        await openImageTiles(page, path);
        const more = tileMore(page);
        const menu = page.getByRole('menu', { name: 'More image actions' });
        const item = (label: string) => menu.getByRole('menuitem', { name: label });
        const dialog = page.getByRole('dialog');
        await expect(more).toHaveCount(1);

        for (const openKey of ['Enter', 'Space']) {
          await more.focus();
          await page.keyboard.press(openKey);
          await expect(item('Use as reference')).toBeFocused();
          await expect(dialog).toHaveCount(0);
          await expect(more).toBeVisible();
          await page.keyboard.press('ArrowDown');
          await expect(item('Upscale this')).toBeFocused();
          await page.keyboard.press('End');
          await expect(item('Delete')).toBeFocused();
          await page.keyboard.press('Home');
          await expect(item('Use as reference')).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(menu).toHaveCount(0);
          await expect(more).toBeFocused();
        }

        await page.keyboard.press('Enter');
        await expect(item('Use as reference')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(menu).toHaveCount(0);
        await expect(more).toBeFocused();

        await page.keyboard.press('Enter');
        await expect(item('Use as reference')).toBeFocused();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await expect(dialog).toContainText('Delete generation');
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(more).toBeFocused();

        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.keyboard.press('Enter');
        await expect(item('Use as reference')).toBeFocused();
        await page.keyboard.press('End');
        await page.keyboard.press('ArrowUp');
        await expect(item('Copy link')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByText('Link copied')).toBeVisible();
        await expect(more).toBeFocused();
      },
    );
  }

  /** Deletes the focused tile's image by keyboard; focus must start on its More button. */
  async function deleteFocusedTile(page: Page) {
    const menu = page.getByRole('menu', { name: 'More image actions' });
    // The previous tile's menu and dialog may still be fading out.
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(menu.getByRole('menuitem', { name: 'Use as reference' })).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true });
    await confirm.focus();
    await page.keyboard.press('Enter');
  }

  for (const { name, path } of IMAGE_TILE_PAGES) {
    test(
      `deleting image tiles by keyboard keeps focus among them on ${name}`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page, {
          imagePrompts: ['Lighthouse print', 'Harbour print', 'Cliff print'],
          areImagesFavorite: true,
        });
        await mediaGenerationStub.stubLibrary([]);
        await openImageTiles(page, path);
        const more = tileMore(page);
        const moreOf = (index: number) =>
          page.locator(`[data-generation-id="manage-generation-${index}"]`);
        await expect(more).toHaveCount(3);

        await moreOf(2).focus();
        await deleteFocusedTile(page);
        await expect(more).toHaveCount(2);
        await expect(moreOf(3)).toBeFocused();
        await expect(moreOf(3)).toHaveCSS('outline-style', 'solid');
        await shoot(page, `tile-delete-focus-${name.toLowerCase().replaceAll(' ', '-')}`);

        await deleteFocusedTile(page);
        await expect(more).toHaveCount(1);
        await expect(moreOf(1)).toBeFocused();

        await deleteFocusedTile(page);
        await expect(more).toHaveCount(0);
        await expect(page.locator('[data-focus-home]')).toBeFocused();
      },
    );
  }

  test.describe('with a failing single image delete', () => {
    test.use({ expectedConsoleErrors: [/deleteImage failed|status of 500|ERROR api .* 500/] });

    for (const { name, path } of IMAGE_TILE_PAGES) {
      test(
        `a failed tile delete says so and keeps the tile on ${name}`,
        { tag: ['@high'] },
        async ({ page, mediaGenerationStub }) => {
          await stubAccount(page, {
            imagePrompts: ['Lighthouse print'],
            areImagesFavorite: true,
            failImageDelete: true,
          });
          await mediaGenerationStub.stubLibrary([]);
          await openImageTiles(page, path);
          const more = tileMore(page);
          await more.focus();
          await deleteFocusedTile(page);
          await expect(page.getByText('Could not delete. Please try again.')).toBeVisible();
          await expect(page.getByRole('dialog')).toHaveCount(0);
          await expect(more).toBeFocused();
          await shoot(page, `tile-delete-failed-${name.toLowerCase().replaceAll(' ', '-')}`);
        },
      );
    }
  });

  test(
    'keyboard steps scroll a short row menu so no focused item is hidden',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await page.setViewportSize({ width: 1280, height: 420 });
      await stubAccount(page);
      await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      await openLibrary(page);
      await openRowMenu(page, 'Cedar');
      const panel = page.getByTestId('row-menu');
      const items = panel.getByRole('menuitem');
      await expect(items.first()).toBeFocused();
      expect(await panel.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

      // Hit-testing the middle catches both a clipped item and one behind the pinned Delete.
      const focusedIsOnTop = () =>
        page.evaluate(() => {
          const focused = document.activeElement!;
          const { left, top, width, height } = focused.getBoundingClientRect();
          return focused.contains(document.elementFromPoint(left + width / 2, top + height / 2));
        });
      const count = await items.count();
      for (let index = 1; index < count; index += 1) {
        await page.keyboard.press('ArrowDown');
        await expect(items.nth(index)).toBeFocused();
        expect(await focusedIsOnTop(), `item ${index}`).toBe(true);
      }
      await page.keyboard.press('Home');
      await expect(items.first()).toBeFocused();
      expect(await focusedIsOnTop(), 'first item').toBe(true);
    },
  );

  test(
    'the album button fades its hover like Download, and reduced motion keeps the shared easing',
    { tag: ['@medium'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page, { imagePrompts: ['Lighthouse print'], albumNames: ['Landscapes'] });
      await mediaGenerationStub.stubLibrary([]);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openLibrary(page);
      await page.getByTestId('library-select-toggle').click();

      const fade = [{ property: 'opacity', duration: '150ms', easing: OUT_EXPO }];
      await recordTransitions(page, '[role="checkbox"] svg');
      await selectBox(page, 'Lighthouse print').click();
      await expect.soft.poll(() => recordedTransitions(page), 'M12').toEqual(fade);

      await page.getByTestId('library-bulk-exit').click();
      await expect(page.getByTestId('library-bulk-bar')).toHaveCount(0);
      await recordTransitions(page, ':has(> [data-testid="library-bulk-bar"])');
      await selectItems(page, ['Lighthouse print']);
      await expect.soft.poll(() => recordedTransitions(page), 'M14').toEqual(fade);

      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const washOf = (id: string) =>
        page.getByTestId(id).evaluate((element) => {
          const button = getComputedStyle(element).backgroundColor;
          const wash = getComputedStyle(element, '::before');
          return {
            button,
            wash: wash.backgroundColor,
            opacity: wash.opacity,
            property: wash.transitionProperty,
            duration: wash.transitionDuration,
          };
        });
      for (const id of ['library-bulk-download', 'library-bulk-collections']) {
        await page.getByTestId(id).hover();
        await expect.soft
          .poll(() => washOf(id), id)
          .toMatchObject({
            button: 'rgba(0, 0, 0, 0)',
            opacity: '1',
            property: 'opacity',
            duration: '0.16s',
          });
        await expectAccentRing(page, page.getByTestId(id), id);
      }
      expect(await washOf('library-bulk-collections')).toMatchObject({
        wash: (await washOf('library-bulk-download')).wash,
      });
    },
  );

  test(
    'bulk favorite on a mixed selection saves every image and survives a reload',
    { tag: ['@critical'] },
    async ({ page, mediaGenerationStub }) => {
      const account = await stubAccount(page, {
        imagePrompts: ['Lighthouse print', 'Harbour print'],
      });
      const library = await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      await openLibrary(page);
      await prints(page).filter({ hasText: 'Harbour print' }).hover();
      await favoriteToggle(page, 'Harbour print').click();
      await expect.poll(account.imageFavorites).toEqual(['manage-generation-2']);

      await selectItems(page, ['Cedar', 'Lighthouse print', 'Harbour print']);
      await page.getByTestId('library-bulk-favorite').click();

      await expect(page.getByText('Favorited 3 items')).toBeVisible();
      // The endpoint toggles, so the image that already was a favorite must be left alone.
      expect(account.imageFavorites()).toEqual(['manage-generation-2', 'manage-generation-1']);
      expect(library.assets().map((row) => row.favorite)).toEqual([true]);
      await reloadLibrary(page);
      for (const title of ['Cedar', 'Lighthouse print', 'Harbour print']) {
        await expect(favoriteToggle(page, title)).toHaveAttribute('aria-pressed', 'true');
      }
    },
  );

  for (const width of [320, 375]) {
    test(
      `the image-only bar and its album menu fit a ${width}px screen`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await page.setViewportSize({ width, height: 700 });
        await stubAccount(page, {
          imagePrompts: Array.from({ length: MANY_IMAGES }, (_, index) => `Print ${index + 1}`),
          albumNames: ['Landscapes', 'Moodboard for the autumn poster series'],
        });
        await mediaGenerationStub.stubLibrary([]);
        await openLibrary(page);
        const bar = page.getByTestId('library-bulk-bar');

        await selectItems(page, ['Print 1']);
        await expect(page.getByTestId('library-bulk-count')).toHaveText('1 selected');
        await expectInsideScreen(page, bar);
        await page.getByTestId('library-bulk-collections').click();
        await expectInsideScreen(page, page.getByRole('menu', { name: 'Add to album' }));
        await shoot(page, `album-menu-${width}`);
        await page.keyboard.press('Escape');

        await selectBox(page, `Print ${MANY_IMAGES}`).click({ modifiers: ['Shift'] });
        await expect(page.getByTestId('library-bulk-count')).toHaveText(`${MANY_IMAGES} selected`);
        await expectInsideScreen(page, bar);
        await expectInsideScreen(page, page.getByTestId('library-bulk-exit'));
        await shoot(page, `bulk-bar-images-${width}`);
      },
    );
  }

  for (const width of [1440, 375]) {
    test(
      `Esc leaves select mode with nothing selected, ${width}`,
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await page.setViewportSize({ width, height: 800 });
        await stubAccount(page, { imagePrompts: ['Lighthouse print'] });
        await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
        await openLibrary(page);
        const toggle = page.getByTestId('library-select-toggle');

        await toggle.click();
        await expect(selectBox(page, 'Cedar')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(selectBox(page, 'Cedar')).toHaveCount(0);
        await expect(toggle).toHaveText('Select');
        await expect(toggle).toBeFocused();

        await selectItems(page, ['Cedar']);
        await selectBox(page, 'Cedar').click();
        await expect(selectBox(page, 'Cedar')).toHaveAttribute('aria-checked', 'false');
        await page.keyboard.press('Escape');
        await expect(selectBox(page, 'Cedar')).toHaveCount(0);
        await expect(toggle).toHaveText('Select');
        // Focus was on the checkbox that left, so it needs a new home.
        await expect(page.locator('body')).not.toBeFocused();
      },
    );
  }

  test(
    'leaving select mode by keyboard keeps focus in the library',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page, { imagePrompts: ['Lighthouse print'], albumNames: ['Landscapes'] });
      await mediaGenerationStub.stubLibrary([
        asset({ title: 'Cedar', age: 1 }),
        asset({ title: 'Amber', age: 2 }),
      ]);
      await openLibrary(page);
      const moreFor = (title: string) =>
        page.getByRole('button', { name: `More actions for ${title}`, exact: true });

      await selectItems(page, ['Amber']);
      await page.getByTestId('library-bulk-exit').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('library-bulk-bar')).toHaveCount(0);
      await expect(moreFor('Amber')).toBeFocused();

      await selectItems(page, ['Cedar']);
      await page.getByTestId('library-bulk-delete').focus();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('library-bulk-bar')).toHaveCount(0);
      await expect(moreFor('Cedar')).toBeFocused();

      await selectItems(page, ['Lighthouse print']);
      await page.getByTestId('library-bulk-collections').focus();
      await page.keyboard.press('Enter');
      await page.getByRole('menuitem', { name: 'Landscapes' }).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByText('Added 1 image to “Landscapes”')).toBeVisible();
      await expect(page.getByTestId('library-bulk-bar')).toHaveCount(0);
      await expect(moreFor('Lighthouse print')).toBeFocused();
      await shoot(page, 'album-added');
    },
  );

  test.describe('with failing requests', () => {
    test.use({
      expectedConsoleErrors: [/(addImages|loadMedia) failed|status of 500|ERROR api .* 500/],
    });

    test(
      'a failed album add says so and keeps the menu usable',
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        const account = await stubAccount(page, {
          imagePrompts: ['Lighthouse print'],
          albumNames: ['Landscapes'],
          failAlbumAdd: true,
        });
        await mediaGenerationStub.stubLibrary([]);
        await openLibrary(page);
        await selectItems(page, ['Lighthouse print']);
        await page.getByTestId('library-bulk-collections').click();
        await page.getByRole('menuitem', { name: 'Landscapes' }).click();

        await expect(
          page.getByText('Could not add to “Landscapes”. Please try again.'),
        ).toBeVisible();
        const toastBox = (await page
          .getByRole('status')
          .filter({ hasText: 'Could not add' })
          .boundingBox())!;
        const barBox = (await page.getByTestId('library-bulk-bar').boundingBox())!;
        expect(toastBox.y + toastBox.height, 'toast sits above the bar').toBeLessThanOrEqual(
          barBox.y,
        );
        expect(account.albumAdds()).toEqual([
          { albumId: 'manage-album-1', imageIds: ['manage-generation-1'] },
        ]);
        await expect(page.getByRole('menuitem', { name: 'Landscapes' })).toBeFocused();
        await shoot(page, 'album-add-failed');
        // Esc belongs to the menu first; the selection stays.
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu', { name: 'Add to album' })).toHaveCount(0);
        await expect(page.getByTestId('library-bulk-count')).toHaveText('1 selected');
      },
    );

    test(
      'a failed next page offers a retry in the list and on an empty tab',
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page);
        await mediaGenerationStub.stubLibrary([
          ...Array.from({ length: MEDIA_PAGE_SIZE }, (_, index) =>
            asset({ title: `Take ${index + 1}`, age: index + 1 }),
          ),
          asset({ title: 'Kite Video', type: 'video', age: MEDIA_PAGE_SIZE + 1 }),
        ]);
        let isFailing = true;
        await page.route(/\/media\/assets\?.*cursor=/, (route) =>
          isFailing ? fulfillJson(route, { message: 'Down' }, 500) : route.fallback(),
        );
        await openLibrary(page, { ready: trackRows(page).first() });
        const retry = page.getByTestId('library-load-more');

        // Coming into view loads the next page by itself, which fails here.
        await retry.scrollIntoViewIfNeeded();
        await expect(retry).toHaveText('Try again');
        await expect(page.getByTestId('library-load-more-error')).toHaveText(
          'Couldn’t load more of your library.',
        );
        await shoot(page, 'load-more-failed-list');
        await retry.focus();
        await page.keyboard.press('Enter');
        await expect(retry).toHaveText('Try again');
        await expect(retry).toBeFocused();

        await page.getByRole('tab', { name: /^Videos/ }).click();
        await expect(view(page)).toHaveAttribute('data-state', 'more-failed');
        await shoot(page, 'load-more-failed-tab');
        isFailing = false;
        await page.getByTestId('studio-error-action').click();
        await expect(page.getByRole('button', { name: 'Open Kite Video' })).toBeVisible();
      },
    );
  });

  async function openPlayingCedar(page: Page, stub: MediaGenerationStub) {
    await stubAccount(page);
    await page.route(LONG_TONE_URL, fulfillTone);
    await installAudioProbe(page);
    await stub.stubLibrary([
      asset({ title: 'Cedar', age: 1, url: LONG_TONE_URL }),
      asset({ title: 'Amber', age: 2, url: LONG_TONE_URL }),
    ]);
    await openLibrary(page);
    await playTrack(page, 'Cedar');
  }

  test(
    'deleting the playing track closes the player',
    { tag: ['@critical'] },
    async ({ page, mediaGenerationStub }) => {
      await openPlayingCedar(page, mediaGenerationStub);

      await deleteTrack(page, 'Cedar');
      await expect(trackTitles(page)).toHaveText(['Amber']);

      await expect.poll(() => playingCount(page)).toBe(0);
      await expect(player(page)).toHaveCount(0);
      await shoot(page, 'deleted-playing-track');
    },
  );

  test(
    'bulk deleting the playing track closes the player',
    { tag: ['@critical'] },
    async ({ page, mediaGenerationStub }) => {
      await openPlayingCedar(page, mediaGenerationStub);

      await page.getByTestId('library-select-toggle').click();
      await selectBox(page, 'Cedar').click();
      await page.getByTestId('library-bulk-delete').click();
      await page.getByTestId('library-bulk-delete-confirm').click();

      await expect(trackTitles(page)).toHaveText(['Amber']);
      await expect.poll(() => playingCount(page)).toBe(0);
      await expect(player(page)).toHaveCount(0);
    },
  );

  test(
    'renaming the playing track updates the player title',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page);
      await page.route(LONG_TONE_URL, fulfillTone);
      await installAudioProbe(page);
      await mediaGenerationStub.stubLibrary([
        asset({ title: 'Cedar', age: 1, url: LONG_TONE_URL }),
      ]);
      await openLibrary(page);
      await playTrack(page, 'Cedar');
      await expect.poll(() => mediaSessionTitle(page)).toBe('Cedar');
      const timeBeforeRename = await audioTime(page);

      await openRowMenu(page, 'Cedar');
      await page.getByTestId('row-menu-rename').click();
      await renameInput(page).fill('Maple at dawn');
      await renameInput(page).press('Enter');

      await expect(playerTitle(page)).toHaveText('Maple at dawn');
      await expect.poll(() => mediaSessionTitle(page)).toBe('Maple at dawn');
      await expect.poll(() => audioTime(page)).toBeGreaterThan(timeBeforeRename);
      expect(await playingCount(page)).toBe(1);
      await shoot(page, 'renamed-while-playing');
    },
  );

  test(
    'image has no rename action or double-click edit',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page, { imagePrompts: ['Lighthouse print'] });
      await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      await openLibrary(page);

      await prints(page).hover();
      await prints(page).getByTestId('visual-grid-more').click();
      const menu = page.getByRole('menu', {
        name: 'Actions for Lighthouse print',
      });
      await expect(menu.getByRole('menuitem', { name: 'Favorite' })).toBeVisible();
      await expect(menu.getByRole('menuitem', { name: 'Rename' })).toHaveCount(0);
      await shoot(page, 'image-menu-without-rename');
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);

      await page.getByRole('button', { name: 'Open Lighthouse print' }).dblclick();
      await expect(renameInput(page)).toHaveCount(0);

      // Positive control: on a fresh list the same gesture does edit a track.
      await reloadLibrary(page);
      await trackTitles(page).dblclick();
      await expect(renameInput(page)).toHaveValue('Cedar');
    },
  );

  test.describe('with an unreachable audio file', () => {
    test.use({
      expectedConsoleErrors: [/status of 404|Audio playback failed/],
    });

    test(
      'failing audio URL shows "Couldn\'t load audio" and Retry',
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        let isAvailable = false;
        await stubAccount(page);
        await page.route(FLAKY_AUDIO_URL, (route) =>
          isAvailable
            ? fulfillTone(route)
            : route.fulfill({
                status: 404,
                headers: { 'Access-Control-Allow-Origin': E2E_WEB_ORIGIN },
              }),
        );
        await page.route(LONG_TONE_URL, fulfillTone);
        await installAudioProbe(page);
        await mediaGenerationStub.stubLibrary([
          asset({ title: 'Broken', age: 1, url: FLAKY_AUDIO_URL }),
          asset({ title: 'Cedar', age: 2, url: LONG_TONE_URL }),
        ]);
        await openLibrary(page);
        const broken = trackRow(page, 'Broken');

        await broken.getByTestId('track-row-play').click();
        await expect(broken.getByTestId('track-row-error')).toContainText(AUDIO_ERROR_MESSAGE);
        await expect(broken.getByTestId('track-row-retry')).toBeVisible();
        await shoot(page, 'audio-load-error');
        await playTrack(page, 'Cedar');
        await expect(page.getByTestId('track-row-error')).toHaveCount(1);

        isAvailable = true;
        await broken.getByTestId('track-row-retry').click();
        await expect.poll(() => isAudible(page, FLAKY_AUDIO_URL)).toBe(true);
        await expect(page.getByTestId('track-row-error')).toHaveCount(0);
        await expect(playerTitle(page)).toHaveText('Broken');
      },
    );
  });

  test(
    'a very long title is truncated with the full text in title',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      expect(LONG_TITLE).toHaveLength(120);
      await stubAccount(page);
      await mediaGenerationStub.stubLibrary([
        asset({ title: LONG_TITLE.trim(), age: 1 }),
        asset({ title: 'Cedar', age: 2 }),
      ]);
      await openLibrary(page);
      await expect(trackRows(page)).toHaveCount(2);

      const longTitle = trackTitles(page).first();
      await expect(longTitle).toHaveAttribute('title', LONG_TITLE.trim());
      const overflow = await longTitle.evaluate((element) => ({
        isClipped: element.scrollWidth > element.clientWidth,
        textOverflow: getComputedStyle(element).textOverflow,
      }));
      expect(overflow).toEqual({ isClipped: true, textOverflow: 'ellipsis' });
      const longRow = await trackRows(page).first().boundingBox();
      const shortRow = await trackRows(page).nth(1).boundingBox();
      expect(longRow!.height).toBe(shortRow!.height);
      await shoot(page, 'long-title');
    },
  );

  test(
    'keyboard-only select and delete',
    { tag: ['@high'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page);
      const library = await mediaGenerationStub.stubLibrary([
        asset({ title: 'Cedar', age: 1 }),
        asset({ title: 'Amber', age: 2 }),
      ]);
      await openLibrary(page);
      await expect(trackRows(page)).toHaveCount(2);

      await page.getByTestId('library-select-toggle').focus();
      await page.keyboard.press('Enter');
      await tabTo(page, selectBox(page, 'Cedar'));
      await page.keyboard.press('Space');
      await expect(selectBox(page, 'Cedar')).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('library-bulk-count')).toHaveText('1 selected');

      await tabTo(page, page.getByTestId('library-bulk-delete'));
      await page.keyboard.press('Enter');
      await expect(page.getByRole('alertdialog')).toContainText('Delete 1 item?');
      await tabTo(page, page.getByTestId('library-bulk-delete-confirm'));
      await page.keyboard.press('Enter');

      await expect(trackTitles(page)).toHaveText(['Amber']);
      expect(library.bulkDeleteRequests()).toEqual([['manage-1-audio']]);
      await expect(page.getByRole('button', { name: 'More actions for Amber' })).toBeFocused();
    },
  );

  test.describe('with a failing save', () => {
    test.use({
      expectedConsoleErrors: [/patchMedia failed|status of 500|ERROR api .* 500/],
    });

    test(
      'a failed rename restores the old title with a message',
      { tag: ['@high'] },
      async ({ page, mediaGenerationStub }) => {
        await stubAccount(page);
        const library = await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
        await openLibrary(page);
        library.failNextPatch();

        await trackTitles(page).dblclick();
        await renameInput(page).fill('Maple at dawn');
        await renameInput(page).press('Enter');

        await expect(page.getByText(RENAME_FAILED_MESSAGE)).toBeVisible();
        await expect(trackTitles(page)).toHaveText(['Cedar']);
        expect(library.assets().map((row) => row.title)).toEqual(['Cedar']);
      },
    );
  });

  test(
    'deleting the last item shows the empty library',
    { tag: ['@medium'] },
    async ({ page, mediaGenerationStub }) => {
      await stubAccount(page);
      const library = await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
      await openLibrary(page);

      await deleteTrack(page, 'Cedar');

      await expect(view(page)).toHaveAttribute('data-state', 'empty');
      expect(library.assets()).toEqual([]);
      // A signed-out library also reads "empty", so wait for the signed-in list of media first.
      const refetched = page.waitForResponse(/\/media\/assets\?/);
      await page.reload();
      await waitForFirstLoad(libraryCount(page));
      await refetched;
      await expect(view(page)).toHaveAttribute('data-state', 'empty');
      await expect(trackRows(page)).toHaveCount(0);
    },
  );
});

test(
  'returning to a studio with a running mocked job shows its pending row',
  { tag: ['@high'] },
  async ({ page, mediaGenerationStub }) => {
    await stubAccount(page);
    await mediaGenerationStub.stubLibrary([asset({ title: 'Cedar', age: 1 })]);
    const release = mediaGenerationStub.holdProgress();
    try {
      // A studio opened by URL is judged on whatever flags it has after a few seconds, and a slow
      // sign-in leaves them all off. Sign in on an ungated page, then go to the studio in the app.
      await openLibrary(page);
      // The Video tab renders only once the flags are in and on.
      await waitForFirstLoad(page.getByTestId('nav-tab-video'));
      await page.getByTestId('nav-menu-audio').click();
      await page.getByTestId('nav-menu-item-audio-music').click();
      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');
      await page.getByLabel('Describe the music', { exact: true }).fill('e2e calm piano');
      await page.getByTestId('studio-generate').filter({ visible: true }).click();
      await expect(page.getByTestId('pending-row')).toBeVisible();

      await page.getByTestId('nav-tab-assets').click();
      // The studio also renders a library-view, so only the URL proves the studio was left.
      await expect(page).toHaveURL(/\/library$/);
      await expect(page.getByTestId('studio-frame')).toHaveCount(0);
      await page.getByTestId('nav-menu-audio').click();
      await page.getByTestId('nav-menu-item-audio-music').click();
      await expect(page).toHaveURL(/\/audio\/music$/);
      await expect(page.getByTestId('studio-frame')).toHaveAttribute('data-state', 'split');

      expect(mediaGenerationStub.interceptedPosts()).toHaveLength(1);

      await expect(page.getByTestId('pending-row')).toBeVisible();
      await shoot(page, 'pending-row-after-return');
    } finally {
      release();
    }
  },
);
