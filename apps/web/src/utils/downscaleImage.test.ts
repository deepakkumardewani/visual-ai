import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { downscaleImage } from '@/utils/downscaleImage';

const UNREADABLE = "Couldn't read this image";

/** jsdom has no decoder or 2D context, so both are stubbed at the browser boundary. */
function stubBitmap(width: number, height: number) {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
  return bitmap;
}

const context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
let encodedMime: string | null;
let requestedMime: string | undefined;

beforeEach(() => {
  context.fillRect.mockReset();
  context.drawImage.mockReset();
  context.fillStyle = '';
  encodedMime = null;
  requestedMime = undefined;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
    requestedMime = type;
    callback(new Blob(['encoded'], { type: encodedMime ?? type }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function picked(name = 'photo.png', type = 'image/png') {
  return new File(['source'], name, { type });
}

describe('downscaleImage', () => {
  it.each([
    [640, 480],
    [1024, 1024],
  ])('returns the picked file untouched for a %i x %i image', async (width, height) => {
    const bitmap = stubBitmap(width, height);
    const file = picked();

    await expect(downscaleImage(file)).resolves.toBe(file);
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  // [source w, source h, left, top, drawn w, drawn h] on the 1024 sheet, worked out by hand.
  it.each([
    [6000, 3000, 0, 256, 1024, 512],
    [3000, 6000, 256, 0, 512, 1024],
    [1025, 10, 0, 507, 1024, 10],
    [6000, 1, 0, 512, 1024, 1],
    [1, 6000, 512, 0, 1, 1024],
  ])(
    'letterboxes a %i x %i image centred on the square sheet',
    async (sourceWidth, sourceHeight, left, top, width, height) => {
      const bitmap = stubBitmap(sourceWidth, sourceHeight);

      await downscaleImage(picked());

      const [sheet] = vi.mocked(HTMLCanvasElement.prototype.getContext).mock.contexts;
      expect(sheet).toMatchObject({ width: 1024, height: 1024 });
      expect(context.drawImage).toHaveBeenCalledWith(bitmap, left, top, width, height);
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    },
  );

  it('paints the bars paper white', async () => {
    stubBitmap(6000, 3000);

    await downscaleImage(picked());

    expect(context.fillStyle).toBe('#ffffff');
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 1024, 1024);
  });

  it.each([
    ['holiday.jpeg', 'image/jpeg', 'holiday.jpg'],
    ['holiday.PNG', 'image/png', 'holiday.png'],
    ['my.best.shot.webp', 'image/webp', 'my.best.shot.webp'],
    ['untitled', 'image/png', 'untitled.png'],
  ])('re-encodes %s as %s and names it %s', async (name, type, expected) => {
    stubBitmap(2000, 2000);

    const result = await downscaleImage(picked(name, type));

    expect(requestedMime).toBe(type);
    expect(result.name).toBe(expected);
    expect(result.type).toBe(type);
  });

  it('names the file after the type the browser actually encoded', async () => {
    stubBitmap(2000, 2000);
    encodedMime = 'image/png';

    const result = await downscaleImage(picked('art.webp', 'image/webp'));

    expect([result.name, result.type]).toEqual(['art.png', 'image/png']);
  });

  it('falls back to a png extension for a type it does not list', async () => {
    stubBitmap(2000, 2000);
    encodedMime = 'image/avif';

    const result = await downscaleImage(picked('art.webp', 'image/webp'));

    expect(result.name).toBe('art.png');
  });

  it('rejects with the unreadable copy and keeps the cause when decoding fails', async () => {
    const cause = new Error('bad data');
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(cause));

    await expect(downscaleImage(picked())).rejects.toMatchObject({ message: UNREADABLE, cause });
  });

  it('rejects and releases the bitmap when there is no 2D context', async () => {
    const bitmap = stubBitmap(2000, 2000);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);

    await expect(downscaleImage(picked())).rejects.toThrow(UNREADABLE);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('rejects and releases the bitmap when encoding yields nothing', async () => {
    const bitmap = stubBitmap(2000, 2000);
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => callback(null));

    await expect(downscaleImage(picked())).rejects.toThrow(UNREADABLE);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});
