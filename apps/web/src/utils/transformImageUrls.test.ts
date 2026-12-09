import { describe, expect, it, vi } from 'vitest';

import { FeatureType, type IImage } from '@/types';

import {
  getEnhancedImageUrl,
  getOriginalImageUrl,
  getStoredOriginalUrl,
} from '@/utils/transformImageUrls';

vi.stubEnv('VITE_CLOUDINARY_BASE_URL', 'https://res.example.com/upload');

const image = (fields: Partial<IImage>) => fields as IImage;

describe('transformImageUrls', () => {
  it('prefers a foldered Cloudinary original over the stored URL', () => {
    expect(
      getStoredOriginalUrl(
        image({ originalPublicId: 'u/orig', originalImageUrl: 'https://x/a.jpg' }),
      ),
    ).toBe('https://res.example.com/upload/q_auto,f_auto/u/orig');
  });

  it('only returns remote originals, never server-local paths', () => {
    expect(getStoredOriginalUrl(image({ originalImageUrl: 'https://x/a.jpg' }))).toBe(
      'https://x/a.jpg',
    );
    expect(getStoredOriginalUrl(image({ originalImageUrl: 'uploads/a.jpg' }))).toBe('');
    expect(getStoredOriginalUrl(undefined)).toBe('');
  });

  it('falls back to a bare public id for the viewer', () => {
    expect(getOriginalImageUrl(image({ originalPublicId: 'legacy' }))).toBe(
      'https://res.example.com/upload/q_auto,f_auto/legacy',
    );
  });

  it('keeps PNG alpha for remove-bg results', () => {
    const result = image({ enhancedPublicId: 'u/cut' });
    expect(getEnhancedImageUrl(result, FeatureType.REMOVE_BG)).toContain('q_auto,f_png/u/cut');
    expect(getEnhancedImageUrl(result, FeatureType.UPSCALE)).toContain('q_auto,f_auto/u/cut');
    expect(getEnhancedImageUrl(image({ enhancedImageUrl: 'https://x/e.png' }))).toBe(
      'https://x/e.png',
    );
    expect(getEnhancedImageUrl(undefined)).toBe('');
  });
});
