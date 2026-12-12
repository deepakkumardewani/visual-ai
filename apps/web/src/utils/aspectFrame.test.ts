import { describe, expect, it } from 'vitest';

import { aspectFrameSize, parseAspectRatio } from '@/utils/aspectFrame';

const BOX = { width: 200, height: 120, padding: 10 };

function expectFits(frame: ReturnType<typeof aspectFrameSize>) {
  expect(frame.x).toBeGreaterThanOrEqual(BOX.padding - 1e-9);
  expect(frame.y).toBeGreaterThanOrEqual(BOX.padding - 1e-9);
  expect(frame.x + frame.width).toBeLessThanOrEqual(BOX.width - BOX.padding + 1e-9);
  expect(frame.y + frame.height).toBeLessThanOrEqual(BOX.height - BOX.padding + 1e-9);
}

describe('aspectFrameSize', () => {
  it.each(['1:1', '16:9', '9:16', '19.5:9', '4:1'])('fits %s inside the padded box', (title) => {
    expectFits(aspectFrameSize(title, BOX));
  });

  it('keeps the requested ratio and centres the frame', () => {
    const f = aspectFrameSize('16:9', BOX);
    expect(f.width / f.height).toBeCloseTo(16 / 9);
    expect(f.x * 2 + f.width).toBeCloseTo(BOX.width);
    expect(f.y * 2 + f.height).toBeCloseTo(BOX.height);
  });

  it('supports decimal ratios', () => {
    const f = aspectFrameSize('19.5:9', BOX);
    expect(f.width / f.height).toBeCloseTo(19.5 / 9);
  });

  it.each(['auto', 'nope', '0:5', '3:-1', '1:2:3', ''])('falls back to square for %j', (title) => {
    const f = aspectFrameSize(title, BOX);
    expect(f.width).toBeCloseTo(f.height);
    expectFits(f);
  });
});

describe('aspectFrameSize edge cases', () => {
  it('returns a zero-size centred frame when padding exceeds the box', () => {
    const f = aspectFrameSize('16:9', { width: 10, height: 10, padding: 20 });
    expect(f).toEqual({ width: 0, height: 0, x: 5, y: 5 });
  });
});

describe('parseAspectRatio', () => {
  it('returns null for auto', () => {
    expect(parseAspectRatio('auto')).toBeNull();
  });

  it('parses integer and decimal ratios', () => {
    expect(parseAspectRatio('16:9')).toEqual({ w: 16, h: 9 });
    expect(parseAspectRatio('19.5:9')).toEqual({ w: 19.5, h: 9 });
  });

  it.each(['1:', ':1', '1:2:3', '0:1', '-1:2', 'a:b', 'Infinity:1'])(
    'returns null for %j',
    (title) => {
      expect(parseAspectRatio(title)).toBeNull();
    },
  );
});
