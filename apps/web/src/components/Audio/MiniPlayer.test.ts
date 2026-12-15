import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MiniPlayer from '@/components/Audio/MiniPlayer.vue';
import miniPlayerSource from '@/components/Audio/MiniPlayer.vue?raw';
import { usePlayerStore, type PlayerTrack } from '@/stores/player';
import { artworkDataUrl, coverSeedOf } from '@/utils/coverArt';
import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';

const HEIGHT_VAR = '--mini-player-h';
const OFFSET_VAR = '--tw-player-offset';
const MEASURED_HEIGHT = 76;
const TRACK: PlayerTrack = { id: 't1', title: 'Night Drive', src: 'https://cdn.test/a.mp3' };

const playSpy = vi.fn(() => Promise.resolve());

class FakeAudio {
  preload = '';
  src = '';
  loop = false;
  volume = 1;
  muted = false;
  playbackRate = 1;
  paused = true;
  currentTime = 0;
  play = (...args: []) => {
    this.paused = false;
    return playSpy(...args);
  };
  pause = () => {
    this.paused = true;
  };
  load = vi.fn();
  removeAttribute = vi.fn();
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
}

let wrapper: VueWrapper | undefined;

function mountPlayer() {
  wrapper = mount(MiniPlayer, { attachTo: document.body });
  return wrapper;
}

const bar = () => document.querySelector('[data-testid="mini-player"]');
const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;

function press(target: Element, key: string, init: KeyboardEventInit = {}) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
}

