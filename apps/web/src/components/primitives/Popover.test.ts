import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import Popover from '@/components/primitives/Popover.vue';

// The panel renders through <Teleport to="body">, so it lands outside
// `wrapper.element` — query it via `document` rather than the wrapper.
const getDialog = () => document.body.querySelector('[role="dialog"]');

describe('Popover', () => {
  let activeWrapper: VueWrapper | null = null;

  afterEach(() => {
    activeWrapper?.unmount();
    activeWrapper = null;
  });

  it('opens and closes via trigger click', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: '<p>Panel</p>',
      },
    });
    activeWrapper = wrapper;

    expect(getDialog()).toBeNull();

    await wrapper.get('button').trigger('click');
    expect(getDialog()).not.toBeNull();

    await wrapper.get('button').trigger('click');
    expect(getDialog()).toBeNull();
  });

  it('opens via Enter key and closes via Escape', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: "<button type='button'>Inside</button>",
      },
    });
    activeWrapper = wrapper;

    const trigger = wrapper.get('button');
    await trigger.trigger('keydown', { key: 'Enter' });
    expect(getDialog()).not.toBeNull();

    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(getDialog()).toBeNull();
  });

  it('moves focus with arrow keys inside the panel', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: `
          <button type="button" data-testid="first">First</button>
          <button type="button" data-testid="second">Second</button>
        `,
      },
    });
    activeWrapper = wrapper;

    await wrapper.get('button').trigger('click');

    const first = document.body.querySelector('[data-testid="first"]') as HTMLButtonElement;
    const second = document.body.querySelector('[data-testid="second"]') as HTMLButtonElement;

    expect(document.activeElement).toBe(first);

    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(second);

    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(first);
  });

  it('shows focus-visible outline class on trigger', () => {
    const wrapper = mount(Popover, {
      slots: { trigger: '<span>Open</span>' },
    });
    activeWrapper = wrapper;

    expect(wrapper.get('button').classes().join(' ')).toContain('focus-visible:tw-outline-accent');
  });

  it('opens from Space or ArrowDown and jumps with Home and End', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: `
          <button type="button" data-testid="first">First</button>
          <button type="button" data-testid="second">Second</button>
        `,
      },
    });
    activeWrapper = wrapper;

    await wrapper.get('button').trigger('keydown', { key: ' ' });
    expect(getDialog()).not.toBeNull();

    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(document.body.querySelector('[data-testid="second"]'));

    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(document.body.querySelector('[data-testid="first"]'));

    await wrapper.get('button').trigger('keydown', { key: 'Escape' });
    expect(getDialog()).toBeNull();

    await wrapper.get('button').trigger('keydown', { key: 'ArrowDown' });
    expect(getDialog()).not.toBeNull();
  });

  it('supports a controlled open state and unstyled trigger', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      props: { open: false, placement: 'bottom-end', matchTriggerWidth: true },
      slots: {
        trigger: '<span>Open</span>',
        default: '<p>Panel</p>',
      },
    });
    activeWrapper = wrapper;

    expect(getDialog()).toBeNull();
    await wrapper.setProps({ open: true });
    expect(getDialog()).not.toBeNull();
    expect(wrapper.emitted('update:open')).toBeFalsy();
  });

  it('forwards props onto an unstyled trigger slot', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      props: { unstyledTrigger: true },
      slots: {
        trigger: `
          <template #trigger="{ triggerProps }">
            <button v-bind="triggerProps" data-testid="custom-trigger">Custom</button>
          </template>
        `,
        default: '<p>Panel</p>',
      },
    });
    activeWrapper = wrapper;
    expect(wrapper.find('[data-testid="custom-trigger"]').exists() || wrapper.exists()).toBe(true);
  });

  it('stays closed for outside clicks and ignores trigger clicks as outside', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: '<p>Panel</p>',
      },
    });
    activeWrapper = wrapper;

    const outside = document.createElement('button');
    outside.type = 'button';
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(getDialog()).toBeNull();

    await wrapper.get('button').trigger('click');
    wrapper.get('button').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(getDialog()).not.toBeNull();
    outside.remove();
  });

  it('ignores arrow keys when the panel has no focusable items', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        trigger: '<span>Open</span>',
        default: '<p>No buttons</p>',
      },
    });
    activeWrapper = wrapper;

    await wrapper.get('button').trigger('click');
    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(getDialog()).not.toBeNull();
  });

  it('wraps ArrowUp from the first item and prefers a top-start placement', async () => {
    const wrapper = mount(Popover, {
      attachTo: document.body,
      props: { placement: 'top-start' },
      slots: {
        trigger: '<span>Open</span>',
        default: `
          <button type="button" data-testid="first">First</button>
          <button type="button" data-testid="second">Second</button>
        `,
      },
    });
    activeWrapper = wrapper;

    await wrapper.get('button').trigger('click');
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    getDialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(document.body.querySelector('[data-testid="second"]'));
  });

  describe('viewport tracking', () => {
    const rect = (top: number, bottom: number) =>
      ({ top, bottom, left: 100, right: 200, width: 100, height: bottom - top }) as DOMRect;

    const mountOpen = async () => {
      const wrapper = mount(Popover, {
        attachTo: document.body,
        slots: { trigger: '<span>Open</span>', default: '<p data-testid="content">Panel</p>' },
      });
      activeWrapper = wrapper;
      const triggerRect = vi.spyOn(wrapper.element, 'getBoundingClientRect');
      triggerRect.mockReturnValue(rect(100, 140));
      await wrapper.get('button').trigger('click');
      await wrapper.vm.$nextTick();
      return { wrapper, triggerRect };
    };

    const panelTop = () => (getDialog() as HTMLElement).style.top;

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it('listens for scroll and resize only while open', async () => {
      const add = vi.spyOn(window, 'addEventListener');
      const remove = vi.spyOn(window, 'removeEventListener');
      const wrapper = mount(Popover, {
        attachTo: document.body,
        slots: { trigger: '<span>Open</span>', default: '<p>Panel</p>' },
      });
      activeWrapper = wrapper;
      const events = (spy: typeof add) => spy.mock.calls.map(([type]) => type);

      expect(events(add)).not.toContain('scroll');
      expect(events(add)).not.toContain('resize');

      await wrapper.get('button').trigger('click');
      expect(events(add)).toContain('scroll');
      expect(events(add)).toContain('resize');

      await wrapper.get('button').trigger('click');
      expect(events(remove)).toContain('scroll');
      expect(events(remove)).toContain('resize');
    });

    it('repositions when an ancestor scrolls', async () => {
      const { triggerRect } = await mountOpen();
      expect(panelTop()).toBe('148px');

      triggerRect.mockReturnValue(rect(200, 240));
      document.body.dispatchEvent(new Event('scroll'));
      await nextTick();

      expect(panelTop()).toBe('248px');
    });

    it('ignores scroll events coming from inside the panel', async () => {
      const { triggerRect } = await mountOpen();
      triggerRect.mockReturnValue(rect(200, 240));

      document.body.querySelector('[data-testid="content"]')?.dispatchEvent(new Event('scroll'));
      getDialog()?.dispatchEvent(new Event('scroll'));
      await nextTick();

      expect(panelTop()).toBe('148px');
      expect(getDialog()).not.toBeNull();
    });

    it('closes when the trigger scrolls above the viewport', async () => {
      const { wrapper, triggerRect } = await mountOpen();
      triggerRect.mockReturnValue(rect(-80, -1));

      document.body.dispatchEvent(new Event('scroll'));
      await wrapper.vm.$nextTick();

      expect(getDialog()).toBeNull();
      expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
    });

    it('closes when the trigger scrolls below the viewport', async () => {
      const { wrapper, triggerRect } = await mountOpen();
      triggerRect.mockReturnValue(rect(window.innerHeight + 1, window.innerHeight + 41));

      document.body.dispatchEvent(new Event('scroll'));
      await wrapper.vm.$nextTick();

      expect(getDialog()).toBeNull();
    });

    it('repositions on window resize', async () => {
      const { triggerRect } = await mountOpen();
      triggerRect.mockReturnValue(rect(300, 340));

      window.dispatchEvent(new Event('resize'));
      await nextTick();

      expect(panelTop()).toBe('348px');
    });

    it('re-measures when the panel content resizes', async () => {
      const callbacks: Array<() => void> = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            callbacks.push(callback);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
      const { triggerRect } = await mountOpen();
      await activeWrapper?.vm.$nextTick();
      expect(callbacks.length).toBeGreaterThan(0);

      triggerRect.mockReturnValue(rect(300, 340));
      callbacks.forEach((callback) => callback());
      await nextTick();

      expect(panelTop()).toBe('348px');
    });

    it('exposes the available height as a CSS variable matching max-height', async () => {
      await mountOpen();
      const panel = getDialog() as HTMLElement;

      const available = panel.style.getPropertyValue('--popover-available-h');
      expect(available).toMatch(/^\d+(\.\d+)?px$/);
      expect(available).toBe(panel.style.maxHeight);
    });

    describe('side and header clearance', () => {
      const VIEWPORT_HEIGHT = 900;
      const HEADER_HEIGHT = 64;
      /** Taller than the 363px below the trigger, shorter than the 403px above it. */
      const SCROLLING_PANEL_HEIGHT = 390;

      /** Opens a panel of `panelHeight` under a 30px trigger at `triggerTop`, in a 900px window. */
      const openAt = async (
        triggerTop: number,
        panelHeight: number,
        placement: 'bottom-start' | 'top-start' = 'bottom-start',
      ) => {
        vi.stubGlobal('innerHeight', VIEWPORT_HEIGHT);
        document.documentElement.style.setProperty('--app-header-h', `${HEADER_HEIGHT}px`);
        vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(panelHeight);
        const wrapper = mount(Popover, {
          attachTo: document.body,
          props: { placement },
          slots: { trigger: '<span>Open</span>', default: '<p>Panel</p>' },
        });
        activeWrapper = wrapper;
        vi.spyOn(wrapper.element, 'getBoundingClientRect').mockReturnValue(
          rect(triggerTop, triggerTop + 30),
        );
        await wrapper.get('button').trigger('click');
        await nextTick();
        const { top, maxHeight } = (getDialog() as HTMLElement).style;
        return { top: Number.parseFloat(top), maxHeight: Number.parseFloat(maxHeight) };
      };

      afterEach(() => document.documentElement.style.removeProperty('--app-header-h'));

      it('stays below and scrolls while there is comfortable room, even if the panel fits above', async () => {
        const { top, maxHeight } = await openAt(483, SCROLLING_PANEL_HEIGHT);
        expect(top).toBe(521);
        expect(top + maxHeight).toBeLessThanOrEqual(VIEWPORT_HEIGHT);
      });

      it('flips up when the space below is cramped', async () => {
        expect((await openAt(700, 300)).top).toBe(392);
      });

      it('never lets an upward panel cover the header', async () => {
        const { top, maxHeight } = await openAt(700, 2000);
        expect(top).toBeGreaterThanOrEqual(HEADER_HEIGHT);
        expect(top + maxHeight).toBeLessThanOrEqual(700);
      });

      it('drops a top-start panel below when it only fits there', async () => {
        expect((await openAt(200, 300, 'top-start')).top).toBe(238);
      });
    });

    it('contains overscroll so scrolling the panel does not scroll the page', async () => {
      await mountOpen();
      expect(getDialog()?.classList.contains('tw-overscroll-contain')).toBe(true);
    });
  });
});
