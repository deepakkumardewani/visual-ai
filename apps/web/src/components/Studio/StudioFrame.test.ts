import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick, type VNode } from 'vue';

import StudioFrame from '@/components/Studio/StudioFrame.vue';
import {
  DOCK_SOURCE_ATTR,
  DOCK_TARGET_ATTR,
  FOCUS_PREFERRED_ATTR,
  FOCUS_TARGET_ATTR,
  STUDIO_TAB,
} from '@/components/Studio/studioFrameTokens';

import { STUDIO_LAYOUT_STATE } from '@/composables/useStudioLayout';

import { installMatchMedia } from '@/test/matchMediaMock';

const MOBILE_WIDTH = 375;
const DESKTOP_WIDTH = 1440;

type FrameProps = InstanceType<typeof StudioFrame>['$props'];

const animate = vi.fn();
let media: ReturnType<typeof installMatchMedia>;
const mounted: VueWrapper[] = [];

function mountFrame(
  props: Partial<FrameProps> = {},
  slots: Record<string, string | (() => VNode)> = {
    composer: '<div data-testid="composer-body">composer</div>',
    stage: '<div data-testid="stage-body">stage</div>',
  },
) {
  const wrapper = mount(StudioFrame, {
    props: { studio: 'video', ...props } as FrameProps,
    slots,
    attachTo: document.body,
  });
  mounted.push(wrapper);
  return wrapper;
}

async function flush() {
  await nextTick();
  await nextTick();
}

beforeEach(() => {
  animate.mockClear();
  HTMLElement.prototype.animate = animate;
  media = installMatchMedia({ width: DESKTOP_WIDTH });
});

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount());
  media.restore();
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

describe('StudioFrame structure', () => {
  it('tags the frame with its studio and state and renders both panes', () => {
    const wrapper = mountFrame({ studio: 'music' });

    const frame = wrapper.get('[data-testid="studio-frame"]');
    expect(frame.attributes('data-studio')).toBe('music');
    expect(frame.attributes('data-state')).toBe('split');
    expect(wrapper.get('[data-testid="studio-compose"]').text()).toBe('composer');
    expect(wrapper.get('[data-testid="studio-result"]').text()).toBe('stage');
    expect(wrapper.find('[data-testid="studio-hero-area"]').exists()).toBe(false);
  });

  it('renders only the hero slot in the hero state', () => {
    const wrapper = mountFrame(
      { state: STUDIO_LAYOUT_STATE.hero },
      { hero: '<div data-testid="hero-body">hero</div>', composer: '<i />', stage: '<i />' },
    );

    expect(wrapper.get('[data-testid="studio-hero-area"]').text()).toBe('hero');
    expect(wrapper.find('[data-testid="studio-compose"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="studio-tabs"]').exists()).toBe(false);
  });

  it('omits the stage pane and tabs when there is no stage slot', () => {
    const wrapper = mountFrame({}, { composer: '<p>only composer</p>' });

    expect(wrapper.find('[data-testid="studio-result"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="studio-tabs"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="studio-compose"]').attributes('role')).toBeUndefined();
  });

  it('shows the quiet loading stage with the label and five placeholder rows', () => {
    const wrapper = mountFrame(
      { state: STUDIO_LAYOUT_STATE.loading, loadingLabel: 'Fetching clips' },
      {
        composer: '<i />',
        stage: '<div data-testid="stage-body" />',
        'loading-header': '<h2 data-testid="lh">Header</h2>',
      },
    );

    const loading = wrapper.get('[data-testid="studio-quiet-loading"]');
    expect(loading.get('[role="status"]').text()).toBe('Fetching clips');
    expect(loading.find('[data-testid="lh"]').exists()).toBe(true);
    expect(loading.findAll('[aria-hidden="true"] > div')).toHaveLength(5);
    expect(wrapper.find('[data-testid="stage-body"]').exists()).toBe(false);
  });

  it('uses the default loading label', () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.loading });

    expect(wrapper.get('[role="status"]').text()).toBe('Loading your library');
  });

  it('renders the mobile bar slot only when provided', () => {
    const without = mountFrame();
    const withBar = mountFrame(
      {},
      { composer: '<i />', stage: '<i />', 'mobile-bar': '<div data-testid="bar" />' },
    );

    expect(without.find('[data-testid="bar"]').exists()).toBe(false);
    expect(withBar.find('[data-testid="bar"]').exists()).toBe(true);
  });
});

