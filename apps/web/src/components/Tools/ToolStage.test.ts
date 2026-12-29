import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick, ref } from 'vue';

import ToolStage from '@/components/Tools/ToolStage.vue';

import type { MediaJobState } from '@/composables/useMediaJob';

const BELOW_DESKTOP_QUERY = '(max-width: 1023px)';
const NO_CHARGE = 'No credits were used.';

const BASE_PROPS = {
  title: 'Image watermark',
  lede: 'Put your handle on a photo.',
  hasMedia: true,
  state: { phase: 'idle' } as MediaJobState,
  maxUploadBytes: 10 * 1024 * 1024,
  jobHeading: 'Placing your watermark',
  jobWorkLabel: 'Stamping',
  errorHeading: 'The watermark couldn’t be applied.',
  editLabel: 'Edit watermark',
};

const SLOTS = {
  drop: '<p data-testid="slot-drop">drop here</p>',
  media: '<p data-testid="slot-media">photo</p>',
  overlay: '<p data-testid="slot-overlay">tools</p>',
  below: '<p data-testid="slot-below">filmstrip</p>',
  inspector: '<p data-testid="slot-inspector">inspector controls</p>',
  pills: '<p data-testid="slot-pills">pill controls</p>',
  hint: '<p data-testid="slot-hint">enter some text</p>',
  notice: '<p data-testid="slot-notice">unsaved result</p>',
};

let wrapper: VueWrapper | undefined;

function stubViewport({ isBelowDesktop }: { isBelowDesktop: boolean }) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: isBelowDesktop && query === BELOW_DESKTOP_QUERY,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

async function mountStage(props: Record<string, unknown> = {}) {
  wrapper = mount(ToolStage, { props: { ...BASE_PROPS, ...props }, slots: SLOTS });
  await nextTick();
  return wrapper;
}

const has = (w: VueWrapper, testId: string) => w.find(`[data-testid="${testId}"]`).exists();
const box = (w: VueWrapper) => w.get('[data-testid="tool-stage-box"]');
/** The element that dims and locks the media. */
const mediaLayer = (w: VueWrapper) =>
  w.get('[data-testid="slot-media"]').element.parentElement as HTMLElement;
const overlayLayer = (w: VueWrapper) =>
  w.get('[data-testid="slot-overlay"]').element.parentElement as HTMLElement;
const isInert = (element: HTMLElement) =>
  element.inert === true || ['', 'true'].includes(element.getAttribute('inert') ?? 'absent');
const occurrences = (text: string, part: string) => text.split(part).length - 1;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
  stubViewport({ isBelowDesktop: false });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ToolStage layout', () => {
  it('shows the heading, lede, notice, below and hint content', async () => {
    const w = await mountStage();

    expect(w.get('h1').text()).toBe('Image watermark');
    expect(w.text()).toContain('Put your handle on a photo.');
    expect(has(w, 'slot-notice')).toBe(true);
    expect(has(w, 'slot-below')).toBe(true);
    expect(has(w, 'slot-hint')).toBe(true);
  });

  it('marks itself as the source of the docked action', async () => {
    const w = await mountStage();

    expect(w.get('[data-testid="tool-stage"]').attributes('data-studio-dock-source')).toBe('');
  });

  it('shows the inspector and no pill bar from 1024px', async () => {
    const w = await mountStage();

    expect(has(w, 'slot-inspector')).toBe(true);
    expect(has(w, 'tool-pills')).toBe(false);
    expect(has(w, 'slot-pills')).toBe(false);
  });

  it('shows the pill bar and renders no inline inspector below 1024px', async () => {
    stubViewport({ isBelowDesktop: true });

    const w = await mountStage();

    expect(has(w, 'slot-pills')).toBe(true);
    expect(has(w, 'tool-inspector')).toBe(false);
    expect(has(w, 'slot-inspector')).toBe(false);
  });

  it('reserves no height below the stage by default', async () => {
    const w = await mountStage();

    expect(w.get('[data-testid="tool-stage"]').attributes('style')).toContain(
      '--stage-below: 0rem',
    );
  });

  it('reserves the height the below content needs', async () => {
    const w = await mountStage({ belowHeight: '9rem' });

    expect(w.get('[data-testid="tool-stage"]').attributes('style')).toContain(
      '--stage-below: 9rem',
    );
  });

  it('shows the drop zone and no media before anything is chosen', async () => {
    const w = await mountStage({ hasMedia: false });

    expect(has(w, 'slot-drop')).toBe(true);
    expect(has(w, 'slot-media')).toBe(false);
  });

  it('replaces the drop zone with the media', async () => {
    const w = await mountStage({ hasMedia: false });

    await w.setProps({ hasMedia: true });

    expect(has(w, 'slot-media')).toBe(true);
    expect(has(w, 'slot-drop')).toBe(false);
  });
});

