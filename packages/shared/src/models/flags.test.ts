import { describe, expect, it } from 'vitest';

import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAGS,
  GENERATION_SOURCE_FLAG,
  isFeatureFlagKey,
  isGenerationSource,
} from './flags.js';

describe('feature flag registry', () => {
  it('declares the eight media flags', () => {
    expect([...FEATURE_FLAG_KEYS].sort()).toEqual(
      [
        'autocaption',
        'image-watermark',
        'music',
        'sketch',
        'song',
        'speech',
        'video',
        'video-watermark',
      ].sort(),
    );
  });

  it('has unique keys and a label and description on every flag', () => {
    expect(new Set(FEATURE_FLAG_KEYS).size).toBe(FEATURE_FLAGS.length);
    for (const flag of FEATURE_FLAGS) {
      expect(flag.label.length).toBeGreaterThan(0);
      expect(flag.description.length).toBeGreaterThan(0);
    }
  });

  it('defaults every flag to OFF', () => {
    expect(FEATURE_FLAGS.every((flag) => flag.default === false)).toBe(true);
  });

  it('narrows keys with isFeatureFlagKey', () => {
    expect(isFeatureFlagKey('song')).toBe(true);
    expect(isFeatureFlagKey('nope')).toBe(false);
    expect(isFeatureFlagKey(undefined)).toBe(false);
  });
});

describe('generation sources', () => {
  it('maps every source to a registry flag', () => {
    for (const flag of Object.values(GENERATION_SOURCE_FLAG)) {
      expect(isFeatureFlagKey(flag)).toBe(true);
    }
  });

  it('accepts only own source keys', () => {
    expect(isGenerationSource('sketch')).toBe(true);
    expect(isGenerationSource('constructor')).toBe(false);
    expect(isGenerationSource('image')).toBe(false);
    expect(isGenerationSource(undefined)).toBe(false);
  });
});