describe('StudioFrame tabs', () => {
  it('renders a two-tab switch with the stage label and selection state', () => {
    const wrapper = mountFrame({ stageLabel: 'Songs' });

    const tabs = wrapper.findAll('[role="tab"]');
    expect(tabs.map((t) => t.text())).toEqual(['Create', 'Songs']);
    expect(tabs.map((t) => t.attributes('aria-selected'))).toEqual(['true', 'false']);
    expect(tabs.map((t) => t.attributes('tabindex'))).toEqual(['0', '-1']);
    expect(tabs[0].attributes('aria-controls')).toBe('studio-pane-video-create');
    expect(wrapper.get('#studio-pane-video-library').attributes('role')).toBe('tabpanel');
  });

  it('defaults the stage tab label to Library', () => {
    const wrapper = mountFrame();

    expect(wrapper.findAll('[role="tab"]')[1].text()).toBe('Library');
  });

  it('hides the inactive pane below desktop but keeps both mounted', async () => {
    const wrapper = mountFrame();
    const compose = wrapper.get('[data-testid="studio-compose"]');
    const result = wrapper.get('[data-testid="studio-result"]');

    expect(compose.classes()).not.toContain('max-lg:tw-hidden');
    expect(result.classes()).toContain('max-lg:tw-hidden');

    await wrapper.findAll('[role="tab"]')[1].trigger('click');

    expect(wrapper.emitted('update:tab')).toEqual([[STUDIO_TAB.library]]);
    await wrapper.setProps({ tab: STUDIO_TAB.library });
    expect(compose.classes()).toContain('max-lg:tw-hidden');
    expect(result.classes()).not.toContain('max-lg:tw-hidden');
    // Both panes stay mounted across a tab change, so composer state survives.
    expect(wrapper.find('[data-testid="studio-compose"]').exists()).toBe(true);
  });

  it('shows the mobile bar with the Create pane and hides it on the other tab', async () => {
    const wrapper = mountFrame(
      { tab: STUDIO_TAB.create },
      { composer: '<i />', stage: '<i />', 'mobile-bar': '<div data-testid="bar" />' },
    );
    const bar = () => wrapper.get<HTMLElement>('[data-testid="bar"]').element.parentElement;

    expect(bar()?.classList).not.toContain('max-lg:tw-hidden');

    await wrapper.setProps({ tab: STUDIO_TAB.library });

    expect(bar()?.classList).toContain('max-lg:tw-hidden');
  });

  it('does not hide panes when mobileTabs is off', () => {
    const wrapper = mountFrame({ mobileTabs: false });

    expect(wrapper.find('[data-testid="studio-tabs"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="studio-result"]').classes()).not.toContain(
      'max-lg:tw-hidden',
    );
  });

  it('moves between tabs with the arrow keys and focuses the new tab', async () => {
    const wrapper = mountFrame({ tab: STUDIO_TAB.create });
    const list = wrapper.get('[role="tablist"]');

    await list.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('update:tab')?.at(-1)).toEqual([STUDIO_TAB.library]);
    await flush();
    expect(document.activeElement?.getAttribute('data-studio-tab')).toBe('library');

    await wrapper.setProps({ tab: STUDIO_TAB.library });
    await list.trigger('keydown', { key: 'ArrowLeft' });
    expect(wrapper.emitted('update:tab')?.at(-1)).toEqual([STUDIO_TAB.create]);
  });

  it('ignores other keys', async () => {
    const wrapper = mountFrame();

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'Enter' });

    expect(wrapper.emitted('update:tab')).toBeUndefined();
  });

  it('follows a starting job to the stage below desktop', async () => {
    media.setWidth(MOBILE_WIDTH);
    const wrapper = mountFrame({ tab: STUDIO_TAB.create, busy: false });

    await wrapper.setProps({ busy: true });

    expect(wrapper.emitted('update:tab')).toEqual([[STUDIO_TAB.library]]);
  });

  it('keeps the tab on desktop when a job starts, and when a job ends', async () => {
    const desktop = mountFrame({ tab: STUDIO_TAB.create });
    await desktop.setProps({ busy: true });
    expect(desktop.emitted('update:tab')).toBeUndefined();

    media.setWidth(MOBILE_WIDTH);
    const mobile = mountFrame({ tab: STUDIO_TAB.create, busy: true });
    await mobile.setProps({ busy: false });
    expect(mobile.emitted('update:tab')).toBeUndefined();
  });

  it('fades the incoming pane on a tab change below desktop', async () => {
    media.setWidth(MOBILE_WIDTH);
    const wrapper = mountFrame({ tab: STUDIO_TAB.create });

    await wrapper.setProps({ tab: STUDIO_TAB.library });
    await flush();

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(wrapper.get('[data-testid="studio-result"]').element);
    expect(animate.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);

    await wrapper.setProps({ tab: STUDIO_TAB.create });
    await flush();
    expect(animate.mock.contexts[1]).toBe(wrapper.get('[data-testid="studio-compose"]').element);
  });

  it('swaps instantly under reduced motion', async () => {
    media.setWidth(MOBILE_WIDTH);
    media.setReducedMotion(true);
    const wrapper = mountFrame({ tab: STUDIO_TAB.create });

    await wrapper.setProps({ tab: STUDIO_TAB.library });
    await flush();

    expect(animate).not.toHaveBeenCalled();
  });

  it('does not animate a tab change on desktop', async () => {
    const wrapper = mountFrame({ tab: STUDIO_TAB.create });

    await wrapper.setProps({ tab: STUDIO_TAB.library });
    await flush();

    expect(animate).not.toHaveBeenCalled();
  });
});

