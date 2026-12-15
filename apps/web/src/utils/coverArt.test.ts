import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  artworkDataUrl,
  coverArtFor,
  coverArtSvg,
  coverSeedOf,
  createRandom,
  hashSeed,
  rgbToHsl,
  type CoverKind,
} from '@/utils/coverArt';
import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';

const KINDS: CoverKind[] = ['music', 'song', 'speech'];

function decodeSvg(url: string): string {
  return decodeURIComponent(url.slice(url.indexOf(',') + 1));
}

describe('hashSeed', () => {
  it('is stable for the same input and differs across inputs', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
  });

  it('returns the FNV offset basis for the empty string', () => {
    expect(hashSeed('')).toBe(2166136261);
  });

  it('matches the known FNV-1a value for "a"', () => {
    expect(hashSeed('a')).toBe(0xe40c292c);
  });
});

describe('createRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('produces different sequences for different seeds', () => {
    expect(createRandom(1)()).not.toBe(createRandom(2)());
  });

  it('stays within [0, 1)', () => {
    const next = createRandom(7);
    const values = Array.from({ length: 200 }, () => next());
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(190);
  });
});

describe('rgbToHsl', () => {
  it.each([
    ['gray (no hue or saturation)', [128, 128, 128], [0, 0, 128 / 255]],
    ['red-dominant', [255, 0, 0], [0, 1, 0.5]],
    ['red-dominant with g < b wraps the hue', [255, 0, 128], [329.88, 1, 0.5]],
    ['green-dominant', [0, 255, 0], [120, 1, 0.5]],
    ['green-dominant with a blue component', [0, 255, 128], [150.12, 1, 0.5]],
    ['blue-dominant', [0, 0, 255], [240, 1, 0.5]],
    ['blue-dominant with a red component', [128, 0, 255], [270.12, 1, 0.5]],
    ['light color uses the high-lightness saturation formula', [255, 128, 128], [0, 1, 0.751]],
  ] as const)('%s', (_name, rgb, [hue, saturation, lightness]) => {
    const result = rgbToHsl(rgb);
    expect(result[0]).toBeCloseTo(hue, 1);
    expect(result[1]).toBeCloseTo(saturation, 2);
    expect(result[2]).toBeCloseTo(lightness, 2);
  });
});

describe('coverSeedOf', () => {
  it('joins id and prompt and ignores the title', () => {
    const track = { id: 'id-1', prompt: 'a prompt', title: 'Title A' };
    const renamed = { ...track, title: 'Other' };
    expect(coverSeedOf(track)).toBe('id-1\na prompt');
    expect(coverSeedOf(renamed)).toBe('id-1\na prompt');
  });
});

const HSL_PATTERN = /^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/;

function lightnessOf(color: string): number {
  return Number(HSL_PATTERN.exec(color)![3]);
}

