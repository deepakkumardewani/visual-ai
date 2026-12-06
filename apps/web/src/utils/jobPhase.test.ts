import { describe, expect, it } from 'vitest';

import { jobStatusLabel, pendingPhase } from '@/utils/jobPhase';

describe('pendingPhase', () => {
  it('is starting until the API reports work', () => {
    expect(pendingPhase(null, null)).toBe('starting');
    expect(pendingPhase('queued', null)).toBe('starting');
    expect(pendingPhase('', Number.NaN)).toBe('starting');
  });

  it('is processing once the job reports processing or a real percent', () => {
    expect(pendingPhase('processing', null)).toBe('processing');
    expect(pendingPhase(null, 12)).toBe('processing');
  });
});

describe('jobStatusLabel', () => {
  it('maps known statuses to display copy', () => {
    expect(jobStatusLabel('processing')).toBe('Processing');
    expect(jobStatusLabel('queued')).toBe('Queued');
  });

  it('capitalises unknown statuses and drops empty ones', () => {
    expect(jobStatusLabel('warming')).toBe('Warming');
    expect(jobStatusLabel('  ')).toBeNull();
    expect(jobStatusLabel(null)).toBeNull();
  });
});