describe('StudioFrame state transitions', () => {
  const heroSlots = {
    hero: `<div data-testid="hero-body"><div ${DOCK_SOURCE_ATTR}="" data-testid="src">src</div></div>`,
    composer: `<div><div ${DOCK_TARGET_ATTR} data-testid="target">composer</div></div>`,
    stage: '<div>stage</div>',
  };

  function rect(left: number, top: number): DOMRect {
    return { left, top } as DOMRect;
  }

  it('flies the column from the hero rect (dx, dy) and slides the stage', async () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.hero }, heroSlots);
    const source = wrapper.get('[data-testid="src"]').element;
    vi.spyOn(source, 'getBoundingClientRect').mockReturnValue(rect(300, 200));
    const proto = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(rect(100, 50));

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();
    proto.mockRestore();

    expect(animate).toHaveBeenCalledTimes(2);
    const [columnFrames, columnOptions] = animate.mock.calls[0];
    expect(animate.mock.contexts[0]).toBe(wrapper.get('[data-testid="studio-compose"]').element);
    expect(columnFrames).toEqual([
      { opacity: 0.6, transform: 'translate(200px, 150px) scale(1.06)' },
      { opacity: 1, transform: 'none' },
    ]);
    expect(columnOptions).toMatchObject({ fill: 'backwards' });
    const [stageFrames] = animate.mock.calls[1];
    expect(animate.mock.contexts[1]).toBe(wrapper.get('[data-testid="studio-result"]').element);
    expect(stageFrames).toEqual([
      { opacity: 0, transform: 'translateX(24px)' },
      { opacity: 1, transform: 'none' },
    ]);
  });

  it('measures against the whole column when no dock target is marked', async () => {
    const wrapper = mountFrame(
      { state: STUDIO_LAYOUT_STATE.hero },
      { ...heroSlots, composer: '<div>plain</div>' },
    );
    vi.spyOn(wrapper.get('[data-testid="src"]').element, 'getBoundingClientRect').mockReturnValue(
      rect(10, 10),
    );
    // The column only exists after the swap, so identify it by its test id when measured.
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return this.dataset.testid === 'studio-compose' ? rect(4, 6) : rect(0, 0);
      });

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();
    spy.mockRestore();

    expect(animate.mock.calls[0][0][0].transform).toBe('translate(6px, 4px) scale(1.06)');
  });

  it('cross-fades instead of flying under reduced motion', async () => {
    media.setReducedMotion(true);
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.hero }, heroSlots);

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();

    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.calls.map((c) => c[0])).toEqual([
      [{ opacity: 0 }, { opacity: 1 }],
      [{ opacity: 0 }, { opacity: 1 }],
    ]);
    expect(animate.mock.calls[0][1].duration).toBeLessThanOrEqual(150);
  });

  it('cross-fades when the hero rect is unavailable', async () => {
    const wrapper = mountFrame(
      { state: STUDIO_LAYOUT_STATE.hero },
      { hero: '<div>no dock source</div>', composer: '<i />', stage: '<i />' },
    );

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();

    expect(animate.mock.calls.map((c) => c[0])).toEqual([
      [{ opacity: 0 }, { opacity: 1 }],
      [{ opacity: 0 }, { opacity: 1 }],
    ]);
  });

  it('fades the hero in when loading resolves to the hero', async () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.loading }, heroSlots);

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.hero });
    await flush();

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(wrapper.get('[data-testid="studio-hero-area"]').element);
  });

  it('fades the stage in when loading resolves to the split', async () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.loading }, heroSlots);

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(wrapper.get('[data-testid="studio-result"]').element);
  });

  it('plays nothing for other transitions', async () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.split }, heroSlots);

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.hero });
    await flush();

    expect(animate).not.toHaveBeenCalled();
  });

  it('skips the loading fade when the stage is absent', async () => {
    const wrapper = mountFrame({ state: STUDIO_LAYOUT_STATE.loading }, { composer: '<i />' });

    await wrapper.setProps({ state: STUDIO_LAYOUT_STATE.split });
    await flush();

    expect(animate).not.toHaveBeenCalled();
  });
});

