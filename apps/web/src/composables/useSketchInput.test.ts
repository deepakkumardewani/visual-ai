import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import { useSketchCanvas } from '@/composables/useSketchCanvas';
import { useSketchInput } from '@/composables/useSketchInput';

const UNREADABLE = "Couldn't read this image";
const WRONG_TYPE = 'Choose a JPG, PNG or WEBP image.';
const TOO_LARGE = 'Image must be 5 MB or smaller.';
const LIMIT_BYTES = 5_242_880;

/** Small enough that the real downscaler hands the picked file straight back. */
const smallBitmap = () => ({ width: 100, height: 100, close: vi.fn() });
type Bitmap = ReturnType<typeof smallBitmap>;

const decode = vi.fn<() => Promise<Bitmap>>();
const revoke = vi.fn();
let urlCount = 0;
const scopes: ReturnType<typeof effectScope>[] = [];

beforeEach(() => {
  urlCount = 0;
  decode.mockReset().mockImplementation(async () => smallBitmap());
  revoke.mockReset();
  vi.stubGlobal('createImageBitmap', decode);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:preview-${++urlCount}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke);
});

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fakeCanvas() {
  const context = {
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
  };
  return {
    getContext: () => context,
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 512, height: 512 }),
    toBlob: (done: (blob: Blob) => void) => done(new Blob(['ink'], { type: 'image/png' })),
  } as unknown as HTMLCanvasElement;
}

function setup() {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => {
    const sketch = useSketchCanvas(ref(fakeCanvas()));
    return { scope, sketch, input: useSketchInput(sketch) };
  })!;
}

function draw(sketch: ReturnType<typeof useSketchCanvas>) {
  const at = { clientX: 10, clientY: 10, pointerId: 1 } as PointerEvent;
  sketch.start(at);
  sketch.end();
}

function image(name = 'cat.png', type = 'image/png', bytes = 3) {
  return new File([new Uint8Array(bytes)], name, { type });
}

/** A decode that settles only when the test says so. */
function deferDecode() {
  let resolve!: (bitmap: Bitmap) => void;
  let reject!: (error: Error) => void;
  decode.mockImplementationOnce(
    () =>
      new Promise<Bitmap>((res, rej) => {
        resolve = res;
        reject = rej;
      }),
  );
  return { finish: () => resolve(smallBitmap()), fail: () => reject(new Error('corrupt')) };
}

