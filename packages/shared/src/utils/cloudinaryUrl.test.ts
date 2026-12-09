import { describe, expect, it } from 'vitest';

import {
  CLOUDINARY_ALPHA_TRANSFORM,
  isCloudinaryImageUrl,
  resolveCloudinaryImageUrl,
  withCloudinaryTransform,
} from './cloudinaryUrl.js';

const PUBLIC_ID = 'private/staging/uploads/user_3K9/image/rsfo93gww9fkqrfkzqm7';
// A prod-cloud row that was copied into the staging database (the Explore 404).
const PROD_URL = `https://res.cloudinary.com/ddzuitkzt/image/upload/v1790973302/${PUBLIC_ID}.jpg`;
const STAGING_BASE = 'https://res.cloudinary.com/o7be9uws/image/upload';

describe('withCloudinaryTransform', () => {
  it('inserts the transform after /image/upload/ and keeps the version segment', () => {
    expect(withCloudinaryTransform(PROD_URL, 'q_auto,f_auto')).toBe(
      `https://res.cloudinary.com/ddzuitkzt/image/upload/q_auto,f_auto/v1790973302/${PUBLIC_ID}.jpg`,
    );
  });

  it('is idempotent when a transformation segment is already present', () => {
    const once = withCloudinaryTransform(PROD_URL, 'q_auto,f_auto');
    expect(withCloudinaryTransform(once, 'q_auto,f_auto')).toBe(once);
    expect(withCloudinaryTransform(once, 'w_400')).toBe(once);
  });

  it('returns non-Cloudinary URLs unchanged', () => {
    const replicate = 'https://replicate.delivery/xezq/abc/out-0.webp';
    expect(withCloudinaryTransform(replicate, 'q_auto,f_auto')).toBe(replicate);
  });

  it('returns Cloudinary non-image URLs unchanged', () => {
    const video = 'https://res.cloudinary.com/ddzuitkzt/video/upload/v1/clip.mp4';
    expect(withCloudinaryTransform(video, 'q_auto,f_auto')).toBe(video);
  });
});

describe('isCloudinaryImageUrl', () => {
  it.each([
    [PROD_URL, true],
    ['https://replicate.delivery/a.png', false],
    ['', false],
    [null, false],
    [undefined, false],
  ])('%s → %s', (url, expected) => {
    expect(isCloudinaryImageUrl(url)).toBe(expected);
  });
});

describe('resolveCloudinaryImageUrl', () => {
  it('prefers the stored Cloudinary URL over rebuilding from the public id', () => {
    const resolved = resolveCloudinaryImageUrl({
      url: PROD_URL,
      publicId: PUBLIC_ID,
      baseUrl: STAGING_BASE,
    });
    expect(resolved).toContain('res.cloudinary.com/ddzuitkzt/image/upload/q_auto,f_auto/');
    expect(resolved).not.toContain('o7be9uws');
  });

  it('applies a custom transform (remove-bg keeps alpha)', () => {
    expect(
      resolveCloudinaryImageUrl({ url: PROD_URL, transform: CLOUDINARY_ALPHA_TRANSFORM }),
    ).toContain('/image/upload/q_auto,f_png/v1790973302/');
  });

  it('builds from the public id when no Cloudinary URL is stored', () => {
    expect(resolveCloudinaryImageUrl({ publicId: PUBLIC_ID, baseUrl: `${STAGING_BASE}/` })).toBe(
      `${STAGING_BASE}/q_auto,f_auto/${PUBLIC_ID}`,
    );
  });

  it('prefers the public id over a raw provider URL', () => {
    expect(
      resolveCloudinaryImageUrl({
        url: 'https://replicate.delivery/a.png',
        publicId: PUBLIC_ID,
        baseUrl: STAGING_BASE,
      }),
    ).toBe(`${STAGING_BASE}/q_auto,f_auto/${PUBLIC_ID}`);
  });

  it('falls back to the raw provider URL while the upload is pending', () => {
    expect(
      resolveCloudinaryImageUrl({ url: 'https://replicate.delivery/a.png', publicId: '' }),
    ).toBe('https://replicate.delivery/a.png');
  });

  it('returns an empty string when nothing is stored', () => {
    expect(resolveCloudinaryImageUrl({})).toBe('');
    expect(resolveCloudinaryImageUrl({ publicId: PUBLIC_ID })).toBe('');
  });
});
