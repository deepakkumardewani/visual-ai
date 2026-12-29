import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, type EffectScope, effectScope, markRaw, nextTick } from 'vue';

import SketchUpload from '@/components/Tools/SketchUpload.vue';
import { useSketchInput } from '@/composables/useSketchInput';
import { downscaleImage } from '@/utils/downscaleImage';

vi.mock('@/utils/downscaleImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/downscaleImage')>()),
  downscaleImage: vi.fn(),
}));

const FIVE_MB_AND_ONE_BYTE = 5 * 1024 * 1024 + 1;
const NO_CHARGE = 'No credits were used.';

let wrapper: VueWrapper | undefined;
let scope: EffectScope;

beforeEach(() => {
  vi.mocked(downscaleImage).mockImplementation((file) => Promise.resolve(file as File));
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  scope = effectScope();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  scope.stop();
  vi.restoreAllMocks();
  vi.mocked(downscaleImage).mockReset();
});

function imageFile(name = 'cat.png', type = 'image/png', size = 2048) {
  return new File([new Uint8Array(size)], name, { type });
}

function mountUpload() {
  const sketch: Parameters<typeof useSketchInput>[0] = {
    hasContent: computed(() => false),
    toFile: vi.fn(),
    clear: vi.fn(),
  };
  const input = scope.run(() => useSketchInput(sketch))!;
  // markRaw keeps the refs wrapped, as they are when a page passes the composable's result.
  const w = mount(SketchUpload, { props: { input: markRaw(input) }, attachTo: document.body });
  wrapper = w;
  return { w, input };
}

async function uploaded(name = 'cat.png') {
  const mounted = mountUpload();
  await mounted.input.select(imageFile(name));
  await nextTick();
  return mounted;
}

const byId = (w: VueWrapper, id: string) => w.find(`[data-testid="${id}"]`);
const fileField = (w: VueWrapper) => byId(w, 'sketch-upload-input').element as HTMLInputElement;
const dropSurface = (w: VueWrapper) => byId(w, 'sketch-upload');
const actionButton = (w: VueWrapper) =>
  byId(w, 'sketch-upload-error')
    .findAll('button')
    .filter((button) => button.text() === 'Dismiss');

async function pick(w: VueWrapper, files: File[]) {
  Object.defineProperty(fileField(w), 'files', { value: files, configurable: true });
  await byId(w, 'sketch-upload-input').trigger('change');
  await flushPromises();
}

async function drag(element: Element, type: string, files?: File[]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: files ? { files } : null });
  element.dispatchEvent(event);
  await flushPromises();
  return event;
}

describe('SketchUpload empty stage', () => {
  it('offers a drop area with its limits and no chip or error', () => {
    const { w } = mountUpload();

    expect(w.text()).toContain('Drop a sketch');
    expect(w.text()).toContain('JPG, PNG or WEBP, up to 5 MB');
    expect(fileField(w).accept).toBe('image/jpeg,image/png,image/webp');
    expect(byId(w, 'sketch-file-chip').exists()).toBe(false);
    expect(byId(w, 'sketch-upload-error').exists()).toBe(false);
  });

  it('shows the picked image on the paper with its name and size', async () => {
    const { w } = mountUpload();

    await pick(w, [imageFile('cat.png')]);

    const preview = byId(w, 'sketch-upload-preview');
    expect(preview.attributes('src')).toBe('blob:preview');
    expect(preview.attributes('alt')).toBe('Your sketch: cat.png');
    const chip = byId(w, 'sketch-file-chip').findAll('span');
    expect(chip.map((part) => part.text())).toEqual(['cat.png', '2 KB']);
  });

  it('clears the file field after a pick so the same file can be picked again', async () => {
    const { w } = mountUpload();
    const field = fileField(w);
    const written: string[] = [];
    Object.defineProperty(field, 'value', {
      get: () => 'C:\\fakepath\\cat.png',
      set: (next: string) => written.push(next),
      configurable: true,
    });

    await pick(w, [imageFile()]);

    expect(written).toEqual(['']);
  });

  it('does nothing when the picker is closed without a file', async () => {
    const { w } = mountUpload();

    await pick(w, []);

    expect(downscaleImage).not.toHaveBeenCalled();
    expect(byId(w, 'sketch-upload').exists()).toBe(true);
  });

  it('highlights while a file is dragged over, and stops when it leaves', async () => {
    const { w } = mountUpload();

    const over = await drag(dropSurface(w).element, 'dragover');
    expect(over.defaultPrevented).toBe(true);
    expect(dropSurface(w).attributes('data-dragging')).toBe('true');

    await drag(dropSurface(w).element, 'dragleave');
    expect(dropSurface(w).attributes('data-dragging')).toBeUndefined();
  });

  it('takes a dropped file', async () => {
    const { w } = mountUpload();
    await drag(dropSurface(w).element, 'dragover');

    const drop = await drag(dropSurface(w).element, 'drop', [imageFile('dog.png')]);

    expect(drop.defaultPrevented).toBe(true);
    expect(byId(w, 'sketch-upload-preview').attributes('alt')).toBe('Your sketch: dog.png');
  });

  it('ignores a drop that carries no files', async () => {
    const { w } = mountUpload();

    await drag(dropSurface(w).element, 'drop');

    expect(downscaleImage).not.toHaveBeenCalled();
    expect(byId(w, 'sketch-upload-preview').exists()).toBe(false);
  });
});