describe('coverArtFor', () => {
  it('returns identical output for identical seeds', () => {
    expect(coverArtFor('seed-1', 'music')).toEqual(coverArtFor('seed-1', 'music'));
  });

  it('gives 50 distinct outputs for 50 distinct seeds', () => {
    const seeds = Array.from({ length: 50 }, (_, i) => `fixture-seed-${i}\nprompt ${i}`);
    const outputs = new Set(seeds.map((s) => JSON.stringify(coverArtFor(s, 'music'))));
    expect(outputs.size).toBe(50);
  });

  it('gives distinct output for each fixture track', () => {
    expect(MEDIA_FIXTURE_TRACKS.length).toBeGreaterThan(0);
    const outputs = new Set(
      MEDIA_FIXTURE_TRACKS.map((t) => JSON.stringify(coverArtFor(coverSeedOf(t), t.kind))),
    );
    expect(outputs.size).toBe(MEDIA_FIXTURE_TRACKS.length);
  });

  it('never changes when only the title changes (R80)', () => {
    const one = { id: 'x', prompt: 'p', title: 'One' };
    const two = { id: 'x', prompt: 'p', title: 'Two' };
    expect(coverArtFor(coverSeedOf(one), 'song')).toEqual(coverArtFor(coverSeedOf(two), 'song'));
  });

  it.each(KINDS)('%s picks from at least three motif families', (kind) => {
    const motifs = new Set(Array.from({ length: 60 }, (_, i) => coverArtFor(`m${i}`, kind).motif));
    expect(motifs.size).toBeGreaterThanOrEqual(3);
  });

  it('keeps the focus and stripe angle inside documented ranges', () => {
    for (let i = 0; i < 40; i += 1) {
      const art = coverArtFor(`r${i}`, 'song');
      expect(art.x).toBeGreaterThanOrEqual(30);
      expect(art.x).toBeLessThanOrEqual(70);
      expect(art.y).toBeGreaterThanOrEqual(30);
      expect(art.y).toBeLessThanOrEqual(70);
      expect(art.angleDeg % 15).toBe(0);
      expect(art.angleDeg).toBeLessThan(360);
    }
  });

  it('only emits warm hsl colors', () => {
    const colors = Array.from({ length: 40 }, (_, i) =>
      Object.values(coverArtFor(`c${i}`, 'music').palette),
    ).flat();
    expect(colors.length).toBe(160);
    for (const color of colors) {
      const match = HSL_PATTERN.exec(color);
      expect(match).not.toBeNull();
      const hue = Number(match![1]);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThanOrEqual(60);
    }
  });

  it('spreads the palette in lightness so a motif reads at 40px', () => {
    for (let i = 0; i < 40; i += 1) {
      const { palette } = coverArtFor(`l${i}`, 'speech');
      expect(lightnessOf(palette.light) - lightnessOf(palette.deep)).toBeGreaterThan(25);
      expect(lightnessOf(palette.base) - lightnessOf(palette.ink)).toBeGreaterThan(25);
    }
  });
});

describe('artworkDataUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns an svg data URL and issues no network request', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const url = artworkDataUrl('seed', 'music');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is deterministic per seed and differs across seeds', () => {
    expect(artworkDataUrl('a')).toBe(artworkDataUrl('a'));
    expect(artworkDataUrl('a')).not.toBe(artworkDataUrl('b'));
  });

  it('defaults the kind to music', () => {
    expect(artworkDataUrl('a')).toBe(artworkDataUrl('a', 'music'));
  });

  it('encodes the same markup coverArtSvg builds for that seed', () => {
    const svg = decodeSvg(artworkDataUrl('shape-seed', 'song'));
    expect(svg).toBe(coverArtSvg(coverArtFor('shape-seed', 'song')));
  });

  it('encodes a well-formed 512px svg with flat fills and no gradient', () => {
    const svgs = Array.from({ length: 30 }, (_, i) => decodeSvg(artworkDataUrl(`v${i}`, 'music')));
    for (const svg of svgs) {
      expect(
        svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"'),
      ).toBe(true);
      expect(svg).toContain('viewBox="0 0 100 100"');
      expect(svg).toMatch(/^<svg [^>]+><rect x="0" y="0" width="100" height="100" fill="hsl\(/);
      expect(svg).not.toMatch(/Gradient|opacity=/);
      expect(svg.endsWith('</svg>')).toBe(true);
    }
  });

  it.each(['bands', 'rings', 'sun', 'arch', 'dunes'] as const)('renders the %s motif', (motif) => {
    const seed = Array.from({ length: 200 }, (_, i) => `motif-${i}`).find(
      (s) => coverArtFor(s, 'music').motif === motif,
    );
    expect(seed).toBeDefined();
    const svg = decodeSvg(artworkDataUrl(seed!, 'music'));
    expect(svg.length).toBeGreaterThan(200);
  });

  it.each(KINDS)('renders for kind %s', (kind) => {
    expect(decodeSvg(artworkDataUrl('k', kind))).toContain('<svg');
  });
});
