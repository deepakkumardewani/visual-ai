import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { FeatureType } from '@/types';

import { OPEN_MOBILE_SETTINGS_KEY } from '@/composables/useMobileSettings';
import ToolFeedEmpty from '@/components/Dashboard/Canvas/ToolFeedEmpty.vue';
import { useAsideStore } from '@/stores/aside';
import { SOURCE_SAMPLE_COUNT, sourceSamples } from '@/utils/featureSamples';
import { TOOL_EMPTY_EXAMPLES } from '@/utils/toolEmptyExamples';
import { TRANSFORM_FEATURES } from '@/utils/transformFeatures';

const STAGED_ACTIONS = {
  [FeatureType.UPSCALE]: 'Upscale',
  [FeatureType.COLORIZE]: 'Colorize',
  [FeatureType.REMOVE_BG]: 'Remove background',
  [FeatureType.REVIVE]: 'Revive',
};
const reducedMotion = ref(false);

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useMediaQuery: () => reducedMotion,
}));

const BeforeAfterStub = {
  name: 'BeforeAfter',
  props: ['before', 'after', 'beforeLabel', 'afterLabel', 'fill', 'loading'],
  template: '<div data-testid="ba-stub" />',
};

function mountEmpty(feature: (typeof TRANSFORM_FEATURES)[number], openSettings?: () => void) {
  return mount(ToolFeedEmpty, {
    props: { feature },
    global: {
      plugins: [createPinia()],
      stubs: { BeforeAfter: BeforeAfterStub },
      provide: openSettings ? { [OPEN_MOBILE_SETTINGS_KEY as symbol]: openSettings } : {},
    },
  });
}

describe('ToolFeedEmpty', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    reducedMotion.value = false;
  });

  it.each(TRANSFORM_FEATURES)('shows its own example and one upload action for %s', (feature) => {
    const wrapper = mountEmpty(feature);
    const example = TOOL_EMPTY_EXAMPLES[feature];

    expect(wrapper.find('h3').text()).not.toBe('');
    expect(wrapper.text()).not.toContain('Your results will appear here');
    expect(wrapper.text()).not.toContain('Your creations');
    expect(wrapper.findComponent(BeforeAfterStub).props()).toMatchObject({
      before: example.before,
      after: example.after,
    });
    expect(wrapper.get('[data-testid="tool-feed-empty-upload"]').text()).toBe('Upload a photo');
  });

  it.each(TRANSFORM_FEATURES)('offers 2-3 labelled samples for %s', (feature) => {
    const buttons = mountEmpty(feature).findAll('[data-testid="tool-feed-empty-sample"]');
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    expect(buttons).toHaveLength(Math.min(SOURCE_SAMPLE_COUNT, sourceSamples(feature).length));
    for (const button of buttons) {
      expect(button.attributes('aria-label')).toMatch(/^Try sample: \S/);
      expect(button.get('img').attributes('alt')).not.toBe('');
    }
  });

  it('stages a clicked sample for the sidebar upload without generating', async () => {
    const blob = new Blob(['x'], { type: 'image/webp' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }));
    const wrapper = mountEmpty(FeatureType.UPSCALE);

    await wrapper.get('[data-testid="tool-feed-empty-sample"]').trigger('click');
    await flushPromises();

    const staged = useAsideStore().pendingFeatureImage;
    expect(staged).toBeInstanceOf(File);
    expect(staged?.type).toBe('image/webp');
    expect(wrapper.get('[role="status"]').text()).toContain('Photo added.');
    expect(wrapper.get('[role="status"]').text()).not.toMatch(/generate/i);
    expect(wrapper.get('[data-testid="tool-feed-empty-sample"]').attributes('aria-pressed')).toBe(
      'true',
    );
    vi.unstubAllGlobals();
  });

  it.each(TRANSFORM_FEATURES)('uses tool-neutral staged copy for %s', async (feature) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, blob: async () => new Blob(['x'], { type: 'image/webp' }) }),
    );
    const wrapper = mountEmpty(feature);

    await wrapper.get('[data-testid="tool-feed-empty-sample"]').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="status"]').text()).toContain(STAGED_ACTIONS[feature]);
    vi.unstubAllGlobals();
  });

  it('opens the mobile settings sheet from the staged notice', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, blob: async () => new Blob(['x'], { type: 'image/webp' }) }),
    );
    const openSettings = vi.fn();
    const wrapper = mountEmpty(FeatureType.REVIVE, openSettings);

    await wrapper.get('[data-testid="tool-feed-empty-sample"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-testid="tool-feed-empty-open-settings"]').trigger('click');

    expect(openSettings).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('hides the open-settings button when no dashboard provides the sheet', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, blob: async () => new Blob(['x'], { type: 'image/webp' }) }),
    );
    const wrapper = mountEmpty(FeatureType.REVIVE);

    await wrapper.get('[data-testid="tool-feed-empty-sample"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="tool-feed-empty-open-settings"]').exists()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('shows an error when a sample cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    const wrapper = mountEmpty(FeatureType.COLORIZE);

    await wrapper.get('[data-testid="tool-feed-empty-sample"]').trigger('click');
    await flushPromises();

    expect(useAsideStore().pendingFeatureImage).toBeNull();
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not load');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stages a dropped image and rejects a non-image', async () => {
    const wrapper = mountEmpty(FeatureType.REVIVE);
    const image = new File(['x'], 'old.png', { type: 'image/png' });
    const drop = wrapper.get('[data-testid="tool-feed-empty-drop"]');

    await drop.trigger('drop', {
      dataTransfer: {
        items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }],
        files: [image],
      },
    });
    expect(useAsideStore().pendingFeatureImage?.name).toBe('old.png');

    const input = wrapper.get<HTMLInputElement>('[data-testid="tool-feed-empty-input"]');
    Object.defineProperty(input.element, 'files', {
      value: [new File(['x'], 'doc.pdf', { type: 'application/pdf' })],
    });
    await input.trigger('change');
    expect(wrapper.get('[role="alert"]').text()).toContain('JPG, PNG, or WEBP');
  });

  it('uses a different heading per tool', () => {
    const headings = TRANSFORM_FEATURES.map((feature) => mountEmpty(feature).find('h3').text());
    expect(new Set(headings).size).toBe(TRANSFORM_FEATURES.length);
  });

  it('falls back to a static two-up under reduced motion', () => {
    reducedMotion.value = true;
    const wrapper = mountEmpty(FeatureType.REMOVE_BG);

    expect(wrapper.find('[data-testid="ba-stub"]').exists()).toBe(false);
    const stat = wrapper.get('[data-testid="tool-feed-empty-static"]');
    expect(stat.attributes('aria-label')).toBe(TOOL_EMPTY_EXAMPLES[FeatureType.REMOVE_BG].caption);
    expect(stat.findAll('img')).toHaveLength(2);
  });
});