describe('SketchUpload with an image', () => {
  const stage = (w: VueWrapper) => byId(w, 'sketch-upload-preview').element.parentElement!;
  const highlight = (w: VueWrapper) => stage(w).querySelector('span')!.className;

  it('highlights the paper while a replacement is dragged over it', async () => {
    const { w } = await uploaded();

    await drag(stage(w), 'dragover');
    expect(highlight(w)).toContain('tw-opacity-100');

    await drag(stage(w), 'dragleave');
    expect(highlight(w)).toContain('tw-opacity-0');
  });

  it('replaces the image with a dropped one', async () => {
    const { w } = await uploaded('cat.png');

    await drag(stage(w), 'drop', [imageFile('dog.png')]);

    expect(byId(w, 'sketch-upload-preview').attributes('alt')).toBe('Your sketch: dog.png');
  });

  it('shows the reading progress and hides the old file chip while replacing', async () => {
    const { w } = await uploaded('cat.png');
    let finish: (file: File) => void = () => {};
    vi.mocked(downscaleImage).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const next = imageFile('dog.png', 'image/png', 1024 * 1024);

    await drag(stage(w), 'drop', [next]);

    expect(byId(w, 'tool-uploading').text()).toContain('Uploading dog.png');
    expect(byId(w, 'tool-uploading').text()).toContain('1 MB of 5 MB max');
    expect(byId(w, 'sketch-file-chip').exists()).toBe(false);

    finish(next);
    await flushPromises();
    expect(byId(w, 'tool-uploading').exists()).toBe(false);
    expect(byId(w, 'sketch-file-chip').text()).toContain('dog.png');
  });

  it('shows no progress card for a read it did not start', async () => {
    const { w, input } = mountUpload();

    input.isPreparing.value = true;
    await nextTick();

    expect(byId(w, 'tool-uploading').exists()).toBe(false);
    expect(byId(w, 'sketch-upload-pick').attributes('disabled')).toBeDefined();
  });

  it('removes the image and returns to the drop area', async () => {
    const { w } = await uploaded();

    await byId(w, 'sketch-upload-remove').trigger('click');

    expect(byId(w, 'sketch-upload-preview').exists()).toBe(false);
    expect(byId(w, 'sketch-file-chip').exists()).toBe(false);
    expect(byId(w, 'sketch-upload').exists()).toBe(true);
  });
});

describe('SketchUpload focus', () => {
  const press = async (button: Element) => {
    (button as HTMLElement).focus();
    expect(document.activeElement).toBe(button);
    (button as HTMLElement).click();
    await flushPromises();
  };

  it('moves to the file button when the image is removed', async () => {
    const { w } = await uploaded();

    await press(byId(w, 'sketch-upload-remove').element);

    expect(document.activeElement).toBe(byId(w, 'sketch-upload-pick').element);
  });

  it('stays on the stage once a file is chosen', async () => {
    const { w } = mountUpload();
    (byId(w, 'sketch-upload-pick').element as HTMLElement).focus();

    await pick(w, [imageFile()]);

    expect(document.activeElement).toBe(byId(w, 'sketch-upload-stage').element);
  });

  it('returns to the file button when the chosen file cannot be read', async () => {
    vi.mocked(downscaleImage).mockRejectedValue(new Error('decode failed'));
    const { w } = mountUpload();
    (byId(w, 'sketch-upload-pick').element as HTMLElement).focus();

    await pick(w, [imageFile()]);

    expect(document.activeElement).toBe(byId(w, 'sketch-upload-pick').element);
  });

  it('stays on the stage when a refusal is dismissed over an earlier image', async () => {
    const { w } = await uploaded();
    await drag(byId(w, 'sketch-upload-preview').element, 'drop', [imageFile('a.gif', 'image/gif')]);

    await press(actionButton(w)[0].element);

    expect(document.activeElement).toBe(byId(w, 'sketch-upload-stage').element);
  });

  it('is left alone when it is outside the upload', async () => {
    const { input } = await uploaded();

    input.remove();
    await flushPromises();

    expect(document.activeElement).toBe(document.body);
  });
});

describe('SketchUpload refusals', () => {
  it.each([
    ['a GIF', imageFile('a.gif', 'image/gif'), 'Choose a JPG, PNG or WEBP image.'],
    [
      'a file over 5 MB',
      imageFile('big.png', 'image/png', FIVE_MB_AND_ONE_BYTE),
      'Image must be 5 MB or smaller.',
    ],
  ])('refuses %s and says why, with nothing to dismiss', async (_label, file, message) => {
    const { w } = mountUpload();

    await pick(w, [file]);

    const card = byId(w, 'sketch-upload-error');
    expect(card.text()).toContain("This file can't be used");
    expect(card.text()).toContain(message);
    expect(card.text()).toContain(NO_CHARGE);
    expect(card.findAll('button')).toHaveLength(0);
    expect(byId(w, 'sketch-upload-preview').exists()).toBe(false);
  });

  it('says it could not read a damaged image', async () => {
    vi.mocked(downscaleImage).mockRejectedValue(new Error('decode failed'));
    const { w } = mountUpload();

    await pick(w, [imageFile()]);

    const card = byId(w, 'sketch-upload-error');
    expect(card.text()).toContain("Couldn't read this image");
    expect(card.text()).toContain('The file may be damaged. Try another one.');
    expect(byId(w, 'tool-uploading').exists()).toBe(false);
  });

  it('can be dismissed over an earlier upload, which stays', async () => {
    const { w } = await uploaded('cat.png');
    await drag(byId(w, 'sketch-upload-preview').element, 'drop', [imageFile('a.gif', 'image/gif')]);
    expect(actionButton(w)).toHaveLength(1);

    await actionButton(w)[0].trigger('click');

    expect(byId(w, 'sketch-upload-error').exists()).toBe(false);
    expect(byId(w, 'sketch-upload-preview').attributes('alt')).toBe('Your sketch: cat.png');
  });
});
