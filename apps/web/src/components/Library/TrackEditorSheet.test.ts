import { mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import TrackEditorSheet from './TrackEditorSheet.vue';

const status = ref<'loading' | 'ready' | 'error'>('error');
const load = vi.fn();

vi.mock('@/composables/useAudioEditor', () => ({
  useAudioEditor: () => ({ status, load, media: ref(null) }),
}));

const asset = {
  id: 'a1',
  type: 'audio',
  feature: 'music',
  title: 'Copper Hours',
  url: 'https://cdn.test/a.mp3',
  prompt: '',
} as MediaAssetDto;

describe('TrackEditorSheet', () => {
  beforeEach(() => {
    status.value = 'error';
    load.mockReset();
  });

  it('keeps focus in the dialog when Try again removes itself', async () => {
    load.mockImplementation(() => (status.value = 'loading'));
    const wrapper = mount(TrackEditorSheet, {
      props: { asset },
      global: { stubs: { teleport: true, CoverArt: true } },
      attachTo: document.body,
    });
    await nextTick();
    const panel = wrapper.get('[data-testid="track-editor-panel"]');
    const retry = panel.get('button');
    (retry.element as HTMLElement).focus();
    await retry.trigger('click');
    expect(load).toHaveBeenCalledTimes(1);
    expect(wrapper.get('[data-testid="track-editor-panel"]').attributes('data-state')).toBe(
      'loading',
    );
    expect(document.activeElement).toBe(wrapper.get('[role="dialog"]').element);
    wrapper.unmount();
  });
});
