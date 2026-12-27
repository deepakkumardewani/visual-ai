import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import VideoResult from '@/components/Video/VideoResult.vue';
import { usePlayerStore } from '@/stores/player';

const TAKE: MediaAssetDto = {
  id: 'take-1',
  type: 'video',
  feature: 'video',
  modelKey: 'fake-video',
  title: 'Harbor at dawn',
  prompt: 'Boats at first light',
  url: 'https://cdn.test/harbor.mp4',
  posterUrl: 'https://cdn.test/harbor.jpg',
  durationSec: 65,
} as MediaAssetDto;

let wrapper: VueWrapper | undefined;
let play: MockInstance<() => Promise<void>>;
let pause: MockInstance<() => void>;

function mountResult(props: { asset?: MediaAssetDto; covered?: boolean } = {}) {
  const mounted = mount(VideoResult, {
    props: { asset: TAKE, ...props },
    attachTo: document.body,
    global: { stubs: { transition: false } },
  });
  wrapper = mounted;
  return mounted;
}

const video = () => wrapper!.get('video');
const playButton = () => wrapper!.find('[data-testid="video-play"]');

function playAudioTrack() {
  const player = usePlayerStore();
  player.track = { id: 'song-1', title: 'Night Drive', src: 'https://cdn.test/night.mp3' };
  player.status = 'playing';
  return player;
}

describe('VideoResult', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('resting on the poster', () => {
    it('shows the real poster and a play button without autoplaying', () => {
      mountResult();

      expect(wrapper!.get('img').attributes('src')).toBe('https://cdn.test/harbor.jpg');
      expect(wrapper!.get('img').attributes('alt')).toBe('Boats at first light');
      expect(video().attributes('poster')).toBe('https://cdn.test/harbor.jpg');
      expect(video().attributes('autoplay')).toBeUndefined();
      expect((video().element as HTMLVideoElement).controls).toBe(false);
      expect(playButton().attributes('aria-label')).toBe('Play Harbor at dawn');
      expect(wrapper!.text()).toContain('1:05');
      expect(play).not.toHaveBeenCalled();
    });

    it('describes the poster by title when there is no prompt', () => {
      mountResult({ asset: { ...TAKE, prompt: undefined } });

      expect(wrapper!.get('img').attributes('alt')).toBe('Harbor at dawn');
    });

    it('leaves out the poster image and length the take does not have', () => {
      mountResult({ asset: { ...TAKE, posterUrl: undefined, durationSec: undefined } });

      expect(wrapper!.find('img').exists()).toBe(false);
      expect(wrapper!.text()).not.toContain('Length');
      expect(playButton().exists()).toBe(true);
    });
  });

  describe('starting playback', () => {
    it('is busy while starting and ignores a second click', async () => {
      play.mockReturnValue(new Promise<void>(() => {}));
      mountResult();

      await playButton().trigger('click');
      await playButton().trigger('click');

      expect(playButton().attributes('aria-busy')).toBe('true');
      expect(play).toHaveBeenCalledTimes(1);
    });

    it('swaps the poster for focused native controls once playing', async () => {
      mountResult();
      await playButton().trigger('click');

      await video().trigger('playing');
      await flushPromises();

      // The poster cross-fades out, so it leaves a frame or two later.
      await vi.waitFor(() => expect(wrapper!.find('img').exists()).toBe(false));
      expect(playButton().exists()).toBe(false);
      expect((video().element as HTMLVideoElement).controls).toBe(true);
      expect(document.activeElement).toBe(video().element);
    });

    it('does not steal focus again when playback resumes', async () => {
      mountResult();
      await video().trigger('playing');
      await flushPromises();
      const elsewhere = document.body.appendChild(document.createElement('button'));
      elsewhere.focus();

      await video().trigger('playing');
      await flushPromises();

      expect(document.activeElement).toBe(elsewhere);
    });

    it('returns to the play button when the start is interrupted', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      play.mockRejectedValue(new DOMException('interrupted', 'AbortError'));
      mountResult();

      await playButton().trigger('click');
      await flushPromises();

      expect(play).toHaveBeenCalledTimes(1);
      expect(playButton().attributes('aria-busy')).toBeUndefined();
      expect(wrapper!.find('[role="alert"]').exists()).toBe(false);
    });

    it('says the video could not be loaded when the start hits a load error', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      play.mockRejectedValue(new DOMException('no source', 'NotSupportedError'));
      mountResult();
      Object.defineProperty(video().element, 'error', { value: { code: 4 } });

      await playButton().trigger('click');
      await flushPromises();

      expect(wrapper!.get('[role="alert"]').text()).toBe(
        'This video could not be loaded. Refresh the page or download it.',
      );
      expect(playButton().exists()).toBe(false);
    });

    it('says the video could not be loaded on a media error event', async () => {
      mountResult();

      await video().trigger('error');

      expect(wrapper!.find('[role="alert"]').exists()).toBe(true);
      expect(playButton().exists()).toBe(false);
    });
  });

  describe('never overlapping audio', () => {
    it('pauses the audio player when the video starts', async () => {
      const player = playAudioTrack();
      mountResult();

      await video().trigger('play');

      expect(player.status).toBe('paused');
    });

    it('pauses the video when audio starts playing', async () => {
      const player = usePlayerStore();
      mountResult();

      player.status = 'playing';
      await flushPromises();

      expect(pause).toHaveBeenCalledTimes(1);
    });

    it('leaves the video alone while audio is only loading or paused', async () => {
      const player = usePlayerStore();
      mountResult();

      player.status = 'loading';
      await flushPromises();
      player.status = 'paused';
      await flushPromises();

      expect(pause).not.toHaveBeenCalled();
    });
  });

  describe('covered by a job', () => {
    it('pauses and disables the video, and does not resume or re-pause when uncovered', async () => {
      mountResult({ covered: false });
      const inert = () => wrapper!.get('[data-testid="video-result"]').attributes('inert');
      // Vue may spell "not inert" as a missing attribute or as inert="false".
      expect([undefined, 'false']).toContain(inert());

      await wrapper!.setProps({ covered: true });
      expect(pause).toHaveBeenCalledTimes(1);
      expect([undefined, 'false']).not.toContain(inert());

      await wrapper!.setProps({ covered: false });
      expect([undefined, 'false']).toContain(inert());
      expect(pause).toHaveBeenCalledTimes(1);
      expect(play).not.toHaveBeenCalled();
    });
  });
});
