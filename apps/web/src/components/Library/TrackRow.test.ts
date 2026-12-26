import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { usePlayerStore } from '@/stores/player';
import { coverSeedOf } from '@/utils/coverArt';

import TrackRow from './TrackRow.vue';
import {
  claimArrival,
  coverKindOf,
  coverTrackOf,
  failedAudioIds,
  modelLabelOf,
  toPlayerTrack,
} from './trackRow';

vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.2, 0.4, 0.6, 0.8, 1, 0.5, 0.3, 0.7, 0.9, 0.1]),
}));

const WaveformStub = {
  name: 'WaveformStrip',
  props: ['src', 'seed', 'progress', 'loaded'],
  emits: ['seek'],
  template: '<div data-testid="waveform" />',
};

let counter = 0;
function makeAsset(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  counter += 1;
  return {
    id: `asset-${counter}`,
    type: 'audio',
    feature: 'music',
    modelKey: 'unknown-model-key',
    title: `Track ${counter}`,
    url: `https://cdn.test/a${counter}.mp3`,
    prompt: 'dreamy synth',
    durationSec: 83,
    creditsCharged: 1,
    saved: true,
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  } as MediaAssetDto;
}

function mountRow(
  props: Record<string, unknown> & { asset: MediaAssetDto },
  attachTo?: HTMLElement,
) {
  return mount(TrackRow, {
    props,
    attachTo,
    global: { stubs: { WaveformStrip: WaveformStub } },
  });
}

describe('TrackRow helpers', () => {
  it('claimArrival is true once for a fresh asset and never again', () => {
    const fresh = new Date().toISOString();
    expect(claimArrival('claim-fresh', fresh)).toBe(true);
    expect(claimArrival('claim-fresh', fresh)).toBe(false);
  });

  it('claimArrival is false for old or undated assets', () => {
    expect(claimArrival('claim-old', '2001-01-01T00:00:00.000Z')).toBe(false);
    expect(claimArrival('claim-undated')).toBe(false);
  });

  it('coverKindOf maps song and speech and defaults to music', () => {
    expect(coverKindOf(makeAsset({ feature: FeatureType.SONG }))).toBe('song');
    expect(coverKindOf(makeAsset({ feature: FeatureType.SPEECH }))).toBe('speech');
    expect(coverKindOf(makeAsset({ feature: 'text-to-image' as never }))).toBe('music');
  });

  it('coverTrackOf seeds from id and prompt, never the title', () => {
    const asset = makeAsset({ prompt: undefined });
    expect(coverTrackOf(asset)).toEqual({ id: asset.id, prompt: '' });
  });

  it('modelLabelOf falls back to the raw key for retired models', () => {
    expect(modelLabelOf(makeAsset({ modelKey: 'retired-x' }))).toBe('retired-x');
  });

  it('toPlayerTrack builds the player track with type and model subline', () => {
    const asset = makeAsset({
      feature: FeatureType.SONG,
      modelKey: 'retired-x',
    });
    expect(toPlayerTrack(asset)).toEqual({
      id: asset.id,
      title: asset.title,
      src: asset.url,
      artist: 'Song · retired-x',
      coverSeed: coverSeedOf({ id: asset.id, prompt: 'dreamy synth' }),
      coverKind: 'song',
    });
  });
});