describe('useSketchInput', () => {
  it('starts in draw mode with nothing to send', async () => {
    const { input } = setup();

    expect(input.mode.value).toBe('draw');
    expect(input.upload.value).toBeNull();
    expect(input.error.value).toBe('');
    expect(input.isPreparing.value).toBe(false);
    expect(input.hasInput.value).toBe(false);
    await expect(input.toFile()).resolves.toBeNull();
  });

  it('sends the canvas PNG in draw mode', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    await input.select(image());

    const file = await input.toFile();

    expect([file?.name, file?.type]).toEqual(['sketch.png', 'image/png']);
  });

  it('sends the uploaded file in upload mode', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    const picked = image();
    await input.select(picked);
    input.mode.value = 'upload';

    expect(input.hasInput.value).toBe(true);
    await expect(input.toFile()).resolves.toBe(picked);
    expect(input.upload.value).toEqual({
      file: picked,
      previewUrl: 'blob:preview-1',
      name: 'cat.png',
    });
  });

  it('previews and sends the downscaled copy of a large upload', async () => {
    const { input } = setup();
    decode.mockResolvedValueOnce({ width: 6000, height: 3000, close: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['small'], { type: 'image/jpeg' })),
    );
    const picked = image('holiday.jpeg', 'image/jpeg');

    await input.select(picked);
    input.mode.value = 'upload';
    const sent = await input.toFile();

    expect(sent).not.toBe(picked);
    expect(sent?.name).toBe('holiday.jpg');
    expect(input.upload.value?.name).toBe('holiday.jpeg');
    expect(vi.mocked(URL.createObjectURL).mock.calls[0]?.[0]).toBe(sent);
  });

  it('has nothing to send in upload mode before a file is picked, despite a drawing', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    input.mode.value = 'upload';

    expect(input.hasInput.value).toBe(false);
    await expect(input.toFile()).resolves.toBeNull();
  });

  it('keeps both inputs across mode switches', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    await input.select(image());

    input.mode.value = 'upload';
    input.mode.value = 'draw';

    expect(sketch.hasContent.value).toBe(true);
    expect(input.upload.value?.name).toBe('cat.png');
  });

  it('clears the drawing without touching the upload', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    await input.select(image());

    input.clear();

    expect(sketch.hasContent.value).toBe(false);
    expect(input.upload.value?.name).toBe('cat.png');
  });

  it('removes the upload and its preview without touching the drawing', async () => {
    const { input, sketch } = setup();
    draw(sketch);
    await input.select(image());

    input.remove();

    expect(input.upload.value).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:preview-1');
    expect(sketch.hasContent.value).toBe(true);
  });

  it('replaces the previous file with a second one and revokes its preview', async () => {
    const { input } = setup();
    await input.select(image('first.png'));

    await input.select(image('second.webp', 'image/webp'));

    expect(input.upload.value?.name).toBe('second.webp');
    expect(input.upload.value?.previewUrl).toBe('blob:preview-2');
    expect(revoke.mock.calls).toEqual([['blob:preview-1']]);
  });

  it.each([
    ['a GIF', () => image('anim.gif', 'image/gif'), WRONG_TYPE],
    ['a text file', () => image('notes.txt', 'text/plain'), WRONG_TYPE],
    ['a file one byte over 5 MB', () => image('big.png', 'image/png', LIMIT_BYTES + 1), TOO_LARGE],
  ])('refuses %s and keeps the previous upload', async (_label, makeFile, copy) => {
    const { input } = setup();
    await input.select(image('kept.png'));
    decode.mockClear();

    await input.select(makeFile());

    expect(input.error.value).toBe(copy);
    expect(input.upload.value?.name).toBe('kept.png');
    expect(decode).not.toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (type) => {
    const { input } = setup();

    await input.select(image('pic', type));

    expect(input.upload.value?.file.type).toBe(type);
    expect(input.error.value).toBe('');
  });

  it('accepts a file of exactly 5 MB', async () => {
    const { input } = setup();

    await input.select(image('edge.png', 'image/png', LIMIT_BYTES));

    expect(input.upload.value?.name).toBe('edge.png');
  });

  it('shows the unreadable copy and keeps the previous upload when decoding fails', async () => {
    const { input } = setup();
    await input.select(image('kept.png'));
    decode.mockRejectedValueOnce(new Error('corrupt'));

    await input.select(image('broken.png'));

    expect(input.error.value).toBe(UNREADABLE);
    expect(input.upload.value?.name).toBe('kept.png');
    expect(input.isPreparing.value).toBe(false);
  });

  it('clears an earlier error on the next good pick', async () => {
    const { input } = setup();
    await input.select(image('anim.gif', 'image/gif'));

    await input.select(image());

    expect(input.error.value).toBe('');
  });

  it('clears the error on remove', async () => {
    const { input } = setup();
    await input.select(image('anim.gif', 'image/gif'));

    input.remove();

    expect(input.error.value).toBe('');
    expect(revoke).not.toHaveBeenCalled();
  });

  it('does not offer the old file while its replacement is being read', async () => {
    const { input } = setup();
    input.mode.value = 'upload';
    await input.select(image('old.png'));
    const slow = deferDecode();

    const pending = input.select(image('new.png'));

    expect(input.isPreparing.value).toBe(true);
    expect(input.hasInput.value).toBe(false);
    await expect(input.toFile()).resolves.toBeNull();

    slow.finish();
    await pending;
    expect(input.hasInput.value).toBe(true);
    expect(input.upload.value?.name).toBe('new.png');
  });

  it('keeps the later pick when an earlier decode finishes last', async () => {
    const { input } = setup();
    const slow = deferDecode();
    const first = input.select(image('first.png'));
    await input.select(image('second.png'));

    slow.finish();
    await first;

    expect(input.upload.value?.name).toBe('second.png');
    expect(urlCount).toBe(1);
  });

  it('ignores the failure of an overtaken decode and stays preparing', async () => {
    const { input } = setup();
    const stale = deferDecode();
    const current = deferDecode();
    const first = input.select(image('first.png'));
    const second = input.select(image('second.png'));

    stale.fail();
    await first;

    expect(input.error.value).toBe('');
    expect(input.isPreparing.value).toBe(true);
    current.finish();
    await second;
    expect(input.upload.value?.name).toBe('second.png');
  });

  it('drops a decode that finishes after removal', async () => {
    const { input } = setup();
    const slow = deferDecode();
    const pending = input.select(image());

    input.remove();
    expect(input.isPreparing.value).toBe(false);
    slow.finish();
    await pending;

    expect(input.upload.value).toBeNull();
    expect(urlCount).toBe(0);
  });

  it('revokes the preview when its scope is disposed', async () => {
    const { input, scope } = setup();
    await input.select(image());

    scope.stop();

    expect(revoke).toHaveBeenCalledWith('blob:preview-1');
    expect(input.upload.value).toBeNull();
  });
});
