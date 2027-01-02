/**
 * The nine redesigned screens (eight studios and Library) as one table, with what each needs to be
 * opened, filled and generated on. Shared by the cross-screen sweep.
 */
import fs from 'node:fs';
import path from 'node:path';

import { clerk } from '@clerk/testing/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import type { LibraryStub, MediaGenerationStub } from '../fixtures/media';
import { E2E_WEB_ORIGIN } from './env';
import { allFlags, stubFlags } from './flagsMock';
import { fillSong } from './songStudio';
import { CLIP, serveClip, stubVideoUploads } from './toolClip';

const PROFILE_URL = /\/users\/user_[^/?]+(\?.*)?$/;
const PICTURE = path.join(__dirname, '..', 'fixtures', 'assets', 'placeholder.webp');
const SEEDED_CREDITS = 1000;
const LONG_TONE_SEC = 120;
const LONG_TONE_RATE_HZ = 8000;
const WAV_HEADER_BYTES = 44;
const PCM_8BIT_SILENCE = 128;
const UPLOAD_ID = 'e2e-sweep-upload';
export const STUB_ASSET_TITLE = 'E2E stub asset';
export const REFERENCE_URL = 'https://cdn.invalid/sweep-sketch.png';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};

export type ScreenId =
  | 'song'
  | 'music'
  | 'speech'
  | 'video'
  | 'image-watermark'
  | 'video-watermark'
  | 'autocaption'
  | 'sketch'
  | 'library';

export interface Screen {
  id: ScreenId;
  name: string;
  path: string;
  heading: RegExp;
  asset?: { type: MediaAssetDto['type']; feature: FeatureType; file: string };
}

const audio = (feature: FeatureType) => ({ type: 'audio' as const, feature, file: 'sample.mp3' });
const video = (feature: FeatureType) => ({
  type: 'video' as const,
  feature,
  file: 'placeholder.mp4',
});

export const SCREENS: Screen[] = [
  {
    id: 'song',
    name: 'Song',
    path: '/audio/song',
    heading: /song/i,
    asset: audio(FeatureType.SONG),
  },
  {
    id: 'music',
    name: 'Music',
    path: '/audio/music',
    heading: /music/i,
    asset: audio(FeatureType.MUSIC),
  },
  {
    id: 'speech',
    name: 'Speech',
    path: '/audio/speech',
    heading: /speech/i,
    asset: audio(FeatureType.SPEECH),
  },
  {
    id: 'video',
    name: 'Video',
    path: '/video',
    heading: /video/i,
    asset: video(FeatureType.VIDEO),
  },
  {
    id: 'image-watermark',
    name: 'Image watermark',
    path: '/tools/image-watermark',
    heading: /image watermark/i,
    asset: { type: 'image', feature: FeatureType.WATERMARK_IMAGE, file: 'placeholder.webp' },
  },
  {
    id: 'video-watermark',
    name: 'Video watermark',
    path: '/tools/video-watermark',
    heading: /video watermark/i,
    asset: video(FeatureType.WATERMARK_VIDEO),
  },
  {
    id: 'autocaption',
    name: 'Autocaption',
    path: '/tools/autocaption',
    heading: /autocaption/i,
    asset: video(FeatureType.AUTOCAPTION),
  },
  { id: 'sketch', name: 'Sketch', path: '/tools/sketch', heading: /sketch/i },
  { id: 'library', name: 'Library', path: '/library', heading: /library/i },
];

export const STUDIOS = SCREENS.filter((screen) => screen.id !== 'library');

export function screenOf(id: ScreenId): Screen {
  return SCREENS.find((screen) => screen.id === id)!;
}

function savedAsset(screen: Screen, index: number): MediaAssetDto {
  const { type, feature, file } = screen.asset!;
  return {
    id: `e2e-sweep-${screen.id}-${index}`,
    type,
    feature,
    modelKey: 'E2E_STUB',
    title: `Saved ${screen.name} ${index}`,
    url: `${E2E_WEB_ORIGIN}/e2e-media/${file}`,
    durationSec: 4,
    prompt: `saved ${screen.id}`,
    creditsCharged: 1,
    saved: true,
    createdAt: `2026-01-0${index}T09:00:00.000Z`,
  };
}

