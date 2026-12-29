import type { MediaAssetDto } from '@visual-ai/shared';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';

import { UNSAVED_NOTICE_ATTR } from '@/components/Studio/studioFrameTokens';

import type { MediaJobState } from '@/composables/useMediaJob';
import { useTrackArrival } from '@/composables/useTrackArrival';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const asset = { id: 'a1', type: 'image', title: 'Mark', url: 'https://x.example/a.png' };

describe('useTrackArrival, scrolling to the unsaved notice', () => {
  const scrollIntoView = vi.fn();
  let wrapper: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    setActivePinia(createPinia());
    scrollIntoView.mockClear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  /** Finishes a job while `focused` has focus, on a page that shows the notice. */
  async function arrive({ focused, saved }: { focused: string; saved: boolean }) {
    const state = shallowRef({ phase: 'idle' } as MediaJobState);
    const host = defineComponent(() => {
      useTrackArrival({ state, stage: shallowRef(null) });
      return () => h('div', { innerHTML: `<p ${UNSAVED_NOTICE_ATTR}></p>${focused}` });
    });
    wrapper = mount(host, { attachTo: document.body });
    const notice = wrapper.get<HTMLElement>(`[${UNSAVED_NOTICE_ATTR}]`).element;
    notice.scrollIntoView = scrollIntoView;
    const field = wrapper.get<HTMLElement>('[data-focused]').element;
    field.focus();
    expect(document.activeElement).toBe(field);
    state.value = {
      phase: 'succeeded',
      asset: { ...asset, saved } as MediaAssetDto,
    } as MediaJobState;
    await nextTick();
    await nextTick();
  }

  it.each([
    '<button data-focused>Generate</button>',
    '<input data-focused type="range">',
    '<input data-focused type="radio">',
  ])('scrolls when focus is on %s', async (focused) => {
    await arrive({ focused, saved: false });
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it.each([
    '<input data-focused>',
    '<input data-focused type="search">',
    '<textarea data-focused></textarea>',
    '<div data-focused contenteditable="true" tabindex="0"></div>',
  ])('leaves the page alone while the user types in %s', async (focused) => {
    await arrive({ focused, saved: false });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not scroll for a saved result', async () => {
    await arrive({ focused: '<button data-focused>Generate</button>', saved: true });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
