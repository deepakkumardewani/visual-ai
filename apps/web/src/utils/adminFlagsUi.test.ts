import type { AdminFlagDto } from '@visual-ai/shared';
import { describe, expect, it } from 'vitest';

import { formatAbsoluteTime, formatRelativeTime, groupFlagsForDisplay } from '@/utils/adminFlagsUi';

const NOW = Date.parse('2026-11-29T12:00:00.000Z');
const MINUTE_MS = 60_000;

describe('formatRelativeTime', () => {
  it('reads "just now" under a minute', () => {
    expect(formatRelativeTime(new Date(NOW - 20_000).toISOString(), NOW)).toBe('just now');
  });

  it('picks the largest whole unit', () => {
    expect(formatRelativeTime(new Date(NOW - 5 * MINUTE_MS).toISOString(), NOW)).toMatch(/5 min/);
    expect(formatRelativeTime(new Date(NOW - 3 * 60 * MINUTE_MS).toISOString(), NOW)).toMatch(
      /3 hours ago/,
    );
  });

  it('returns empty for null or invalid input', () => {
    expect(formatRelativeTime(null, NOW)).toBe('');
    expect(formatRelativeTime('not a date', NOW)).toBe('');
    expect(formatAbsoluteTime(null)).toBe('');
  });

  it('formats an absolute timestamp', () => {
    expect(formatAbsoluteTime('2026-11-29T12:00:00.000Z')).toMatch(/2026/);
  });
});

const row = (key: string, overrides: Partial<AdminFlagDto> = {}): AdminFlagDto => ({
  key,
  label: key,
  description: '',
  group: 'studio',
  path: `/${key}`,
  enabled: false,
  stale: false,
  updatedAt: null,
  updatedBy: null,
  ...overrides,
});

const stale = (key: string) => row(key, { stale: true, group: null, path: null });

describe('groupFlagsForDisplay', () => {
  it('orders sections Studios, Tools, Stale and keeps API order inside each', () => {
    const sections = groupFlagsForDisplay([
      stale('old'),
      row('sketch', { group: 'tool' }),
      row('song'),
      row('video'),
    ]);
    expect(sections.map(({ id, title }) => [id, title])).toEqual([
      ['studio', 'Studios'],
      ['tool', 'Tools'],
      ['stale', 'Stale'],
    ]);
    expect(sections.map((section) => section.flags.map((flag) => flag.key))).toEqual([
      ['song', 'video'],
      ['sketch'],
      ['old'],
    ]);
  });

  it('drops empty sections', () => {
    expect(groupFlagsForDisplay([row('sketch', { group: 'tool' })]).map((s) => s.id)).toEqual([
      'tool',
    ]);
    expect(groupFlagsForDisplay([])).toEqual([]);
  });

  it('files a stale row under Stale even if it still carries a group', () => {
    const sections = groupFlagsForDisplay([row('old', { stale: true })]);
    expect(sections.map((section) => section.id)).toEqual(['stale']);
  });

  it('leaves out a non-stale row with no group', () => {
    expect(groupFlagsForDisplay([row('orphan', { group: null })])).toEqual([]);
  });
});