/** Two music tracks, one song and one take, newest first in the list. */
export const LIBRARY_ASSETS: MediaAssetDto[] = [
  savedAsset(screenOf('music'), 4),
  savedAsset(screenOf('music'), 3),
  savedAsset(screenOf('song'), 2),
  savedAsset(screenOf('speech'), 1),
];

export function libraryOf(screen: Screen): MediaAssetDto[] {
  if (screen.id === 'library') return LIBRARY_ASSETS;
  return screen.asset ? [savedAsset(screen, 1)] : [];
}

function sketchHistory() {
  return [
    {
      _id: 'e2e-sweep-earlier',
      userId: process.env.E2E_CLERK_USER_ID ?? '',
      prompt: 'earlier sweep picture',
      featureType: 'image',
      createdAt: '2026-01-01T09:00:00.000Z',
      modelName: 'E2E Stub',
      imageType: 'square',
      images: [
        {
          name: 'earlier',
          aiImageUrl: `${E2E_WEB_ORIGIN}/e2e-media/placeholder.webp`,
          resolution: '1x1',
          aspectRatio: '1:1',
          width: 1,
          height: 1,
          format: 'webp',
          bytes: 70,
        },
      ],
    },
  ];
}

/** A silent mono 8-bit PCM WAV, long enough to seek inside. */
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

