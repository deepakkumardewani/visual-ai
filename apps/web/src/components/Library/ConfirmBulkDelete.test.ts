import type { MediaAssetDto } from '@visual-ai/shared';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import ConfirmBulkDelete from './ConfirmBulkDelete.vue';

let counter = 0;
function makeAsset(type: MediaAssetDto['type'], overrides: Partial<MediaAssetDto> = {}) {
  counter += 1;
  return {
    id: `asset-${counter}`,
    type,
    feature: 'music',
    modelKey: 'm',
    title: `Item ${counter}`,
    url: `https://cdn.test/a${counter}`,
    prompt: 'synth',
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  } as MediaAssetDto;
}

let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

function mountDialog(assets: MediaAssetDto[], props: Record<string, unknown> = {}) {
  const mounted = mount(ConfirmBulkDelete, {
    props: { open: true, assets, isDeleting: false, ...props },
    global: { stubs: { teleport: true, CoverArt: true, SafeImage: true } },
  });
  wrapper = mounted;
  return mounted;
}

const heading = (mounted: VueWrapper) => mounted.get('h2').text();
const body = (mounted: VueWrapper) =>
  mounted.get('#library-bulk-delete-desc').text().replace(/\s+/g, ' ');
const keep = (mounted: VueWrapper) => mounted.get('[data-testid="library-bulk-delete-keep"]');
const confirm = (mounted: VueWrapper) => mounted.get('[data-testid="library-bulk-delete-confirm"]');

describe('ConfirmBulkDelete', () => {
  it('speaks of one item in the singular', () => {
    const mounted = mountDialog([makeAsset('audio')]);

    expect(heading(mounted)).toBe('Delete 1 item?');
    expect(body(mounted)).toContain('1 track will be removed from your library for good.');
    expect(keep(mounted).text()).toBe('Keep it');
    expect(confirm(mounted).text()).toBe('Delete 1');
  });

  it.each([
    [['audio', 'audio'] as const, '2 tracks will be removed'],
    [['image', 'video'] as const, '1 image and 1 video will be removed'],
    [
      ['audio', 'image', 'image', 'video'] as const,
      '1 track, 2 images and 1 video will be removed',
    ],
  ])('names what %j is made of', (types, text) => {
    const mounted = mountDialog(types.map((type) => makeAsset(type)));

    expect(heading(mounted)).toBe(`Delete ${types.length} items?`);
    expect(body(mounted)).toContain(text);
    expect(keep(mounted).text()).toBe('Keep them');
    expect(confirm(mounted).text()).toBe(`Delete ${types.length}`);
  });

  it('is an alert dialog labelled by its heading and description', () => {
    const dialog = mountDialog([makeAsset('image')]).get('[role="alertdialog"]');

    expect(dialog.attributes('aria-labelledby')).toBe('library-bulk-delete-title');
    expect(dialog.attributes('aria-describedby')).toBe('library-bulk-delete-desc');
  });

  it('previews at most four items, using the poster for a video', () => {
    const mounted = mountDialog([
      makeAsset('video', { posterUrl: 'https://cdn.test/poster.jpg' }),
      makeAsset('image', { url: 'https://cdn.test/pic.png' }),
      makeAsset('audio'),
      makeAsset('audio'),
      makeAsset('audio'),
    ]);

    const images = mounted.findAllComponents({ name: 'SafeImage' });
    expect(images.map((image) => image.props('src'))).toEqual([
      'https://cdn.test/poster.jpg',
      'https://cdn.test/pic.png',
    ]);
    expect(mounted.findAllComponents({ name: 'CoverArt' })).toHaveLength(2);
  });

  it('keeps the count and make-up while closing, after the selection is emptied', async () => {
    const mounted = mountDialog([makeAsset('audio'), makeAsset('image')]);

    await mounted.setProps({ open: false, assets: [] });
    await mounted.setProps({ assets: [makeAsset('video')] });

    expect(mounted.find('h2').exists()).toBe(false);
    await mounted.setProps({ open: true });
    expect(heading(mounted)).toBe('Delete 1 item?');
    expect(body(mounted)).toContain('1 video');
  });

  it('does not follow selection changes while open', async () => {
    const mounted = mountDialog([makeAsset('audio'), makeAsset('image')]);

    await mounted.setProps({ assets: [] });

    expect(heading(mounted)).toBe('Delete 2 items?');
  });

  it('emits close from keep and from Escape, and confirm with the click', async () => {
    const mounted = mountDialog([makeAsset('audio')]);

    await keep(mounted).trigger('click');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await confirm(mounted).trigger('click');

    expect(mounted.emitted('close')).toHaveLength(2);
    expect(mounted.emitted('confirm')?.[0]?.[0]).toBeInstanceOf(Event);
  });

  it('locks both buttons and says so while deleting', () => {
    const mounted = mountDialog([makeAsset('audio')], { isDeleting: true });

    expect(keep(mounted).attributes('disabled')).toBeDefined();
    expect(confirm(mounted).attributes('disabled')).toBeDefined();
    expect(confirm(mounted).text()).toBe('Deleting…');
  });
});
