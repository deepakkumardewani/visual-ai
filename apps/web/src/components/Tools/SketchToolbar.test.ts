import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';

import SketchToolbar from '@/components/Tools/SketchToolbar.vue';

const ACTIONS = [
  { id: 'undo', prop: 'canUndo' },
  { id: 'redo', prop: 'canRedo' },
  { id: 'clear', prop: 'hasContent' },
] as const;

let wrapper: VueWrapper | undefined;

function mountToolbar(enabled: boolean) {
  wrapper = mount(SketchToolbar, {
    props: { tool: 'brush', size: 8, canUndo: enabled, canRedo: enabled, hasContent: enabled },
    attachTo: document.body,
  });
  return wrapper;
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe('SketchToolbar', () => {
  it.each(ACTIONS)('keeps focus on $id when pressing it uses it up', async ({ id, prop }) => {
    const w = mountToolbar(true);
    const button = w.get<HTMLButtonElement>(`[data-testid="sketch-${id}"]`);
    button.element.focus();

    await button.trigger('click');
    expect(w.emitted(id)).toHaveLength(1);
    await w.setProps({ [prop]: false });
    await nextTick();

    expect(document.activeElement).toBe(button.element);
    // A natively disabled button loses keyboard focus in the browser, which jsdom does not copy.
    expect(button.element.disabled).toBe(false);
    expect(button.attributes('aria-disabled')).toBe('true');
  });

  it.each(ACTIONS)('does nothing when $id has nothing to act on', async ({ id }) => {
    const w = mountToolbar(false);

    await w.get(`[data-testid="sketch-${id}"]`).trigger('click');

    expect(w.emitted(id)).toBeUndefined();
  });

  it.each(ACTIONS)('does not mark $id unavailable while it works', ({ id }) => {
    const w = mountToolbar(true);
    expect(w.get(`[data-testid="sketch-${id}"]`).attributes('aria-disabled')).toBeUndefined();
  });
});