describe('MiniPlayer', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    playSpy.mockClear();
    vi.stubGlobal('Audio', FakeAudio);
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.documentElement.style.removeProperty(HEIGHT_VAR);
    document.documentElement.style.removeProperty(OFFSET_VAR);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('renders nothing, never calls play and sets no height variable when no track is loaded', () => {
    mountPlayer();

    expect(bar()).toBeNull();
    expect(playSpy).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue(HEIGHT_VAR)).toBe('');
  });

  it('does not autoplay when mounted with a track already loaded', () => {
    const player = usePlayerStore();
    player.track = TRACK;
    player.status = 'paused';

    mountPlayer();

    expect(bar()).not.toBeNull();
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('shows the title, a labelled region and a slider-role scrubber', async () => {
    const player = usePlayerStore();
    player.track = TRACK;
    player.duration = 120;
    mountPlayer();

    expect(bar()!.getAttribute('role')).toBe('region');
    expect(bar()!.getAttribute('aria-label')).toBe('Audio player');
    expect(byId('mini-player-title').textContent?.trim()).toBe('Night Drive');
    const scrubber = byId('mini-player-scrubber') as HTMLInputElement;
    expect(scrubber.type).toBe('range');
    expect(scrubber.getAttribute('aria-label')).toBe('Seek');
    expect(scrubber.max).toBe('120');
    expect(byId('mini-player-close').getAttribute('aria-label')).toBe('Close player');
  });

  describe('matches the playing row', () => {
    const song = MEDIA_FIXTURE_TRACKS.find((fixture) => fixture.kind === 'song')!;
    const songTrack: PlayerTrack = {
      id: song.id,
      title: song.title,
      src: 'https://cdn.test/song.mp3',
      coverSeed: coverSeedOf(song),
      coverKind: song.kind,
    };

    it('shows the same song sleeve as the row cover (seed and kind)', () => {
      usePlayerStore().track = songTrack;
      mountPlayer();

      const src = byId('mini-player-cover').getAttribute('src');
      expect(src).toBe(artworkDataUrl(coverSeedOf(song), 'song'));
      expect(src).not.toBe(artworkDataUrl(coverSeedOf(song), 'music'));
    });

    it('titles the bar with the row title of the track it plays', async () => {
      const player = usePlayerStore();
      await player.play(songTrack, [songTrack]);
      mountPlayer();

      expect(byId('mini-player-title').textContent?.trim()).toBe(song.title);
    });

    it('shows a plain tile instead of a broken image when the track has no artwork', () => {
      usePlayerStore().track = TRACK;
      mountPlayer();

      const cover = byId('mini-player-cover');
      expect(cover.tagName).toBe('SPAN');
      expect(cover.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('publishes its measured height as the player offset while open and clears it on close', async () => {
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ height: MEASURED_HEIGHT } as DOMRect);
    const player = usePlayerStore();
    mountPlayer();
    player.track = TRACK;
    await flushPromises();

    const rootStyle = document.documentElement.style;
    expect(rootStyle.getPropertyValue(OFFSET_VAR)).toBe(`${MEASURED_HEIGHT}px`);
    expect(rootStyle.getPropertyValue(HEIGHT_VAR)).toBe(`${MEASURED_HEIGHT}px`);

    byId('mini-player-close').click();
    await wrapper!.vm.$nextTick();

    expect(rootStyle.getPropertyValue(OFFSET_VAR)).toBe('');
    expect(rootStyle.getPropertyValue(HEIGHT_VAR)).toBe('');
    rect.mockRestore();
  });

  it('clears --mini-player-h when unmounted while visible', () => {
    usePlayerStore().track = TRACK;
    mountPlayer();
    expect(document.documentElement.style.getPropertyValue(HEIGHT_VAR)).not.toBe('');

    wrapper!.unmount();
    wrapper = undefined;

    expect(document.documentElement.style.getPropertyValue(HEIGHT_VAR)).toBe('');
  });

  it('ends playback and hides the bar when Close is clicked', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    mountPlayer();

    byId('mini-player-close').click();
    await wrapper!.vm.$nextTick();

    expect(player.track).toBeNull();
    expect(player.status).toBe('idle');
    expect(bar()).toBeNull();
  });

  it('toggles playback from the play button', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    mountPlayer();
    expect(player.status).toBe('playing');

    byId('play-button').click();

    expect(player.status).toBe('paused');
  });

  it('seeks 5 seconds with the arrow keys and 1 second with Shift', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    player.duration = 100;
    player.currentTime = 20;
    mountPlayer();
    const region = bar()!;

    press(region, 'ArrowRight');
    expect(player.currentTime).toBe(25);
    press(region, 'ArrowLeft');
    expect(player.currentTime).toBe(20);
    press(region, 'ArrowRight', { shiftKey: true });
    expect(player.currentTime).toBe(21);
  });

  it('closes the player on Escape', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    mountPlayer();

    press(bar()!, 'Escape');
    await wrapper!.vm.$nextTick();

    expect(player.track).toBeNull();
    expect(bar()).toBeNull();
  });

  it('toggles on Space from the scrubber, but leaves Space on a button to the button', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    mountPlayer();

    press(byId('mini-player-scrubber'), ' ');
    expect(player.status).toBe('paused');

    press(byId('play-button'), ' ');
    expect(player.status).toBe('paused');
  });

  it('seeks when the scrubber input changes', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    player.duration = 60;
    mountPlayer();
    const scrubber = byId('mini-player-scrubber') as HTMLInputElement;

    scrubber.value = '30';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));

    expect(player.currentTime).toBe(30);
  });

  it('shows a single "Tap to play" affordance instead of the scrubber when the browser blocked playback', () => {
    const player = usePlayerStore();
    player.track = TRACK;
    player.status = 'blocked';
    mountPlayer();

    expect(byId('mini-player-blocked').textContent?.trim()).toBe('Browser blocked autoplay');
    expect(byId('play-button').getAttribute('aria-label')).toBe('Tap to play');
    const tapToPlay = Array.from(document.querySelectorAll('[data-testid="mini-player"] *')).filter(
      (el) =>
        el.textContent?.trim() === 'Tap to play' || el.getAttribute('aria-label') === 'Tap to play',
    );
    expect(tapToPlay).toHaveLength(1);
    expect(document.querySelector('[data-testid="mini-player-scrubber"]')).toBeNull();
  });

  it('names the play button by state and speaks the seek position as "elapsed of total"', async () => {
    const player = usePlayerStore();
    await player.play(TRACK);
    player.duration = 190;
    player.currentTime = 62;
    mountPlayer();
    await wrapper!.vm.$nextTick();

    expect(byId('play-button').getAttribute('aria-label')).toBe('Pause');
    expect(byId('mini-player-scrubber').getAttribute('aria-valuetext')).toBe('1:02 of 3:10');

    player.pause();
    await wrapper!.vm.$nextTick();
    expect(byId('play-button').getAttribute('aria-label')).toBe('Play');
  });

  it('falls back to an opacity-only slide under prefers-reduced-motion', () => {
    // jsdom does not evaluate media queries, so assert the reduced-motion classes are declared.
    expect(miniPlayerSource).toContain('motion-reduce:tw-transition-opacity');
    expect(miniPlayerSource).toContain('motion-reduce:tw-translate-y-0');
  });
});
