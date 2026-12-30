import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import FavoriteButton from './FavoriteButton.vue';

const mountButton = (favorite: boolean) =>
  mount(FavoriteButton, { props: { title: 'Night drive', favorite } });

describe('FavoriteButton', () => {
  it.each([
    [false, 'false', 'none'],
    [true, 'true', 'currentColor'],
  ])('carries favorite %s in aria-pressed and the heart fill', (favorite, pressed, fill) => {
    const wrapper = mountButton(favorite);

    expect(wrapper.get('button').attributes('aria-pressed')).toBe(pressed);
    expect(wrapper.get('button').attributes('aria-label')).toBe('Favorite Night drive');
    expect(wrapper.get('path').attributes('fill')).toBe(fill);
  });

  it.each([
    [false, true],
    [true, false],
  ])('asks to toggle %s to %s', async (favorite, next) => {
    const wrapper = mountButton(favorite);

    await wrapper.get('button').trigger('click');

    expect(wrapper.emitted('toggle')).toEqual([[next]]);
  });

  it('does not let the click reach the row', async () => {
    const onRowClick = vi.fn();
    const wrapper = mount({
      components: { FavoriteButton },
      setup: () => ({ onRowClick }),
      template: '<div @click="onRowClick"><FavoriteButton title="a" :favorite="false" /></div>',
    });

    await wrapper.get('button').trigger('click');

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('pops the heart when favoriting until the animation ends', async () => {
    const wrapper = mountButton(false);

    await wrapper.get('button').trigger('click');
    expect(wrapper.get('svg').classes()).toContain('heart-pop');
    await wrapper.get('svg').trigger('animationend');

    expect(wrapper.get('svg').classes()).not.toContain('heart-pop');
  });

  it('does not pop when removing a favorite', async () => {
    const wrapper = mountButton(true);

    await wrapper.get('button').trigger('click');

    expect(wrapper.get('svg').classes()).not.toContain('heart-pop');
  });
});
