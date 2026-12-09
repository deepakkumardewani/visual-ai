import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FeatureType } from '@/types';
import { FEATURE_LANDINGS } from '@/utils/featureLandings';
import {
  FEATURE_SAMPLES,
  PROMPT_SAMPLES,
  REMOVE_BG_PAIRS,
  samplePreview,
  type FeatureSamples,
  type SampledFeature,
} from '@/utils/featureSamples';

const PUBLIC_DIR = resolve(__dirname, '../../public');
const MIN_SAMPLES = 3;
const MAX_LEDE_WORDS = 20;
const PROMPT_ALT_MAX = 90;

function assetPaths(set: FeatureSamples): string[] {
  if (set.kind === 'compare') return set.samples.flatMap((s) => [s.before, s.after]);
  if (set.kind === 'cutout') return set.samples.flatMap((s) => [s.original, s.cutout]);
  return set.samples.map((s) => s.url);
}

const landingSets = FEATURE_LANDINGS.map(
  (landing) => [landing.feature, FEATURE_SAMPLES[landing.feature as SampledFeature]] as const,
);

describe('FEATURE_SAMPLES per landing', () => {
  it('covers every landing feature', () => {
    for (const [feature, set] of landingSets) expect(set, String(feature)).toBeDefined();
  });

  it.each(landingSets)('%s has at least 3 samples', (_feature, set) => {
    expect(set.samples.length).toBeGreaterThanOrEqual(MIN_SAMPLES);
  });

  it.each(landingSets)('%s assets exist under public/', (_feature, set) => {
    for (const path of assetPaths(set)) {
      expect(path.startsWith('/landing/'), path).toBe(true);
      expect(existsSync(resolve(PUBLIC_DIR, `.${path}`)), path).toBe(true);
    }
  });

  it.each(landingSets)('%s has no duplicate asset URLs', (_feature, set) => {
    const paths = assetPaths(set);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('uses the sample kind that matches each tool', () => {
    expect(FEATURE_SAMPLES[FeatureType.IMAGE].kind).toBe('prompt');
    expect(FEATURE_SAMPLES[FeatureType.REMOVE_BG].kind).toBe('cutout');
    expect(FEATURE_SAMPLES[FeatureType.UPSCALE].kind).toBe('compare');
    expect(FEATURE_SAMPLES[FeatureType.COLORIZE].kind).toBe('compare');
    expect(FEATURE_SAMPLES[FeatureType.REVIVE].kind).toBe('compare');
  });

  it('exposes the same arrays the named exports hold', () => {
    expect(FEATURE_SAMPLES[FeatureType.REMOVE_BG].samples).toBe(REMOVE_BG_PAIRS);
    expect(FEATURE_SAMPLES[FeatureType.IMAGE].samples).toBe(PROMPT_SAMPLES);
  });

  it('gives every cutout a usable framing', () => {
    for (const pair of REMOVE_BG_PAIRS) {
      expect(pair.framing.zoom).toBeGreaterThanOrEqual(1);
      expect(pair.framing.focusX).toBeGreaterThanOrEqual(0);
      expect(pair.framing.focusX).toBeLessThanOrEqual(100);
      expect(pair.framing.focusY).toBeGreaterThanOrEqual(0);
      expect(pair.framing.focusY).toBeLessThanOrEqual(100);
    }
  });

  it('gives every sample alt text or a prompt', () => {
    for (const [, set] of landingSets) {
      if (set.kind === 'prompt') {
        for (const s of set.samples) expect(s.prompt.trim().length).toBeGreaterThan(0);
      } else {
        for (const s of set.samples) expect(s.alt.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('landing lede copy', () => {
  it.each(FEATURE_LANDINGS.map((l) => [l.feature, l.lede] as const))(
    '%s lede is a non-empty line of at most 20 words',
    (_feature, lede) => {
      const words = lede.trim().split(/\s+/).filter(Boolean);
      expect(words.length).toBeGreaterThan(0);
      expect(words.length).toBeLessThanOrEqual(MAX_LEDE_WORDS);
    },
  );
});

describe('PROMPT_SAMPLES', () => {
  it('keeps only url, prompt and aspectRatio', () => {
    for (const s of PROMPT_SAMPLES) {
      expect(Object.keys(s).sort()).toEqual(['aspectRatio', 'prompt', 'url']);
    }
  });
});

describe('samplePreview', () => {
  it('returns the "after" image of a compare sample', () => {
    const set: FeatureSamples = {
      kind: 'compare',
      samples: [{ before: '/b.webp', after: '/a.webp', alt: 'Old photo' }],
    };
    expect(samplePreview(set, 0)).toEqual({ src: '/a.webp', alt: 'Old photo' });
  });

  it('returns the cutout of a cutout pair with a background-removed alt', () => {
    const set: FeatureSamples = {
      kind: 'cutout',
      samples: [
        {
          original: '/o.webp',
          cutout: '/c.webp',
          alt: 'A sneaker',
          framing: { zoom: 1, focusX: 50, focusY: 50 },
        },
      ],
    };
    expect(samplePreview(set, 0)).toEqual({ src: '/c.webp', alt: 'A sneaker, background removed' });
  });

  it('keeps a short prompt whole in the alt text', () => {
    const set: FeatureSamples = {
      kind: 'prompt',
      samples: [{ url: '/p.webp', prompt: 'A red fox', aspectRatio: '1:1' }],
    };
    expect(samplePreview(set, 0)).toEqual({
      src: '/p.webp',
      alt: 'Generated image: A red fox',
    });
  });

  it('truncates a long prompt at 90 characters with an ellipsis', () => {
    const prompt = `${'a'.repeat(PROMPT_ALT_MAX)}bcd`;
    const set: FeatureSamples = {
      kind: 'prompt',
      samples: [{ url: '/p.webp', prompt, aspectRatio: '1:1' }],
    };
    expect(samplePreview(set, 0).alt).toBe(`Generated image: ${'a'.repeat(PROMPT_ALT_MAX)}…`);
  });

  it('does not truncate a prompt of exactly 90 characters', () => {
    const prompt = 'a'.repeat(PROMPT_ALT_MAX);
    const set: FeatureSamples = {
      kind: 'prompt',
      samples: [{ url: '/p.webp', prompt, aspectRatio: '1:1' }],
    };
    expect(samplePreview(set, 0).alt).toBe(`Generated image: ${prompt}`);
  });

  it('trims trailing whitespace before the ellipsis', () => {
    const prompt = `${'a'.repeat(PROMPT_ALT_MAX - 1)} tail`;
    const set: FeatureSamples = {
      kind: 'prompt',
      samples: [{ url: '/p.webp', prompt, aspectRatio: '1:1' }],
    };
    expect(samplePreview(set, 0).alt).toBe(`Generated image: ${'a'.repeat(PROMPT_ALT_MAX - 1)}…`);
  });

  it('indexes into real samples', () => {
    const set = FEATURE_SAMPLES[FeatureType.UPSCALE];
    if (set.kind !== 'compare') throw new Error('expected compare');
    expect(samplePreview(set, 1).src).toBe(set.samples[1].after);
  });
});
