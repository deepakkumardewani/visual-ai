import { describe, expect, it } from 'vitest';

import { isAnyStudioEnabled, isFeatureEnabled, isToolModelEnabled } from '@/utils/featureFlags';
import { visibleNavGroups } from '@/utils/dashboardRoutes';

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

  describe('isAnyStudioEnabled', () => {
    it('is false when every flag is off', () => {
      expect(isAnyStudioEnabled(none)).toBe(false);
    });

    it.each(['song', 'music', 'speech', 'video'] as const)('is true when only %s is on', (flag) => {
      expect(isAnyStudioEnabled((k) => k === flag)).toBe(true);
    });

    it('ignores tool flags that are not studios', () => {
      const toolOnly = (k: string) =>
        ['image-watermark', 'video-watermark', 'autocaption', 'sketch'].includes(k);
      expect(isAnyStudioEnabled(toolOnly)).toBe(false);
    });

    it('treats a flag whose state is not loaded yet as off', () => {
      const unloaded: Record<string, boolean> = {};
      expect(isAnyStudioEnabled((k) => unloaded[k] === true)).toBe(false);
    });
  });
});
