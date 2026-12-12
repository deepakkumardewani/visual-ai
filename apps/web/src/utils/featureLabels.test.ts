import { FeatureType } from '@visual-ai/shared';
import { describe, expect, it } from 'vitest';

import { FEATURE_DISPLAY_NAMES, featureDisplayName } from '@/utils/featureLabels';

describe('featureDisplayName', () => {
  it('covers every feature type', () => {
    for (const id of Object.values(FeatureType)) {
      expect(FEATURE_DISPLAY_NAMES[id]).toBeTruthy();
    }
  });

  it('names background removal "Remove BG"', () => {
    expect(featureDisplayName('remove_bg')).toBe('Remove BG');
  });

  it('never shows an underscore, even for unknown ids', () => {
    expect(featureDisplayName('some_new_tool')).toBe('Some new tool');
    for (const name of Object.values(FEATURE_DISPLAY_NAMES)) expect(name).not.toContain('_');
  });

  it('returns an empty string for an empty id', () => {
    expect(featureDisplayName('')).toBe('');
  });
});
