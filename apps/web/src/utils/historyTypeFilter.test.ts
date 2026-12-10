import { describe, expect, it } from 'vitest';

import { matchesTypeFilter, visibleHistoryTypeOptions } from '@/utils/historyTypeFilter';

const none = () => false;
const ids = (isEnabled: (key: never) => boolean) =>
  visibleHistoryTypeOptions(isEnabled as never).map((option) => option.id);

describe('visibleHistoryTypeOptions', () => {
  it('keeps only the image tools when no media surface is on', () => {
    expect(ids(none)).toEqual(['image', 'upscale', 'colorize', 'revive', 'remove_bg']);
  });

  it('adds a media option only while its flag is on', () => {
    expect(ids((k) => k === 'video' || k === 'song')).toEqual([
      'image',
      'upscale',
      'colorize',
      'revive',
      'remove_bg',
      'video',
      'song',
    ]);
  });

  it('shows Tools while any tool surface is on', () => {
    expect(ids((k) => k === 'autocaption')).toContain('tools');
    expect(ids(none)).not.toContain('tools');
  });
});

describe('matchesTypeFilter', () => {
  it('matches everything with no selection', () => {
    expect(matchesTypeFilter('song', [])).toBe(true);
  });

  it('matches every item of a media kind', () => {
    expect(matchesTypeFilter('video', ['video'])).toBe(true);
    expect(matchesTypeFilter('song', ['video'])).toBe(false);
    expect(matchesTypeFilter('song', ['song'])).toBe(true);
  });

  it('matches all tool features under Tools', () => {
    expect(matchesTypeFilter('autocaption', ['tools'])).toBe(true);
    expect(matchesTypeFilter('upscale', ['tools'])).toBe(false);
  });

  it('still matches a single image tool and unions selections', () => {
    expect(matchesTypeFilter('upscale', ['upscale'])).toBe(true);
    expect(matchesTypeFilter('image', ['upscale'])).toBe(false);
    expect(matchesTypeFilter('song', ['upscale', 'song'])).toBe(true);
  });
});
