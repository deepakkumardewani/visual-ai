import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';

vi.mock('@/composables/useFetch', () => ({ useFetch: vi.fn() }));

import VideoComposer from '@/components/Video/VideoComposer.vue';
import VideoSettings from '@/components/Video/VideoSettings.vue';

import { useFetch } from '@/composables/useFetch';
import { type UploadedFile, useToolVideoUpload } from '@/composables/useToolVideoUpload';

function mountComposer({
  image = null,
  audio = null,
  ...overrides
}: Partial<{
  modelKey: string;
  prompt: string;
  audio: UploadedFile | null;
  image: UploadedFile | null;
  notice: string;
  disabledReason: string;
}> = {}) {
  const updates: Record<string, unknown[]> = {};
  const track = (name: string) => (value: unknown) => (updates[name] ??= []).push(value);
  const wrapper = mount(VideoComposer, {
    props: {
      modelKey: 'P_VIDEO',
      prompt: '',
      durationSec: 5,
      resolution: '720p',
      imageUpload: useToolVideoUpload('video-image', ref(image)),
      audioUpload: useToolVideoUpload('video-audio', ref(audio)),
      'onUpdate:prompt': track('prompt'),
      'onUpdate:durationSec': track('durationSec'),
      'onUpdate:resolution': track('resolution'),
      ...overrides,
    } as never,
  });
  return { wrapper, updates };
}

describe('VideoComposer', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('labels the prompt field and shows the live counter', () => {
    const { wrapper } = mountComposer({ prompt: 'a fox' });
    const textarea = wrapper.get('[data-testid="video-prompt"]');
    expect(wrapper.get('label[for="video-prompt"]').text()).toBe('Describe the scene');
    expect(textarea.attributes('id')).toBe('video-prompt');
    expect(wrapper.text()).toContain('5 / ');
  });

  it('emits prompt updates as the user types', async () => {
    const { wrapper, updates } = mountComposer();
    await wrapper.get('[data-testid="video-prompt"]').setValue('a red kite');
    expect(updates.prompt).toEqual(['a red kite']);
  });

  it('always offers the start image input and passes audio-driven to settings', () => {
    const { wrapper } = mountComposer();
    expect(wrapper.find('[data-testid="video-image"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="video-settings"]').exists()).toBe(true);
  });

  it('shows the audio input only for a model that accepts audio', () => {
    const withAudio = mountComposer({ modelKey: 'P_VIDEO' });
    const without = mountComposer({ modelKey: 'WAN_3' });
    const flags = [
      withAudio.wrapper.find('[data-testid="video-audio"]').exists(),
      without.wrapper.find('[data-testid="video-audio"]').exists(),
    ];
    expect(flags).toEqual([true, false]);
  });

  it('hides the audio input for a model the studio does not serve', () => {
    const { wrapper } = mountComposer({ modelKey: 'NOT_A_MODEL' });
    expect(wrapper.find('[data-testid="video-audio"]').exists()).toBe(false);
  });

  it('renders an attached audio track', () => {
    const { wrapper } = mountComposer({
      audio: { uploadId: 'a', name: 'beat.mp3', durationSec: 8 },
    });
    expect(wrapper.get('[data-testid="video-audio-detail"]').text()).toBe('8 s');
  });

  it('forwards settings changes to its own models', async () => {
    const { wrapper, updates } = mountComposer();
    const settings = wrapper.getComponent(VideoSettings);
    await settings.vm.$emit('update:durationSec', 8);
    await settings.vm.$emit('update:resolution', '1080p');
    await settings.vm.$emit('open-model');
    expect(updates.durationSec).toEqual([8]);
    expect(updates.resolution).toEqual(['1080p']);
    expect(wrapper.emitted('open-model')).toHaveLength(1);
  });

  it('describes Generate with the notice, unless something blocks it', () => {
    const notice = 'Full quality selected. Press Generate to render (20 credits).';
    const describedBy = ({ wrapper }: ReturnType<typeof mountComposer>) => {
      const id = wrapper.get('[data-testid="studio-generate"]').attributes('aria-describedby');
      return wrapper.get(`[id="${id}"]`).text();
    };
    expect(describedBy(mountComposer({ prompt: 'a fox', notice }))).toBe(notice);
    expect(describedBy(mountComposer({ notice, disabledReason: 'Describe it.' }))).toBe(
      'Describe it.',
    );
  });

  it('keeps an upload that finishes after the first-run composer gave way to the docked one', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:cat');
    URL.revokeObjectURL = vi.fn();
    let respond!: (value: unknown) => void;
    vi.mocked(useFetch).mockReturnValue({
      json: () => new Promise((resolve) => (respond = resolve)),
    } as unknown as ReturnType<typeof useFetch>);
    const isHero = ref(true);
    const page = mount(
      defineComponent({
        components: { VideoComposer },
        setup() {
          const imageUpload = useToolVideoUpload('video-image', ref(null));
          const audioUpload = useToolVideoUpload('video-audio', ref(null));
          return { isHero, imageUpload, audioUpload };
        },
        // Separate branches, as the frame's hero and composer slots are.
        render() {
          const { imageUpload, audioUpload } = this;
          return h(VideoComposer, {
            key: String(this.isHero),
            hero: this.isHero,
            modelKey: 'P_VIDEO',
            prompt: '',
            durationSec: 5,
            resolution: '720p',
            imageUpload,
            audioUpload,
          });
        },
      }),
    );
    const input = page.get('[data-testid="video-image-input"]');
    const file = new File([new Uint8Array(4)], 'cat.png', { type: 'image/png' });
    Object.defineProperty(input.element, 'files', { value: [file] });
    await input.trigger('change');

    isHero.value = false;
    await nextTick();
    respond({ data: ref({ uploadId: 'up-1' }), statusCode: ref(200) });
    await vi.waitFor(() =>
      expect(page.find('[data-testid="video-image-thumb"]').exists()).toBe(true),
    );
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    page.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cat');
  });
});