describe('StudioFrame focus', () => {
  const { hero, loading, split } = STUDIO_LAYOUT_STATE;
  const tool = `<div>
    <div ${FOCUS_TARGET_ATTR} tabindex="-1">stage</div>
    <button data-testid="run">Run</button>
  </div>`;
  const SLOTS = { hero: tool, composer: tool, stage: '<div>outputs</div>' };
  const button = (w: VueWrapper) => w.get<HTMLElement>('[data-testid="run"]').element;

  it.each([
    [hero, split],
    [loading, hero],
  ])('hands focus to the marked element when %s becomes %s', async (from, to) => {
    const wrapper = mountFrame({ state: from }, SLOTS);
    button(wrapper).focus();

    await wrapper.setProps({ state: to });
    await flush();

    expect(document.activeElement).toBe(wrapper.get(`[${FOCUS_TARGET_ATTR}]`).element);
  });

  it('leaves focus on a control that survives the change', async () => {
    const wrapper = mountFrame({ state: loading }, SLOTS);
    const pressed = button(wrapper);
    pressed.focus();

    await wrapper.setProps({ state: split });
    await flush();

    expect(document.activeElement).toBe(pressed);
  });

  it('does not take focus from outside the frame', async () => {
    const outside = document.body.appendChild(document.createElement('button'));
    const wrapper = mountFrame({ state: hero }, SLOTS);
    outside.focus();

    await wrapper.setProps({ state: split });
    await flush();

    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it.each([
    ['prefers the marked control inside the target', false],
    ['falls back to the target when that control cannot take focus', true],
  ])('%s', async (_, isBusy) => {
    const empty = `<div>
      <div ${FOCUS_TARGET_ATTR} tabindex="-1">
        <button ${FOCUS_PREFERRED_ATTR} ${isBusy ? 'disabled' : ''}>Choose a file</button>
      </div>
      <button data-testid="run">Run</button>
    </div>`;
    const wrapper = mountFrame({ state: loading }, { ...SLOTS, hero: empty });
    button(wrapper).focus();

    await wrapper.setProps({ state: hero });
    await flush();

    const expected = isBusy ? FOCUS_TARGET_ATTR : FOCUS_PREFERRED_ATTR;
    expect(document.activeElement).toBe(wrapper.get(`[${expected}]`).element);
  });

  it('leaves focus that the rebuilt content has already taken', async () => {
    const claims = () =>
      h('div', [
        h('div', { [FOCUS_TARGET_ATTR]: '', tabindex: '-1' }, [
          h('button', { [FOCUS_PREFERRED_ATTR]: '' }),
        ]),
        h('input', { onVnodeMounted: ({ el }: VNode) => (el as HTMLElement).focus() }),
      ]);
    const wrapper = mountFrame({ state: hero }, { ...SLOTS, composer: claims });
    button(wrapper).focus();

    await wrapper.setProps({ state: split });
    await flush();

    expect(document.activeElement).toBe(wrapper.get('input').element);
  });
});
