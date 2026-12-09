import { describe, expect, it } from 'vitest';

import {
  FALLBACK_TILE,
  TALLEST_TILE,
  WIDEST_TILE,
  clampAspectBox,
  clampAspectRatio,
} from '@/utils/clampAspectRatio';

describe('clampAspectBox', () => {
  it('keeps ordinary shapes as they are', () => {
    expect(clampAspectBox(16, 9)).toEqual({ width: 16, height: 9 });
    expect(clampAspectBox(32, 32)).toEqual({ width: 32, height: 32 });
  });

  it('bounds a 1:4 pillar and a 4:1 strip', () => {
    expect(clampAspectBox(1, 4)).toEqual(TALLEST_TILE);
    expect(clampAspectBox(4, 1)).toEqual(WIDEST_TILE);
  });

  it.each([
    [0, 10],
    [10, 0],
    [Number.NaN, 4],
    [-3, 4],
  ])('falls back for unusable dimensions %j × %j', (width, height) => {
    expect(clampAspectBox(width, height)).toEqual(FALLBACK_TILE);
  });
});

describe('clampAspectRatio', () => {
  it('bounds a ratio between the tallest and widest tile', () => {
    expect(clampAspectRatio(0.25)).toBeCloseTo(9 / 21);
    expect(clampAspectRatio(4)).toBeCloseTo(21 / 9);
    expect(clampAspectRatio(1.5)).toBe(1.5);
  });
});
