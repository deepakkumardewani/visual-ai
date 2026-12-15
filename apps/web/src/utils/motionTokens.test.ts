import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  MOTION_DURATION_MS,
  MOTION_EASE,
  MOTION_REDUCED_FADE_MS,
  MOTION_STAGGER_MS,
  MOTION_STAGGER_TOTAL_MAX_MS,
  STUDIO_COMPOSER_WIDTH_PX,
} from '@/utils/motionTokens';

// Read from disk: vite's css pipeline would transform a ?raw import of the scss.
const styleSource = readFileSync(resolve(__dirname, '../style.scss'), 'utf8');

function cssToken(name: string): string {
  const match = styleSource.match(new RegExp(`--tw-${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`token --tw-${name} not found in style.scss`);
  return match[1].trim();
}

describe('motionTokens', () => {
  it('exposes the three named durations', () => {
    expect(MOTION_DURATION_MS).toEqual({ fast: 160, base: 260, slow: 380 });
  });

  it('keeps the arrival stagger within 40-80ms per item and 400ms total', () => {
    expect(MOTION_STAGGER_MS).toEqual({ min: 40, max: 80 });
    expect(MOTION_STAGGER_TOTAL_MAX_MS).toBe(400);
  });

  it('uses a 150ms reduced-motion fade', () => {
    expect(MOTION_REDUCED_FADE_MS).toBe(150);
  });

  it('mirrors the duration and easing CSS tokens', () => {
    expect(`${MOTION_DURATION_MS.fast}ms`).toBe(cssToken('duration-fast'));
    expect(`${MOTION_DURATION_MS.base}ms`).toBe(cssToken('duration-base'));
    expect(`${MOTION_DURATION_MS.slow}ms`).toBe(cssToken('duration-slow'));
    expect(MOTION_EASE).toBe(cssToken('ease-out-expo'));
  });

  it('R92: composer width is 520 and equals the --tw-composer-width token', () => {
    expect(STUDIO_COMPOSER_WIDTH_PX).toBe(520);
    expect(`${STUDIO_COMPOSER_WIDTH_PX}px`).toBe(cssToken('composer-width'));
  });
});