describe('ToolStage media', () => {
  it('leaves idle media at full strength and usable', async () => {
    const w = await mountStage();

    expect(mediaLayer(w).classList).toContain('tw-opacity-100');
    expect(isInert(mediaLayer(w))).toBe(false);
    expect(has(w, 'job-progress')).toBe(false);
    expect(has(w, 'studio-error-state')).toBe(false);
    expect(has(w, 'tool-uploading')).toBe(false);
  });

  it('half dims and locks the media while a file uploads, naming the file and limit', async () => {
    const w = await mountStage({ pending: { name: 'beach.png', sizeBytes: 2.5 * 1024 * 1024 } });

    const card = w.get('[data-testid="tool-uploading"]').text();
    expect(card).toContain('Uploading beach.png');
    expect(card).toContain('2.5 MB of 10 MB max');
    expect(mediaLayer(w).classList).toContain('tw-opacity-50');
    expect(isInert(mediaLayer(w))).toBe(true);
  });

  it('dims and locks the media under a running job', async () => {
    const w = await mountStage({ state: { phase: 'submitting' } });

    expect(mediaLayer(w).classList).toContain('tw-opacity-20');
    expect(isInert(mediaLayer(w))).toBe(true);
  });
});

describe('ToolStage job states', () => {
  it.each(['submitting', 'queued'] as const)('shows the queued step while %s', async (phase) => {
    const w = await mountStage({ state: { phase } });

    expect(w.get('[data-testid="job-progress-stage"]').text()).toBe(
      'Placing your watermark: Queued',
    );
  });

  it('shows the tool working step and server elapsed time while running', async () => {
    const w = await mountStage({
      state: { phase: 'running', stage: 'composing', elapsedMs: 65_000 },
    });

    expect(w.get('[data-testid="job-progress-stage"]').text()).toBe(
      'Placing your watermark: Stamping',
    );
    expect(w.get('[data-testid="job-progress"]').text()).toContain('1:05');
  });

  it('shows the job instead of the upload card when both apply', async () => {
    const w = await mountStage({
      state: { phase: 'queued' },
      pending: { name: 'beach.png', sizeBytes: 1024 },
    });

    expect(has(w, 'job-progress')).toBe(true);
    expect(has(w, 'tool-uploading')).toBe(false);
  });
});

describe('ToolStage error states', () => {
  it('says once that a free failure used no credits', async () => {
    const w = await mountStage({
      state: { phase: 'failed', message: 'The model timed out.', noCharge: true },
    });

    const error = w.get('[data-testid="studio-error-state"]').text();
    expect(error).toContain('The watermark couldn’t be applied.');
    expect(error).toContain('The model timed out.');
    expect(occurrences(error, NO_CHARGE)).toBe(1);
    expect(mediaLayer(w).classList).toContain('tw-opacity-20');
    expect(isInert(mediaLayer(w))).toBe(true);
  });

  it('does not repeat the no-credits sentence already in the message', async () => {
    const w = await mountStage({
      state: { phase: 'failed', message: `It failed. ${NO_CHARGE}`, noCharge: true },
    });

    expect(occurrences(w.text(), NO_CHARGE)).toBe(1);
  });

  it('does not claim a charged failure was free', async () => {
    const w = await mountStage({
      state: { phase: 'failed', message: 'The result was lost.', noCharge: false },
    });

    expect(w.text()).toContain('The result was lost.');
    expect(w.text()).not.toContain(NO_CHARGE);
  });

  it('says a rejected request used no credits', async () => {
    const w = await mountStage({ state: { phase: 'rejected', message: 'Unsupported file.' } });

    const error = w.get('[data-testid="studio-error-state"]').text();
    expect(error).toContain('Unsupported file.');
    expect(occurrences(error, NO_CHARGE)).toBe(1);
  });

  it('emits retry and edit from the error card', async () => {
    const w = await mountStage({ state: { phase: 'rejected', message: 'Unsupported file.' } });

    await w.get('[data-testid="studio-error-action"]').trigger('click');
    const edit = w.get('[data-testid="studio-error-secondary"]');
    expect(edit.text()).toBe('Edit watermark');
    await edit.trigger('click');

    expect(w.emitted('retry')).toHaveLength(1);
    expect(w.emitted('edit')).toHaveLength(1);
  });
});

