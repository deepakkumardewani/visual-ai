import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { DAILY_CREDITS, SIGNUP_CREDITS } from '@visual-ai/shared';
import { describe, expect, it } from 'vitest';

import { FeatureType } from '@/types';
import {
  colorizeFreeTierFaqAnswer,
  freeTierSignupFaqAnswer,
  newAccountCreditsDefinition,
} from '@/utils/seo';
import { FEATURE_SAMPLES, type SampledFeature } from '@/utils/featureSamples';
import {
  FEATURE_LANDINGS,
  featureLandingByPath,
  otherFeatureLandings,
} from '@/utils/featureLandings';

describe('featureLandings', () => {
  it('covers every studio feature exactly once', () => {
    const features = FEATURE_LANDINGS.map((item) => item.feature);
    expect(features).toEqual([
      FeatureType.IMAGE,
      FeatureType.UPSCALE,
      FeatureType.COLORIZE,
      FeatureType.REVIVE,
      FeatureType.REMOVE_BG,
    ]);
    expect(new Set(FEATURE_LANDINGS.map((item) => item.path)).size).toBe(FEATURE_LANDINGS.length);
  });

  it('requires SEO and how-to fields on every landing', () => {
    for (const landing of FEATURE_LANDINGS) {
      expect(landing.path.startsWith('/')).toBe(true);
      expect(landing.createPath.startsWith('/')).toBe(true);
      expect(landing.title).toContain('Visual AI');
      expect(landing.h1).toBeTruthy();
      expect(landing.definition.split(/\s+/).length).toBeGreaterThan(20);
      expect(landing.steps.length).toBeGreaterThanOrEqual(3);
      expect(landing.faqs.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives every landing a short lede and three handled items', () => {
    for (const landing of FEATURE_LANDINGS) {
      expect(landing.lede.split(/\s+/).length).toBeLessThanOrEqual(20);
      expect(landing.handles).toHaveLength(3);
    }
  });

  it('has at least 3 samples per landing and every file exists in public/landing', () => {
    const publicDir = resolve(__dirname, '../../public');
    for (const landing of FEATURE_LANDINGS) {
      const entry = FEATURE_SAMPLES[landing.feature as SampledFeature];
      expect(entry.samples.length).toBeGreaterThanOrEqual(3);
      const paths = entry.samples.flatMap((sample) => {
        if (entry.kind === 'compare')
          return [(sample as { before: string }).before, (sample as { after: string }).after];
        if (entry.kind === 'cutout')
          return [(sample as { original: string }).original, (sample as { cutout: string }).cutout];
        return [(sample as { url: string }).url];
      });
      for (const path of paths) expect(existsSync(resolve(publicDir, `.${path}`)), path).toBe(true);
    }
  });

  it('looks up a landing by path', () => {
    expect(featureLandingByPath('/colorize-photo')?.feature).toBe(FeatureType.COLORIZE);
    expect(featureLandingByPath('/missing')).toBeUndefined();
  });

  it('wires FAQ and definition copy to shared credit constants', () => {
    const textToImage = featureLandingByPath('/text-to-image');
    expect(textToImage?.definition).toContain(newAccountCreditsDefinition());
    const freeFaq = textToImage?.faqs.find((f) => f.question.includes('free AI image'));
    expect(freeFaq?.answer).toBe(freeTierSignupFaqAnswer());
    expect(freeFaq?.answer).toContain(String(SIGNUP_CREDITS));
    expect(freeFaq?.answer).toContain(String(DAILY_CREDITS.free));

    const colorize = featureLandingByPath('/colorize-photo');
    const colorizeFree = colorize?.faqs.find((f) => f.question.includes('for free'));
    expect(colorizeFree?.answer).toBe(colorizeFreeTierFaqAnswer());
  });

  it('returns the other four landings for related-tool links', () => {
    const others = otherFeatureLandings('/text-to-image');
    expect(others).toHaveLength(4);
    expect(others.every((item) => item.path !== '/text-to-image')).toBe(true);
    expect(otherFeatureLandings('/unknown')).toHaveLength(FEATURE_LANDINGS.length);
  });
});
