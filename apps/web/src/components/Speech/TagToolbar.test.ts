import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import TagToolbar from '@/components/Speech/TagToolbar.vue';
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

let touch = false;

const byTestId = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const more = () => byTestId('tag-more')!;
const sheet = () => byTestId('bottom-sheet');

function mountToolbar() {
  return mount(TagToolbar, {
    attachTo: document.body,
    props: { modelKey: 'INWORLD_TTS_2' },
    global: { stubs: { transition: true } },
  });
}

async function openMore() {
  more().click();
  await nextTick();
  await nextTick();
}

beforeEach(() => {
  touch = false;
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === TOUCH_WIDTH_QUERY && touch,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TagToolbar', () => {
  it('opens every cue in a popover at desktop width', async () => {
    mountToolbar();
    await openMore();

    expect(sheet()).toBeNull();
    expect(byTestId('tag-menu')!.closest('[role="dialog"]')!.id).toBe(
      more().getAttribute('aria-controls'),
    );
  });

  describe('at touch width', () => {
    beforeEach(() => {
      touch = true;
    });

    it('opens every cue in a bottom sheet', async () => {
      mountToolbar();
      expect(more().getAttribute('aria-expanded')).toBe('false');
      await openMore();

      expect(sheet()!.contains(byTestId('tag-menu'))).toBe(true);
      expect(sheet()!.getAttribute('aria-label')).toBe('More cues');
      expect(sheet()!.id).toBe(more().getAttribute('aria-controls'));
      expect(more().getAttribute('aria-expanded')).toBe('true');
    });

    it('inserts the chosen cue and closes', async () => {
      const wrapper = mountToolbar();
      await openMore();
      sheet()!.querySelector<HTMLElement>('[data-tag="laugh"]')!.click();
      await nextTick();

      expect(wrapper.emitted('insert')).toHaveLength(1);
      expect(wrapper.emitted('insert')![0][0]).toMatchObject({ label: 'laugh' });
      expect(sheet()).toBeNull();
    });

    it('returns focus to More when it closes without a choice', async () => {
      mountToolbar();
      await openMore();
      expect(sheet()!.contains(document.activeElement)).toBe(true);

      byTestId('bottom-sheet-handle')!.click();
      await nextTick();

      expect(sheet()).toBeNull();
      expect(document.activeElement).toBe(more());
    });
  });
});
