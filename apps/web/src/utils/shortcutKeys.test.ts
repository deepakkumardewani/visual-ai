import { describe, expect, it } from 'vitest';

import { describeKeyParts, formatKeyParts, isApplePlatform } from '@/utils/shortcutKeys';

describe('isApplePlatform', () => {
  it('prefers userAgentData.platform', () => {
    expect(isApplePlatform({ userAgentData: { platform: 'macOS' }, platform: 'Win32' })).toBe(true);
  });

  it('falls back to navigator.platform', () => {
    expect(isApplePlatform({ platform: 'MacIntel' })).toBe(true);
    expect(isApplePlatform({ platform: 'iPhone' })).toBe(true);
    expect(isApplePlatform({ platform: 'Win32' })).toBe(false);
    expect(isApplePlatform({ platform: 'Linux x86_64' })).toBe(false);
  });

  it('defaults to non-Apple when no navigator exists', () => {
    expect(isApplePlatform(undefined)).toBe(false);
    expect(isApplePlatform({})).toBe(false);
  });
});

describe('formatKeyParts', () => {
  it('uses Apple glyphs on macOS', () => {
    expect(formatKeyParts(['mod', 'shift', 'Z'], true)).toEqual(['⌘', '⇧', 'Z']);
    expect(formatKeyParts(['mod', 'enter'], true)).toEqual(['⌘', '↩\uFE0E']);
  });

  it('uses Ctrl, Shift and Enter elsewhere', () => {
    expect(formatKeyParts(['mod', 'shift', 'Z'], false)).toEqual(['Ctrl', 'Shift', 'Z']);
    expect(formatKeyParts(['mod', 'enter'], false)).toEqual(['Ctrl', 'Enter']);
  });

  it('renders Esc, arrows and Space on both platforms and literals untouched', () => {
    for (const apple of [true, false]) {
      expect(formatKeyParts(['escape', 'left', 'right', 'space', '['], apple)).toEqual([
        'Esc',
        '←',
        '→',
        'Space',
        '[',
      ]);
    }
  });

  it('never mistakes an inherited property name for a token', () => {
    expect(formatKeyParts(['constructor'], false)).toEqual(['constructor']);
  });
});

describe('describeKeyParts', () => {
  it('spells the combination out', () => {
    expect(describeKeyParts(['mod', 'enter'], true)).toBe('Command plus Return');
    expect(describeKeyParts(['mod', 'enter'], false)).toBe('Control plus Enter');
    expect(describeKeyParts(['mod', 'shift', 'Z'], false)).toBe('Control plus Shift plus Z');
  });
});
