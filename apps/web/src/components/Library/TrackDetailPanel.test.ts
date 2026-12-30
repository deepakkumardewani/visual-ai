import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { usePlayerStore } from '@/stores/player';

import TrackDetailPanel from './TrackDetailPanel.vue';
import { lyricSectionsOf, madeAgo, styleTagsOf } from './trackDetail';

vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.2, 0.4, 0.6]),
}));

const WaveformStub = {
  name: 'WaveformStrip',
  props: ['src', 'seed', 'progress', 'loaded'],
  emits: ['seek'],
  template: '<div data-testid="waveform" />',
};
const SheetStub = {
  name: 'TrackEditorSheet',
  props: ['asset'],
  emits: ['close'],
  template: '<div data-testid="editor-sheet" />',
};

let counter = 0;
function makeAsset(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  counter += 1;
  return {
    id: `asset-${counter}`,
    type: 'audio',
    feature: 'music',
    modelKey: 'unknown-model',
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

function mountPanel(asset: MediaAssetDto, queue?: MediaAssetDto[]) {
  return mount(TrackDetailPanel, {
    props: { asset, ...(queue ? { queue } : {}) },
    global: {
      stubs: { WaveformStrip: WaveformStub, TrackEditorSheet: SheetStub },
    },
    attachTo: document.body,
  });
}

const NOW = Date.parse('2026-06-10T12:00:00.000Z');
const HOUR = 3_600_000;

describe('styleTagsOf', () => {
  it('returns nothing for a missing prompt', () => {
    expect(styleTagsOf(undefined)).toEqual([]);
    expect(styleTagsOf('')).toEqual([]);
  });

  it('keeps short phrases split on commas and middots, trimmed', () => {
    expect(styleTagsOf('dreamy synth, slow · lo-fi,  ')).toEqual(['dreamy synth', 'slow', 'lo-fi']);
  });

  it('drops phrases longer than three words and caps at four tags', () => {
    expect(styleTagsOf('one two three four, a, b, c, d, e')).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('lyricSectionsOf', () => {
  it('is empty for missing or blank lyrics', () => {
    expect(lyricSectionsOf(undefined)).toEqual([]);
    expect(lyricSectionsOf('  \n ')).toEqual([]);
  });

  it('splits on bracketed labels and skips blank lines', () => {
    expect(lyricSectionsOf('[Verse 1]\nline a\n\nline b\n [Chorus] \nline c')).toEqual([
      { label: 'Verse 1', lines: ['line a', 'line b'] },
      { label: 'Chorus', lines: ['line c'] },
    ]);
  });

  it('puts text before any label in an unlabelled section', () => {
    expect(lyricSectionsOf('intro line\n[Verse]\nnext')).toEqual([
      { label: '', lines: ['intro line'] },
      { label: 'Verse', lines: ['next'] },
    ]);
  });

  it('drops labels that have no lines', () => {
    expect(lyricSectionsOf('[Verse]\n[Chorus]\nsing')).toEqual([
      { label: 'Chorus', lines: ['sing'] },
    ]);
  });
});

describe('madeAgo', () => {
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  it('is empty without a date', () => expect(madeAgo(undefined, NOW)).toBe(''));
  it('says just now under an hour', () =>
    expect(madeAgo(at(59 * 60_000), NOW)).toBe('made just now'));
  it('counts hours with singular and plural', () => {
    expect(madeAgo(at(HOUR), NOW)).toBe('made 1 hour ago');
    expect(madeAgo(at(4 * HOUR + 5), NOW)).toBe('made 4 hours ago');
  });
  it('says yesterday between 24 and 48 hours', () => {
    expect(madeAgo(at(24 * HOUR), NOW)).toBe('made yesterday');
    expect(madeAgo(at(47 * HOUR), NOW)).toBe('made yesterday');
  });
  it('falls back to a short date after two days', () => {
    const iso = at(48 * HOUR);
    const expected = new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    expect(madeAgo(iso, NOW)).toBe(`made ${expected}`);
  });
  it('defaults to the current clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      expect(madeAgo(new Date(NOW - 2 * HOUR).toISOString())).toBe('made 2 hours ago');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TrackDetailPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders the title, meta line, prompt quote and a decorative cover for music', () => {
    const wrapper = mountPanel(makeAsset({ title: 'Rain Loop', createdAt: undefined }));
    expect(wrapper.get('h3').text()).toBe('Rain Loop');
    expect(wrapper.text()).toContain('Music · unknown-model · 1:23');
    expect(wrapper.get('p.tw-border-l-2').text()).toBe('dreamy synth');
    const cover = wrapper.get('[data-testid="track-detail-cover"]');
    expect(cover.attributes('src')).toMatch(/^data:image\//);
    expect(cover.attributes('alt')).toBe('');
    expect(wrapper.find('[data-testid="track-detail-reuse"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Lyrics');
    expect(wrapper.find('[data-testid="track-detail-close-wide"]').exists()).toBe(false);
  });

  it('moves focus to the heading on mount and labels the section by it', () => {
    const asset = makeAsset();
    const wrapper = mountPanel(asset);
    expect(document.activeElement).toBe(wrapper.get('h3').element);
    expect(wrapper.get('section').attributes('aria-labelledby')).toBe(`track-detail-${asset.id}`);
    expect(wrapper.get('h3').attributes('id')).toBe(`track-detail-${asset.id}`);
  });

  describe('bringing the heading into view', () => {
    const DOUBLE_CLICK_WINDOW_MS = 350;
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;

    beforeEach(() => {
      vi.useFakeTimers();
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      Element.prototype.scrollIntoView = original;
    });

    it('holds the page still until a double-click on the row is ruled out', () => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      const wrapper = mountPanel(makeAsset());
      expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });

      vi.advanceTimersByTime(DOUBLE_CLICK_WINDOW_MS - 1);
      expect(scrollIntoView).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
        behavior: 'smooth',
        block: 'nearest',
      });
      expect(scrollIntoView.mock.contexts[0]).toBe(wrapper.get('h3').element);
    });

    it('jumps instead of gliding under reduced motion', () => {
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query.includes('reduce'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
          }) as unknown as MediaQueryList,
      );
      mountPanel(makeAsset());
      vi.advanceTimersByTime(DOUBLE_CLICK_WINDOW_MS);
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
        behavior: 'auto',
        block: 'nearest',
      });
    });

    it('never scrolls once a rename has closed the panel', () => {
      mountPanel(makeAsset()).unmount();
      vi.advanceTimersByTime(DOUBLE_CLICK_WINDOW_MS);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('never scrolls when the user has moved on to another control', () => {
      const wrapper = mountPanel(makeAsset());
      wrapper.get<HTMLElement>('[data-testid="track-detail-play"]').element.focus();
      vi.advanceTimersByTime(DOUBLE_CLICK_WINDOW_MS);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });

  it('omits the duration and prompt pieces when absent', () => {
    const wrapper = mountPanel(makeAsset({ durationSec: undefined, prompt: undefined }));
    expect(wrapper.text()).not.toContain('0:00');
    expect(wrapper.find('p.tw-border-l-2').exists()).toBe(false);
    expect(wrapper.find('[data-testid="track-detail-reuse"]').exists()).toBe(false);
    expect(wrapper.find('ul[aria-label="Style"]').exists()).toBe(false);
  });

  it('shows style tags under the waveform for non-songs', () => {
    const wrapper = mountPanel(makeAsset({ prompt: 'dreamy synth, slow' }));
    const tags = wrapper.findAll('ul[aria-label="Style"] li').map((li) => li.text());
    expect(tags).toEqual(['dreamy synth', 'slow']);
  });

  it('shows a song with tags, lyric sections and the Edit label', () => {
    const wrapper = mountPanel(
      makeAsset({
        feature: FeatureType.SONG,
        prompt: 'indie pop, warm',
        lyrics: '[Verse 1]\nfirst line\nsecond line\n[Chorus]\nhook',
      }),
    );
    expect(wrapper.findAll('ul[aria-label="Style"] li').map((li) => li.text())).toEqual([
      'indie pop',
      'warm',
    ]);
    expect(wrapper.findAll('h4').map((h) => h.text())).toEqual(['Verse 1', 'Chorus']);
    expect(wrapper.text()).toContain('first line');
    expect(wrapper.text()).toContain('hook');
    expect(wrapper.get('[data-testid="track-detail-edit"]').text()).toBe('Edit');
    expect(wrapper.find('p.tw-border-l-2').exists()).toBe(false);
    expect(wrapper.find('[data-testid="track-detail-reuse"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="track-detail-close-wide"]').exists()).toBe(true);
  });

  it('renders an unlabelled lyric section without a heading', () => {
    const wrapper = mountPanel(makeAsset({ feature: FeatureType.SONG, lyrics: 'just words' }));
    expect(wrapper.findAll('h4')).toHaveLength(0);
    expect(wrapper.text()).toContain('just words');
  });

  it.each([undefined, '   '])(
    'collapses the lyrics column for a song saved without lyrics (%j)',
    (lyrics) => {
      const wrapper = mountPanel(makeAsset({ feature: FeatureType.SONG, lyrics }));
      expect(wrapper.get('[data-testid="track-detail-no-lyrics"]').text()).toBe(
        'No lyrics were saved with this song.',
      );
      expect(wrapper.text()).not.toContain('instrumental');
      expect(wrapper.text()).not.toContain('Lyrics');
      expect(wrapper.get('section').classes()).toContain('md:tw-grid-cols-[12.5rem_minmax(0,1fr)]');
      // With no lyrics column, the title row's close is the only one and shows at every width.
      expect(wrapper.find('[data-testid="track-detail-close-wide"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="track-detail-close"]').classes()).not.toContain(
        'md:tw-hidden',
      );
    },
  );

  it('keeps the three-column layout and the corner close for a song with lyrics', () => {
    const wrapper = mountPanel(makeAsset({ feature: FeatureType.SONG, lyrics: '[Verse]\nline' }));
    expect(wrapper.get('section').classes()).toContain(
      'md:tw-grid-cols-[11.25rem_minmax(0,1fr)_minmax(0,0.95fr)]',
    );
    expect(wrapper.find('[data-testid="track-detail-no-lyrics"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="track-detail-close"]').classes()).toContain('md:tw-hidden');
  });

  it('never shows the no-lyrics line for music', () => {
    const wrapper = mountPanel(makeAsset({ lyrics: undefined }));
    expect(wrapper.find('[data-testid="track-detail-no-lyrics"]').exists()).toBe(false);
  });

  it('labels the edit button Trim and fade for music and speech', () => {
    expect(mountPanel(makeAsset()).get('[data-testid="track-detail-edit"]').text()).toBe(
      'Trim and fade',
    );
    expect(
      mountPanel(makeAsset({ feature: FeatureType.SPEECH }))
        .get('[data-testid="track-detail-edit"]')
        .text(),
    ).toBe('Trim and fade');
  });

  it('emits close from either close button', async () => {
    const wrapper = mountPanel(makeAsset({ feature: FeatureType.SONG, lyrics: 'la la' }));
    await wrapper.get('[data-testid="track-detail-close"]').trigger('click');
    await wrapper.get('[data-testid="track-detail-close-wide"]').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(2);
  });

  it('links Download to the file', () => {
    const asset = makeAsset();
    const link = mountPanel(asset).get('a[download]');
    expect(link.attributes('href')).toBe(asset.url);
    expect(link.attributes('rel')).toBe('noopener');
  });

  it('emits reuse with the asset', async () => {
    const asset = makeAsset();
    const wrapper = mountPanel(asset);
    await wrapper.get('[data-testid="track-detail-reuse"]').trigger('click');
    expect(wrapper.emitted('action')).toEqual([['reuse', asset]]);
  });

  it.each(['track-detail-more', 'track-detail-more-compact'])('emits more from %s', async (id) => {
    const asset = makeAsset();
    const wrapper = mountPanel(asset);
    const button = wrapper.get(`[data-testid="${id}"]`);
    await button.trigger('click');
    expect(wrapper.emitted('more')).toEqual([[asset, button.element]]);
    expect(button.attributes('aria-label')).toBe(`More actions for ${asset.title}`);
  });

  describe('playback', () => {
    it('plays the asset with only the audio items of the queue', async () => {
      const player = usePlayerStore();
      const play = vi.spyOn(player, 'play').mockResolvedValue(undefined as never);
      const asset = makeAsset();
      const other = makeAsset();
      const image = makeAsset({ type: 'image' });
      const wrapper = mountPanel(asset, [asset, image, other]);
      await wrapper.get('[data-testid="track-detail-play"]').trigger('click');
      expect(play).toHaveBeenCalledTimes(1);
      const [track, queue] = play.mock.calls[0];
      expect(track).toMatchObject({ id: asset.id, src: asset.url });
      expect(queue?.map((t) => t.id)).toEqual([asset.id, other.id]);
    });

    it('plays without a queue when none is given', async () => {
      const player = usePlayerStore();
      const play = vi.spyOn(player, 'play').mockResolvedValue(undefined as never);
      const wrapper = mountPanel(makeAsset());
      await wrapper.get('[data-testid="track-detail-play"]').trigger('click');
      expect(play.mock.calls[0][1]).toBeUndefined();
    });

    it('shows Pause and pauses when this asset is playing', async () => {
      const player = usePlayerStore();
      const asset = makeAsset();
      player.$patch({
        track: { id: asset.id, title: asset.title, src: asset.url, artist: '' },
        status: 'playing',
        currentTime: 20,
        duration: 80,
      } as never);
      const pause = vi.spyOn(player, 'pause').mockImplementation(() => undefined);
      const wrapper = mountPanel(asset);
      const button = wrapper.get('[data-testid="track-detail-play"]');
      expect(button.text()).toBe('Pause');
      expect(button.attributes('aria-label')).toBe(`Pause ${asset.title}`);
      const strip = wrapper.getComponent(WaveformStub);
      expect(strip.props('progress')).toBe(0.25);
      expect(strip.props('loaded')).toBe(true);
      await button.trigger('click');
      expect(pause).toHaveBeenCalledTimes(1);
    });

    it('shows Play for an asset that is not the current one', () => {
      const player = usePlayerStore();
      player.$patch({
        track: { id: 'other', title: 't', src: 's', artist: '' },
        status: 'playing',
      } as never);
      const wrapper = mountPanel(makeAsset());
      expect(wrapper.get('[data-testid="track-detail-play"]').text()).toBe('Play');
      expect(wrapper.getComponent(WaveformStub).props('loaded')).toBe(false);
      expect(wrapper.getComponent(WaveformStub).props('progress')).toBe(0);
    });

    it('seeks the player by ratio of the duration', () => {
      const player = usePlayerStore();
      player.$patch({ duration: 200 } as never);
      const seek = vi.spyOn(player, 'seek').mockImplementation(() => undefined);
      const wrapper = mountPanel(makeAsset());
      wrapper.getComponent(WaveformStub).vm.$emit('seek', 0.5);
      expect(seek).toHaveBeenCalledWith(100);
    });
  });

  describe('editor', () => {
    it('opens the sheet from the edit button and returns focus on close', async () => {
      const wrapper = mountPanel(makeAsset());
      expect(wrapper.find('[data-testid="editor-sheet"]').exists()).toBe(false);
      await wrapper.get('[data-testid="track-detail-edit"]').trigger('click');
      const sheet = wrapper.getComponent(SheetStub);
      expect(sheet.props('asset')).toEqual(wrapper.props('asset'));
      sheet.vm.$emit('close');
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="editor-sheet"]').exists()).toBe(false);
      expect(document.activeElement).toBe(wrapper.get('[data-testid="track-detail-edit"]').element);
    });

    it('lets the parent open it through the exposed openEditor', async () => {
      const wrapper = mountPanel(makeAsset());
      (wrapper.vm as unknown as { openEditor: () => void }).openEditor();
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="editor-sheet"]').exists()).toBe(true);
    });
  });
});