describe('ToolStage focus', () => {
  const FAILED = { phase: 'failed', message: 'It failed.', noCharge: true };
  const FOCUS_SLOTS = {
    ...SLOTS,
    drop: '<button data-testid="slot-pick">Choose a file</button>',
    media: '<button data-testid="slot-remove">Remove photo</button>',
    inspector: '<button data-testid="slot-generate">Watermark</button>',
  };

  async function mountFocused(testId: string, props: Record<string, unknown> = {}) {
    wrapper = mount(ToolStage, {
      props: { ...BASE_PROPS, ...props },
      slots: FOCUS_SLOTS,
      attachTo: document.body,
    });
    await nextTick();
    wrapper.get<HTMLElement>(`[data-testid="${testId}"]`).element.focus();
    return wrapper;
  }

  it('names the stage and lets only scripts focus it', async () => {
    const w = await mountStage();

    expect(box(w).attributes('aria-label')).toBe('Image watermark stage');
    expect(box(w).attributes('tabindex')).toBe('-1');
  });

  it.each([
    ['studio-error-action', 'submitting'],
    ['studio-error-secondary', 'idle'],
  ])('keeps focus on the stage when %s closes the error', async (testId, phase) => {
    const w = await mountFocused(testId, { state: FAILED });

    await w.setProps({ state: { phase } });

    expect(document.activeElement).toBe(box(w).element);
  });

  it('moves focus to the file button when the media is removed', async () => {
    const w = await mountFocused('slot-remove');

    await w.setProps({ hasMedia: false });

    expect(document.activeElement).toBe(w.get('[data-testid="slot-pick"]').element);
  });

  it('moves focus to the stage once a file is chosen', async () => {
    const w = await mountFocused('slot-pick', { hasMedia: false });

    await w.setProps({ hasMedia: true, pending: { name: 'beach.png', sizeBytes: 1024 } });

    expect(document.activeElement).toBe(box(w).element);
  });

  it('moves focus to the stage when another file takes it over', async () => {
    const w = await mountFocused('slot-remove', { mediaKey: 'result' });

    await w.setProps({ mediaKey: 'source' });

    expect(document.activeElement).toBe(box(w).element);
  });

  describe('notices', () => {
    async function dismissFocusedNotice(hasMedia: boolean) {
      const isShown = ref(true);
      wrapper = mount(ToolStage, {
        props: { ...BASE_PROPS, hasMedia },
        slots: {
          ...FOCUS_SLOTS,
          notice: () =>
            isShown.value
              ? h('button', { 'data-testid': 'dismiss', onClick: () => (isShown.value = false) })
              : null,
        },
        attachTo: document.body,
      });
      const dismiss = wrapper.get<HTMLElement>('[data-testid="dismiss"]');
      dismiss.element.focus();
      await dismiss.trigger('click');
      return wrapper;
    }

    it('moves focus to the stage when a focused notice is dismissed', async () => {
      const w = await dismissFocusedNotice(true);

      expect(document.activeElement).toBe(box(w).element);
    });

    it('moves focus to the file button when the stage is empty', async () => {
      const w = await dismissFocusedNotice(false);

      expect(document.activeElement).toBe(w.get('[data-testid="slot-pick"]').element);
    });
  });

  it('moves focus to the stage when a job takes the focused control beside the heading', async () => {
    wrapper = mount(ToolStage, {
      props: BASE_PROPS,
      slots: { ...FOCUS_SLOTS, aside: '<button data-testid="slot-aside">Upload</button>' },
      attachTo: document.body,
    });
    await nextTick();
    wrapper.get<HTMLElement>('[data-testid="slot-aside"]').element.focus();

    await wrapper.setProps({ state: { phase: 'submitting' } });

    expect(document.activeElement).toBe(box(wrapper).element);
  });

  it('leaves focus alone when it is not on the stage', async () => {
    const w = await mountFocused('slot-generate');

    await w.setProps({ state: { phase: 'submitting' } });

    expect(document.activeElement).toBe(w.get('[data-testid="slot-generate"]').element);
  });
});

describe('ToolStage surfaces', () => {
  it.each([
    ['idle', false],
    ['queued', true],
  ])('while %s, the control beside the heading is inert: %s', async (phase, inert) => {
    wrapper = mount(ToolStage, {
      props: { ...BASE_PROPS, state: { phase } as MediaJobState },
      slots: { ...SLOTS, aside: '<button data-testid="slot-aside">Upload</button>' },
    });
    await nextTick();
    const layer = wrapper.get('[data-testid="slot-aside"]').element.parentElement!;

    expect(isInert(layer)).toBe(inert);
    expect(layer.classList).toContain(inert ? 'tw-opacity-0' : 'tw-opacity-100');
  });

  it('floats no overlay over a photo', async () => {
    const w = await mountStage();

    expect(has(w, 'slot-overlay')).toBe(false);
    expect(box(w).classes()).not.toContain('stage-box--paper');
    expect(w.get('[data-testid="tool-inspector"]').classes()).toContain('tw-bg-canvas');
  });

  it('keeps the drawing tools usable on idle paper', async () => {
    const w = await mountStage({ surface: 'paper' });

    expect(box(w).classes()).toContain('stage-box--paper');
    expect(overlayLayer(w).classList).toContain('tw-opacity-100');
    expect(isInert(overlayLayer(w))).toBe(false);
    expect(w.get('[data-testid="tool-inspector"]').classes()).not.toContain('tw-bg-canvas');
  });

  it('hides the tools and keeps the paper opaque while a job covers it', async () => {
    const w = await mountStage({ surface: 'paper', state: { phase: 'queued' } });

    expect(overlayLayer(w).classList).toContain('tw-opacity-0');
    expect(isInert(overlayLayer(w))).toBe(true);
    expect(mediaLayer(w).classList).toContain('tw-opacity-100');
    expect(isInert(mediaLayer(w))).toBe(true);
  });
});
