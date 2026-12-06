import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import Tooltip from '@/components/primitives/Tooltip.vue';

describe('Tooltip', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders the trigger slot without a tip', () => {
    const wrapper = mount(Tooltip, {
      props: { text: 'More info' },
      slots: { default: '<button>Help</button>' },
      attachTo: document.body,
    });
    expect(wrapper.text()).toContain('Help');
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('does not show an empty tooltip', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Tooltip, {
      props: { text: '' },
      slots: { default: '<button>Help</button>' },
      attachTo: document.body,
    });
    await wrapper.trigger('mouseenter');
    await vi.advanceTimersByTimeAsync(200);
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('shows and hides tooltip text on hover', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Tooltip, {
      props: { text: 'Download image' },
      slots: { default: '<button>DL</button>' },
      attachTo: document.body,
    });
    await wrapper.trigger('mouseenter');
    await vi.advanceTimersByTimeAsync(180);
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain(
      'Download image',
    );

    await wrapper.trigger('mouseleave');
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('positions the tip below the trigger when placement is bottom', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Tooltip, {
      props: { text: 'Below', placement: 'bottom' },
      slots: { default: '<button>Help</button>' },
      attachTo: document.body,
    });
    await wrapper.trigger('mouseenter');
    await wrapper.trigger('mouseenter');
    await vi.advanceTimersByTimeAsync(180);
    await nextTick();
    const tip = document.body.querySelector('[role="tooltip"]') as HTMLElement | null;
    expect(tip).not.toBeNull();
    expect(tip?.style.transform).toBe('translateX(-50%)');

    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();
    wrapper.unmount();
  });

  it('shows on focusin, hides on focusout, and clears a pending timer on unmount', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Tooltip, {
      props: { text: 'Focus tip' },
      slots: { default: '<button>Help</button>' },
      attachTo: document.body,
    });
    await wrapper.trigger('focusin');
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(200);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    const again = mount(Tooltip, {
      props: { text: 'Focus tip' },
      slots: { default: '<button>Help</button>' },
      attachTo: document.body,
    });
    await again.trigger('focusin');
    await vi.advanceTimersByTimeAsync(180);
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Focus tip');
    await again.trigger('focusout');
    await nextTick();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    again.unmount();
  });

  describe('side placement', () => {
    const PANEL = { left: 16, right: 456, top: 0, bottom: 600, width: 440, height: 600 };
    const ROW_ICON = { left: 380, right: 396, top: 400, bottom: 416, width: 16, height: 16 };
    const TIP_WIDTH = 200;

    const rect = (r: typeof PANEL) => ({ ...r, x: r.left, y: r.top, toJSON: () => r }) as DOMRect;

    async function openSideTip(viewportWidth: number, panel = PANEL) {
      vi.useFakeTimers();
      vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(viewportWidth);
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(TIP_WIDTH);
      const host = document.createElement('div');
      host.setAttribute('role', 'dialog');
      host.getBoundingClientRect = () => rect(panel);
      document.body.appendChild(host);
      const wrapper = mount(Tooltip, {
        props: {
          text: 'Accepts 1 reference image',
          placement: 'side',
          sideBoundary: '[role="dialog"]',
        },
        slots: { default: '<button>Ref</button>' },
        attachTo: host,
      });
      (wrapper.element as HTMLElement).getBoundingClientRect = () => rect(ROW_ICON);
      await wrapper.trigger('mouseenter');
      await vi.advanceTimersByTimeAsync(180);
      await nextTick();
      const tip = document.body.querySelector('[role="tooltip"]') as HTMLElement;
      return tip;
    }

    it('sits right of the boundary, vertically centred on the trigger', async () => {
      const tip = await openSideTip(1440);
      expect(tip.style.left).toBe(`${PANEL.right + 12}px`);
      expect(tip.style.top).toBe('408px');
      expect(tip.style.transform).toBe('translateY(-50%)');
    });

    it('flips left of the boundary when the right side has no room', async () => {
      const panel = { ...PANEL, left: 900, right: 1340 };
      const tip = await openSideTip(1440, panel);
      expect(tip.style.left).toBe(`${panel.left - 12}px`);
      expect(tip.style.transform).toBe('translate(-100%, -50%)');
    });

    it('stays inside the trigger row, left of the trigger, when neither side fits', async () => {
      const panel = { ...PANEL, left: 0, right: 375, width: 375 };
      const tip = await openSideTip(375, panel);
      expect(tip.style.left).toBe(`${ROW_ICON.left - 8}px`);
      expect(tip.style.top).toBe('408px');
      expect(tip.style.transform).toBe('translate(-100%, -50%)');
    });
  });
});