/** Seeking needs byte ranges; without them the browser pins the position at zero. */
async function serveSeekableTone(page: Page, tone: Buffer) {
  await page.route('**/e2e-media/sample.mp3', (route) => {
    const headers = { ...CORS_HEADERS, 'Accept-Ranges': 'bytes', 'Content-Type': 'audio/wav' };
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '');
    if (!range) return route.fulfill({ status: 200, headers, body: tone });
    const start = Number(range[1]);
    const end = range[2] ? Number(range[2]) : tone.length - 1;
    return route.fulfill({
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${tone.length}` },
      body: tone.subarray(start, end + 1),
    });
  });
}

/** The profile is the real one with its history and balance replaced in this browser only. */
async function stubProfile(page: Page, hasHistory: boolean) {
  await page.route(PROFILE_URL, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    const json = {
      ...(await response.json()),
      history: hasHistory ? sketchHistory() : [],
      favorites: [],
      credits: SEEDED_CREDITS,
    };
    return route.fulfill({ response, json });
  });
}

/** Unpaid, but each would store a real file or use a real rate limit; answered here. */
async function stubSideCalls(page: Page) {
  await page.route('**/generate/reference-images**', (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }
    return route.fulfill({ headers: CORS_HEADERS, json: { urls: [REFERENCE_URL] } });
  });
  await page.route('**/feedback/**', (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }
    return route.fulfill({ headers: CORS_HEADERS, json: { eligible: false } });
  });
  await page.route(/\/explore\/feed/, (route) =>
    route.fulfill({ headers: CORS_HEADERS, json: { items: [], nextCursor: null } }),
  );
  await stubVideoUploads(page, UPLOAD_ID);
}

export interface OpenOptions {
  stub: MediaGenerationStub;
  /** False opens the first-run hero: no saved work at all. */
  seeded?: boolean;
  /** Replaces the screen's own saved work. */
  assets?: MediaAssetDto[];
}

/** Registers every stub the screen needs, then loads it. */
export async function openScreen(
  page: Page,
  screen: Screen,
  { stub, seeded = true, assets }: OpenOptions,
): Promise<LibraryStub> {
  await stubFlags(page, allFlags(true));
  await stubProfile(page, seeded && screen.id === 'sketch');
  await stubSideCalls(page);
  // Registered after the stub's asset route, so a saved tone and a finished clip can be decoded.
  await serveSeekableTone(page, silentWav(LONG_TONE_SEC));
  await page.route('**/e2e-media/placeholder.mp4', serveClip);
  const library = await stub.stubLibrary(assets ?? (seeded ? libraryOf(screen) : []));
  await Promise.all([
    page.waitForResponse((res) => PROFILE_URL.test(res.url()) && res.ok(), { timeout: 30_000 }),
    page.goto(screen.path),
  ]);
  await clerk.loaded({ page });
  await expectScreenReady(page, screen, seeded);
  return library;
}

export async function expectScreenReady(page: Page, screen: Screen, seeded: boolean) {
  if (screen.id === 'library') {
    await expect(page.getByTestId('library-view')).toBeVisible();
    if (seeded) await expect(page.getByTestId('track-row')).not.toHaveCount(0);
    return;
  }
  const frame = page.getByTestId('studio-frame');
  await expect(frame).toHaveAttribute('data-state', seeded ? 'split' : 'hero');
  await expect(generateButton(page)).toBeVisible();
}

export const generateButton = (page: Page) =>
  page.getByTestId('studio-generate').filter({ visible: true });

export async function drawStroke(page: Page) {
  const canvas = page.getByTestId('sketch-canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box!;
  await page.mouse.move(x + width * 0.35, y + height * 0.3);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.65, y + height * 0.55, { steps: 8 });
  await page.mouse.up();
}

export interface ComposeText {
  prompt: string;
  lyrics: string;
}

async function attachSource(page: Page, testId: string, file: 'picture' | 'clip') {
  const isPicture = file === 'picture';
  await page.getByTestId(testId).setInputFiles({
    name: isPicture ? 'sweep.webp' : 'sweep.webm',
    mimeType: isPicture ? 'image/webp' : 'video/webm',
    buffer: fs.readFileSync(isPicture ? PICTURE : CLIP),
  });
  await expect(page.getByTestId('tool-uploading')).toHaveCount(0);
}

/** Fills only what the screen needs for Generate to be allowed. */
const COMPOSE: Record<Exclude<ScreenId, 'library'>, (p: Page, t: ComposeText) => Promise<void>> = {
  song: (page, { prompt, lyrics }) => fillSong(page, { style: prompt, lyrics }),
  music: (page, { prompt }) => page.getByLabel('Describe the music', { exact: true }).fill(prompt),
  speech: async (page, { prompt }) => {
    await page.getByRole('textbox', { name: 'Speech text' }).click();
    await page.keyboard.insertText(prompt);
  },
  video: (page, { prompt }) => page.getByLabel('Describe the scene', { exact: true }).fill(prompt),
  'image-watermark': async (page, { prompt }) => {
    await attachSource(page, 'watermark-image-input', 'picture');
    await page.getByTestId('watermark-text').fill(prompt);
  },
  'video-watermark': async (page, { prompt }) => {
    await attachSource(page, 'video-watermark-file-input', 'clip');
    await page.getByTestId('video-watermark-text').fill(prompt);
  },
  autocaption: (page) => attachSource(page, 'autocaption-file-input', 'clip'),
  sketch: async (page, { prompt }) => {
    await drawStroke(page);
    await page.getByTestId('sketch-prompt').fill(prompt);
  },
};

export async function compose(page: Page, screen: Screen, text: ComposeText) {
  if (screen.id === 'library') throw new Error('Library has no composer');
  await COMPOSE[screen.id](page, text);
  await expect(generateButton(page)).toBeEnabled();
}

/** What shows that a run finished on this screen. */
export function resultOf(page: Page, screen: Screen): Locator {
  if (screen.id === 'sketch') return page.getByTestId('sketch-result');
  if (screen.id === 'video') {
    return page.getByTestId('video-stage-box').getByLabel(STUB_ASSET_TITLE, { exact: true });
  }
  if (screen.asset?.type === 'audio') {
    return page.getByTestId('track-row').filter({ hasText: STUB_ASSET_TITLE });
  }
  return page.getByTestId('tool-output').first();
}
