import { describe, expect, it } from 'vitest';

import { isFeatureEnabled, isToolModelEnabled } from '@/utils/featureFlags';
import { visibleNavGroups } from '@/utils/dashboardRoutes';
import { visibleHistoryChips } from '@/stores/history';

const none = () => false;

describe('feature flag helpers', () => {
  it('hides flagged features and keeps unflagged ones', () => {
    expect(isFeatureEnabled('song', none)).toBe(false);
    expect(isFeatureEnabled('sketch', none)).toBe(false);
    expect(isFeatureEnabled('image', none)).toBe(true);
    expect(isFeatureEnabled('constructor', none)).toBe(true);
    expect(isFeatureEnabled('song', (k) => k === 'song')).toBe(true);
  });

  it('gates tool pricing models', () => {
    expect(isToolModelEnabled('AUTOCAPTION', none)).toBe(false);
    expect(isToolModelEnabled('AUTOCAPTION', (k) => k === 'autocaption')).toBe(true);
  });

  it('drops every nav group when all surfaces are off', () => {
    expect(visibleNavGroups(none)).toEqual([]);
  });

  it('drops a group only when all its children are off', () => {
    const groups = visibleNavGroups((k) => k === 'speech');
    expect(groups.map((g) => g.id)).toEqual(['audio']);
    expect(groups[0].items.map((i) => i.label)).toEqual(['Speech']);
  });

  it('keeps only All and Images chips when no media surface is on', () => {
    expect(visibleHistoryChips(none).map((c) => c.id)).toEqual(['all', 'images']);
    expect(visibleHistoryChips((k) => k === 'autocaption').map((c) => c.id)).toEqual([
      'all',
      'images',
      'tools',
    ]);
  });
});
