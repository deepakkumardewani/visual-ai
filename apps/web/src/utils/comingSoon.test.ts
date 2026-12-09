import type { FeatureFlagKey } from '@visual-ai/shared';
import { describe, expect, it, vi } from 'vitest';

import { comingSoonEntries } from '@/utils/comingSoon';

const UNTAGGED_KEY = 'untagged-flag';

// The real registry has copy for every flag, so an extra flag without copy is injected
// to exercise the "never listed without a tagline" contract.
vi.mock('@visual-ai/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@visual-ai/shared')>();
  return {
    ...actual,
    FEATURE_FLAGS: [
      ...actual.FEATURE_FLAGS,
      {
        key: 'untagged-flag',
        label: 'Untagged',
        description: 'No coming-soon copy.',
        group: 'tool',
        path: '/tools/untagged',
        default: false,
      },
    ],
  };
});

const ALL_OFF = () => false;
const ALL_ON = () => true;

const REGISTRY_ORDER = [
  'song',
  'music',
  'speech',
  'video',
  'image-watermark',
  'video-watermark',
  'autocaption',
  'sketch',
];

describe('comingSoonEntries', () => {
  it('lists every tagged flag in registry order when all are off', () => {
    expect(comingSoonEntries(ALL_OFF).map((e) => e.flagKey)).toEqual(REGISTRY_ORDER);
  });

  it('returns nothing when every flag is on', () => {
    expect(comingSoonEntries(ALL_ON)).toEqual([]);
  });

  it('omits flags that are on and keeps the ones that are off', () => {
    const on = new Set<string>(['song', 'sketch']);
    const keys = comingSoonEntries((key) => on.has(key)).map((e) => e.flagKey);
    expect(keys).toEqual([
      'music',
      'speech',
      'video',
      'image-watermark',
      'video-watermark',
      'autocaption',
    ]);
  });

  it('never lists a flag that has no tagline, even when it is off', () => {
    const keys = comingSoonEntries(ALL_OFF).map((e) => e.flagKey as string);
    expect(keys).not.toContain(UNTAGGED_KEY);
  });

  it('carries label, tagline and group from the registry', () => {
    const entry = comingSoonEntries(ALL_OFF).find((e) => e.flagKey === 'video');
    expect(entry).toEqual({
      flagKey: 'video',
      label: 'Video studio',
      tagline: 'Generate short video clips from text or an image.',
      group: 'studio',
    });
  });

  it('passes each flag key to the predicate', () => {
    const seen: FeatureFlagKey[] = [];
    comingSoonEntries((key) => {
      seen.push(key);
      return true;
    });
    expect(seen).toEqual(expect.arrayContaining(REGISTRY_ORDER as FeatureFlagKey[]));
  });
});
