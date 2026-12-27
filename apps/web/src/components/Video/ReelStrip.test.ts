import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import { renderedAssetIds } from '@/components/Library/trackRow';
import ReelStrip from '@/components/Video/ReelStrip.vue';

/** Far past and far future, so "made this session" never depends on the clock. */
const OLD = '2000-01-01T00:00:00.000Z';
const FRESH = '2999-01-01T00:00:00.000Z';

function take(id: string, overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  return {
    id,
    type: 'video',
    feature: 'video',
    modelKey: 'fake-video',
    title: `Take ${id}`,
    url: `https://cdn.test/${id}.mp4`,
    posterUrl: `https://cdn.test/${id}.jpg`,
    width: 1280,
    height: 720,
    durationSec: 65,
    createdAt: OLD,
    saved: true,
    ...overrides,
  } as MediaAssetDto;
}

let wrapper: VueWrapper | undefined;

function mountReel(assets: MediaAssetDto[], selectedId?: string) {
  const mounted = mount(ReelStrip, { props: { assets, selectedId } });
  wrapper = mounted;
  return mounted;
}

const cards = () => wrapper!.findAll('[data-testid="reel-card"]');
const pickButton = (index: number) => cards()[index]!.get('button[aria-pressed]');

describe('ReelStrip', () => {
  beforeEach(() => {
    renderedAssetIds.clear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it('renders an empty, labelled list when there are no takes', () => {
    mountReel([]);

    expect(wrapper!.get('[data-testid="reel-strip"]').attributes('aria-label')).toBe('Your videos');
    expect(cards()).toHaveLength(0);
  });

  it('shows each take with its title, model, resolution and length', () => {
    mountReel([take('a'), take('b')]);

    expect(cards()).toHaveLength(2);
    expect(cards()[0]!.text()).toContain('Take a');
    expect(cards()[0]!.text()).toContain('fake-video · 720p');
    expect(cards()[0]!.text()).toContain('1:05');
    expect(cards()[1]!.attributes('data-asset-id')).toBe('b');
  });

  it('omits length and resolution the take does not record', () => {
    mountReel([take('a', { durationSec: undefined, width: undefined, height: undefined })]);

    expect(cards()[0]!.text()).not.toMatch(/\d:\d\d/);
    expect(cards()[0]!.text()).not.toContain('·');
    expect(cards()[0]!.text()).toContain('fake-video');
  });

  it('marks only the staged take as pressed and "On stage"', () => {
    mountReel([take('a'), take('b')], 'b');

    expect(pickButton(0).attributes('aria-pressed')).toBe('false');
    expect(pickButton(1).attributes('aria-pressed')).toBe('true');
    expect(cards()[0]!.find('[data-testid="reel-on-stage"]').exists()).toBe(false);
    expect(cards()[1]!.get('[data-testid="reel-on-stage"]').text()).toBe('On stage');
  });

  it('moves the staged marker when the selection changes', async () => {
    mountReel([take('a'), take('b')], 'a');

    await wrapper!.setProps({ selectedId: 'b' });

    expect(pickButton(0).attributes('aria-pressed')).toBe('false');
    expect(pickButton(1).attributes('aria-pressed')).toBe('true');
  });

  it('uses the real poster, thumbnailed for Cloudinary, and never a video', () => {
    mountReel([take('a', { posterUrl: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg' })]);

    expect(cards()[0]!.get('img').attributes('src')).toBe(
      'https://res.cloudinary.com/demo/image/upload/q_auto,f_auto,w_400,c_limit/v1/a.jpg',
    );
    expect(wrapper!.find('video').exists()).toBe(false);
  });

  it('loads the first eight posters eagerly and the rest lazily', () => {
    mountReel(Array.from({ length: 9 }, (_, index) => take(`t${index}`)));

    expect(cards()[7]!.get('img').attributes('loading')).toBe('eager');
    expect(cards()[8]!.get('img').attributes('loading')).toBe('lazy');
  });

  it('emits select with the picked take', async () => {
    const second = take('b');
    mountReel([take('a'), second]);

    expect(pickButton(1).attributes('aria-label')).toBe('Put Take b on stage');
    await pickButton(1).trigger('click');

    expect(wrapper!.emitted('select')).toEqual([[second]]);
  });

  it('emits more with the take and its anchor without selecting it', async () => {
    const only = take('a');
    mountReel([only]);
    const more = cards()[0]!.get('[data-testid="reel-more"]');

    await more.trigger('click');

    expect(more.attributes('aria-label')).toBe('More actions for Take a');
    expect(wrapper!.emitted('more')).toEqual([[only, more.element]]);
    expect(wrapper!.emitted('select')).toBeUndefined();
  });

  it('offers no menu for a take the server never stored', () => {
    mountReel([take('a', { saved: false }), take('b')]);

    expect(cards()[0]!.find('[data-testid="reel-more"]').exists()).toBe(false);
    expect(cards()[1]!.find('[data-testid="reel-more"]').exists()).toBe(true);
  });

  describe('arrival', () => {
    const isMarkedNew = () =>
      cards()[0]!.classes().includes('reel-card-arrive') && cards()[0]!.text().includes('New');

    it('marks a take made this session as New and keeps it through re-renders', async () => {
      mountReel([take('a', { createdAt: FRESH })]);
      expect(isMarkedNew()).toBe(true);

      await wrapper!.setProps({ selectedId: 'a' });

      expect(isMarkedNew()).toBe(true);
    });

    it('does not replay the arrival after a remount', () => {
      mountReel([take('a', { createdAt: FRESH })]).unmount();

      mountReel([take('a', { createdAt: FRESH })]);

      expect(cards()[0]!.classes()).not.toContain('reel-card-arrive');
      expect(cards()[0]!.text()).not.toContain('New');
    });

    it('does not mark an older take', () => {
      mountReel([take('a')]);

      expect(cards()[0]!.classes()).not.toContain('reel-card-arrive');
      expect(cards()[0]!.text()).not.toContain('New');
    });
  });
});
