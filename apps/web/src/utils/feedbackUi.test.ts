import { describe, expect, it } from 'vitest';

import { formatFeedbackDate, formatFeedbackDay } from '@/utils/feedbackUi';

describe('formatFeedbackDay', () => {
  it('shows the month and day only', () => {
    const day = formatFeedbackDay('2026-11-28T12:00:00.000Z');
    expect(day).toBe('Nov 28');
    expect(day).not.toMatch(/2026|:/);
  });

  it('is shorter than the full date used in the reading pane', () => {
    const iso = '2026-11-28T12:00:00.000Z';
    expect(formatFeedbackDate(iso)).toContain(formatFeedbackDay(iso).split(' ')[0]!);
    expect(formatFeedbackDate(iso).length).toBeGreaterThan(formatFeedbackDay(iso).length);
  });

  it('returns empty for an invalid timestamp', () => {
    expect(formatFeedbackDay('not a date')).toBe('');
  });
});
