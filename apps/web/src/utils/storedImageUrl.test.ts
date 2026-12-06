import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type IImage } from '@/types';

import { getStoredImageUrl } from '@/utils/storedImageUrl';

const ENV_BASE = 'https://res.cloudinary.com/staging-cloud/image/upload';
const PROD_URL = 'https://res.cloudinary.com/prod-cloud/image/upload/v1/private/a/b.jpg';

describe('getStoredImageUrl', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_CLOUDINARY_BASE_URL', ENV_BASE);
  });

  it('returns an empty string when there is no image', () => {
    expect(getStoredImageUrl(undefined)).toBe('');
  });

  it("keeps the stored Cloudinary URL's own cloud instead of rebuilding from the public id", () => {
    const image = { aiImageUrl: PROD_URL, aiImagePublicId: 'private/a/b' } as IImage;
    expect(getStoredImageUrl(image)).toBe(
      'https://res.cloudinary.com/prod-cloud/image/upload/q_auto,f_auto/v1/private/a/b.jpg',
    );
  });

  it('builds from the public id when no Cloudinary URL was stored', () => {
    const image = { aiImageUrl: '', aiImagePublicId: 'private/a/b' } as IImage;
    expect(getStoredImageUrl(image)).toBe(`${ENV_BASE}/q_auto,f_auto/private/a/b`);
  });

  it('falls back to the raw provider URL before the upload lands', () => {
    const image = { aiImageUrl: 'https://replicate.delivery/x.png', aiImagePublicId: '' } as IImage;
    expect(getStoredImageUrl(image)).toBe('https://replicate.delivery/x.png');
  });

  it('uses the enhanced output for tool results, keeping alpha for remove-bg', () => {
    const image = { aiImageUrl: '', aiImagePublicId: '', enhancedPublicId: 'tools/cut' } as IImage;
    expect(getStoredImageUrl(image, FeatureType.REMOVE_BG)).toBe(
      `${ENV_BASE}/q_auto,f_png/tools/cut`,
    );
  });

  it('returns an empty string when nothing is loadable', () => {
    expect(getStoredImageUrl({ aiImageUrl: '', aiImagePublicId: '' } as IImage)).toBe('');
  });
});
