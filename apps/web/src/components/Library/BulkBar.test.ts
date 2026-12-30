import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import BulkBar from './BulkBar.vue';

const OFFSET_VAR = '--tw-action-bar-offset';

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

function mountBar(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  const mounted = mount(BulkBar, {
    props: { count: 3, allFavorite: false, isBusy: false, ...props },
    slots,
  });
  wrapper = mounted;
  return mounted;
}

const action = (mounted: VueWrapper, name: string) =>
  mounted.get(`[data-testid="library-bulk-${name}"]`);

describe('BulkBar', () => {
  it('announces how many items are selected', () => {
    const mounted = mountBar();

    expect(action(mounted, 'count').text()).toBe('3 selected');
    expect(action(mounted, 'count').attributes('aria-live')).toBe('polite');
    expect(mounted.get('[role="toolbar"]').attributes('aria-label')).toBe('3 selected');
  });

  it.each(['download', 'favorite', 'delete', 'exit'])('emits %s from its button', async (name) => {
    const mounted = mountBar();

    await action(mounted, name).trigger('click');

    expect(mounted.emitted(name)).toHaveLength(1);
  });

  it.each([
    [false, 'Favorite selected', 'Favorite'],
    [true, 'Unfavorite selected', 'Unfavorite'],
  ])('labels the heart for allFavorite %s', (allFavorite, label, text) => {
    const mounted = mountBar({ allFavorite });

    expect(action(mounted, 'favorite').attributes('aria-label')).toBe(label);
    expect(action(mounted, 'favorite').text()).toBe(text);
  });

  it('locks the bulk actions while busy but still lets the user leave', () => {
    const mounted = mountBar({ isBusy: true });

    expect(action(mounted, 'download').attributes('disabled')).toBeDefined();
    expect(action(mounted, 'favorite').attributes('disabled')).toBeDefined();
    expect(action(mounted, 'delete').attributes('disabled')).toBeDefined();
    expect(action(mounted, 'exit').attributes('disabled')).toBeUndefined();
  });

  it('renders the collections slot inside the toolbar', () => {
    const mounted = mountBar({}, { collections: '<button data-testid="album">Album</button>' });

    expect(mounted.get('[role="toolbar"] [data-testid="album"]').text()).toBe('Album');
  });

  it('lifts toasts above itself only while it is on screen', () => {
    const style = document.documentElement.style;
    const mounted = mountBar();
    expect(style.getPropertyValue(OFFSET_VAR)).toBe('4.25rem');

    mounted.unmount();
    wrapper = undefined;

    expect(style.getPropertyValue(OFFSET_VAR)).toBe('');
  });
});
