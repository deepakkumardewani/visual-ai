import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import PlayButton from '@/components/Audio/PlayButton.vue';

describe('PlayButton', () => {
  it('without a label, names itself by state and omits aria-pressed', () => {
    const idle = mount(PlayButton, { props: { playing: false } });
    const playing = mount(PlayButton, { props: { playing: true } });

    expect(idle.get('button').attributes('aria-label')).toBe('Play');
    expect(playing.get('button').attributes('aria-label')).toBe('Pause');
    expect(playing.get('button').attributes('aria-pressed')).toBeUndefined();
    expect(playing.get('button').attributes('data-state')).toBe('playing');
    expect(playing.get('path').attributes('d')).not.toBe(idle.get('path').attributes('d'));
  });

  it('with a fixed label, carries the state through aria-pressed', () => {
    const idle = mount(PlayButton, { props: { playing: false, label: 'Tap to play' } });
    const playing = mount(PlayButton, { props: { playing: true, label: 'Tap to play' } });

    expect(idle.get('button').attributes('aria-label')).toBe('Tap to play');
    expect(idle.get('button').attributes('aria-pressed')).toBe('false');
    expect(playing.get('button').attributes('aria-pressed')).toBe('true');
  });

  it('emits toggle on click', async () => {
    const wrapper = mount(PlayButton, { props: { playing: false } });

    await wrapper.get('button').trigger('click');

    expect(wrapper.emitted('toggle')).toHaveLength(1);
  });
});