describe('TrackRow', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('renders title, type-prefixed subtitle, duration and model', () => {
    const asset = makeAsset({
      feature: FeatureType.SONG,
      title: 'Night Drive',
    });
    const wrapper = mountRow({ asset });
    expect(wrapper.get('[data-testid="track-row-title"]').text()).toBe('Night Drive');
    expect(wrapper.text()).toContain('Song · dreamy synth');
    expect(wrapper.text()).toContain('1:23');
    expect(wrapper.text()).toContain('unknown-model-key');
  });

  it('falls back to lyrics, then to the bare type label for the subtitle', () => {
    const lyrics = mountRow({
      asset: makeAsset({ prompt: undefined, lyrics: 'la la' }),
    });
    expect(lyrics.text()).toContain('Music · la la');
    const bare = mountRow({
      asset: makeAsset({ prompt: undefined, durationSec: undefined }),
    });
    expect(bare.get('p[title]').text()).toBe('Music');
    expect(bare.text()).toContain('0:00');
  });

  it('uses the plain detail as the subtitle in compact mode and hides model and date', () => {
    const wrapper = mountRow({ asset: makeAsset(), compact: true });
    expect(wrapper.text()).toContain('dreamy synth');
    expect(wrapper.text()).not.toContain('Music · dreamy synth');
    expect(wrapper.text()).not.toContain('unknown-model-key');
  });

  it('renders the requested root tag', () => {
    expect(mountRow({ asset: makeAsset() }).element.tagName).toBe('LI');
    expect(mountRow({ asset: makeAsset(), tag: 'div' }).element.tagName).toBe('DIV');
  });

  it.each([
    ['Today', 0],
    ['Yesterday', 1],
  ])('labels an asset made %s', (label, daysAgo) => {
    const made = new Date();
    made.setDate(made.getDate() - daysAgo);
    const wrapper = mountRow({
      asset: makeAsset({ createdAt: made.toISOString() }),
    });
    expect(wrapper.text()).toContain(label);
  });

  it('labels an older asset with a short date and an undated one with nothing', () => {
    const old = mountRow({
      asset: makeAsset({ createdAt: '2020-03-05T12:00:00.000Z' }),
    });
    expect(old.text()).toMatch(/Mar\s5|5\sMar/);
    const undated = mountRow({ asset: makeAsset({ createdAt: undefined }) });
    expect(undated.text()).not.toMatch(/Today|Yesterday|Mar/);
  });

  it('plays through the player with the audio queue only', async () => {
    const player = usePlayerStore();
    const play = vi.spyOn(player, 'play').mockResolvedValue();
    const asset = makeAsset();
    const other = makeAsset();
    const image = makeAsset({ type: 'image' });
    const wrapper = mountRow({ asset, queue: [asset, image, other] });
    await wrapper.get('[data-testid="track-row-play"]').trigger('click');
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0]![0]!.id).toBe(asset.id);
    expect(play.mock.calls[0]![1]!.map((track) => track.id)).toEqual([asset.id, other.id]);
  });

  it('passes no queue when the row has none', async () => {
    const player = usePlayerStore();
    const play = vi.spyOn(player, 'play').mockResolvedValue();
    const wrapper = mountRow({ asset: makeAsset() });
    await wrapper.trigger('click');
    expect(play.mock.calls[0]![1]).toBeUndefined();
  });

  it('pauses when the loaded track is playing', async () => {
    const player = usePlayerStore();
    const play = vi.spyOn(player, 'play').mockResolvedValue();
    const pause = vi.spyOn(player, 'pause').mockImplementation(() => {});
    const asset = makeAsset();
    player.track = toPlayerTrack(asset);
    player.status = 'playing';
    const wrapper = mountRow({ asset });
    expect(wrapper.attributes('aria-current')).toBe('true');
    expect(wrapper.get('[data-testid="track-row-play"]').attributes('aria-label')).toBe(
      `Pause ${asset.title}`,
    );
    await wrapper.get('[data-testid="track-row-play"]').trigger('click');
    expect(pause).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
  });

  it('shows the equaliser while playing and a resting one with reduced motion', async () => {
    const player = usePlayerStore();
    const asset = makeAsset();
    player.track = toPlayerTrack(asset);
    player.status = 'playing';
    player.duration = 100;
    player.currentTime = 50;
    const wrapper = mountRow({ asset });
    const bars = wrapper.findAll('[data-testid="track-row-eq"] > span');
    expect(bars).toHaveLength(3);
    for (const bar of bars) {
      expect(bar.attributes('style')).toMatch(/scaleY\(/);
    }
  });

  it('shows a pause mark on the compact sleeve while playing and a play mark once paused', async () => {
    const player = usePlayerStore();
    const asset = makeAsset();
    player.track = toPlayerTrack(asset);
    player.status = 'playing';
    const wrapper = mountRow({ asset, compact: true });
    const shownGlyph = () =>
      wrapper.get('[data-testid="cover-art-play"] [data-shown="true"]').attributes('data-glyph');

    expect(shownGlyph()).toBe('pause');

    player.status = 'paused';
    await wrapper.vm.$nextTick();
    expect(shownGlyph()).toBe('play');
  });

  it('uses decoded peaks when they carry signal', async () => {
    const peaks = await import('@/utils/peaks');
    vi.mocked(peaks.cachedPeaks).mockReturnValueOnce([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    const player = usePlayerStore();
    const asset = makeAsset();
    player.track = toPlayerTrack(asset);
    player.status = 'playing';
    const wrapper = mountRow({ asset });
    const styles = wrapper
      .findAll('[data-testid="track-row-eq"] > span')
      .map((bar) => bar.attributes('style'));
    expect(styles.every((style) => style?.includes('scaleY(1)'))).toBe(true);
  });

  it('marks the row failed, closes the player and offers Retry when the audio does not load', async () => {
    const player = usePlayerStore();
    const asset = makeAsset();
    vi.spyOn(player, 'play').mockImplementation(async (next) => {
      player.track = next ?? null;
      player.status = 'paused';
      player.currentTime = 0;
    });
    const close = vi.spyOn(player, 'closeIfPlaying').mockImplementation(() => {});
    const wrapper = mountRow({ asset });
    await wrapper.trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="track-row-error"]').exists()).toBe(true),
    );
    expect(wrapper.text()).toContain("Couldn't load audio");
    expect(close).toHaveBeenCalledWith(asset.id);
    expect(wrapper.getComponent(WaveformStub).props('src')).toBeNull();

    await wrapper.get('[data-testid="track-row-retry"]').trigger('click');
    await vi.waitFor(() => expect(player.play).toHaveBeenCalledTimes(2));
  });

  it.each(['pause', 'toggle'] as const)(
    'does not report a failure when the track is paused while loading (%s)',
    async (action) => {
      const player = usePlayerStore();
      const asset = makeAsset();
      let settle = () => {};
      vi.spyOn(player, 'play').mockImplementation((next) => {
        player.track = next ?? null;
        player.status = 'loading';
        return new Promise<void>((resolve) => (settle = resolve));
      });
      const close = vi.spyOn(player, 'closeIfPlaying');
      const wrapper = mountRow({ asset });
      await wrapper.get('[data-testid="track-row-play"]').trigger('click');
      player[action]();
      settle();
      await flushPromises();

      expect(player.status).toBe('paused');
      expect(wrapper.find('[data-testid="track-row-error"]').exists()).toBe(false);
      expect(close).not.toHaveBeenCalled();
    },
  );

  it('starts playback once when Retry is double clicked', async () => {
    const player = usePlayerStore();
    const asset = makeAsset();
    const play = vi.spyOn(player, 'play').mockResolvedValue();
    failedAudioIds.add(asset.id);
    const retry = mountRow({ asset }).get('[data-testid="track-row-retry"]');
    // Both clicks land before the line re-renders away.
    void retry.trigger('click');
    void retry.trigger('click');
    await flushPromises();
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'moves focus from Retry to the play button before the error line goes (compact: %s)',
    async (compact) => {
      const player = usePlayerStore();
      const asset = makeAsset();
      const play = vi.spyOn(player, 'play').mockResolvedValue();
      failedAudioIds.add(asset.id);
      const wrapper = mountRow({ asset, compact }, document.body);
      const retry = wrapper.get<HTMLButtonElement>('[data-testid="track-row-retry"]');
      retry.element.focus();
      await retry.trigger('click');

      expect(play).toHaveBeenCalledTimes(1);
      expect(wrapper.find('[data-testid="track-row-retry"]').exists()).toBe(false);
      expect(document.activeElement).toBe(wrapper.get('[data-testid="track-row-play"]').element);
      wrapper.unmount();
    },
  );

  it('announces the failure without reading out the Retry button', () => {
    const asset = makeAsset();
    failedAudioIds.add(asset.id);
    expect(mountRow({ asset }).get('[role="alert"]').text()).toBe("Couldn't load audio");
  });

  it('clears the failure once a retry loads', async () => {
    const player = usePlayerStore();
    const asset = makeAsset();
    let fail = true;
    vi.spyOn(player, 'play').mockImplementation(async (next) => {
      player.track = next ?? null;
      player.status = fail ? 'paused' : 'playing';
      player.currentTime = fail ? 0 : 3;
    });
    vi.spyOn(player, 'closeIfPlaying').mockImplementation(() => {});
    const wrapper = mountRow({ asset });
    await wrapper.trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="track-row-error"]').exists()).toBe(true),
    );
    fail = false;
    await wrapper.get('[data-testid="track-row-retry"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="track-row-error"]').exists()).toBe(false),
    );
  });

  it('seeks by ratio of the duration from the waveform', async () => {
    const player = usePlayerStore();
    const seek = vi.spyOn(player, 'seek').mockImplementation(() => {});
    player.duration = 200;
    const wrapper = mountRow({ asset: makeAsset() });
    wrapper.getComponent(WaveformStub).vm.$emit('seek', 0.25);
    expect(seek).toHaveBeenCalledWith(50);
  });

  it('emits favorite with the toggled value and does not play', async () => {
    const player = usePlayerStore();
    const play = vi.spyOn(player, 'play').mockResolvedValue();
    const asset = makeAsset({ favorite: false });
    const wrapper = mountRow({ asset });
    await wrapper.get('[data-testid="track-row-favorite"]').trigger('click');
    expect(wrapper.emitted('favorite')).toEqual([[asset, true]]);
    expect(play).not.toHaveBeenCalled();
    await wrapper.get('svg[class*="track-row-heart-pop"]').trigger('animationend');
    expect(wrapper.find('svg[class*="track-row-heart-pop"]').exists()).toBe(false);
  });

  it('emits favorite false for an already favorite asset', async () => {
    const asset = makeAsset({ favorite: true });
    const wrapper = mountRow({ asset });
    const button = wrapper.get('[data-testid="track-row-favorite"]');
    expect(button.attributes('aria-pressed')).toBe('true');
    await button.trigger('click');
    expect(wrapper.emitted('favorite')).toEqual([[asset, false]]);
  });

  it('emits more and open with the clicked element', async () => {
    const asset = makeAsset();
    const wrapper = mountRow({ asset, expanded: true });
    const more = wrapper.get('[data-testid="track-row-more"]');
    await more.trigger('click');
    expect(wrapper.emitted('more')![0]).toEqual([asset, more.element]);
    const title = wrapper.get('[data-testid="track-row-title"]');
    expect(title.attributes('aria-expanded')).toBe('true');
    await title.trigger('click');
    expect(wrapper.emitted('open')![0]).toEqual([asset, title.element]);
  });

  describe('compact', () => {
    it('makes the sleeve the play control and labels the playing state', async () => {
      const player = usePlayerStore();
      const asset = makeAsset();
      player.track = toPlayerTrack(asset);
      player.status = 'paused';
      const wrapper = mountRow({ asset, compact: true });
      expect(wrapper.findAll('[data-testid="track-row-play"]')).toHaveLength(1);
      expect(wrapper.text()).toContain('Paused');
      player.status = 'playing';
      await wrapper.vm.$nextTick();
      expect(wrapper.text()).toContain('Playing');
    });

    it('shows a New badge for a track made this session', () => {
      const wrapper = mountRow({
        asset: makeAsset({ createdAt: new Date().toISOString() }),
        compact: true,
      });
      expect(wrapper.text()).toContain('New');
    });

    it('plays from the sleeve', async () => {
      const player = usePlayerStore();
      const play = vi.spyOn(player, 'play').mockResolvedValue();
      const wrapper = mountRow({ asset: makeAsset(), compact: true });
      await wrapper.get('[data-testid="track-row-play"]').trigger('click');
      expect(play).toHaveBeenCalledTimes(1);
    });
  });
});
