import { FeatureType } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

const isLoadingRef = ref(false);
const imagesRef = ref<{ aiImageUrl?: string }[]>([]);
const historyRef = ref<{ featureType: string }[]>([]);
const isReadyRef = ref(true);
const transformRunningRef = ref(false);

vi.mock('@/components/Dashboard/Canvas/StarterPromptsGrid.vue', () => ({
  default: {
    name: 'StarterPromptsGrid',
    template: '<div data-testid="starter-prompts-stub">Starters</div>',
  },
}));

vi.mock('@/components/Dashboard/Feed/UserGenerationsGrid.vue', () => ({
  default: {
    name: 'UserGenerationsGrid',
    template: '<div data-testid="user-generations-stub">History</div>',
  },
}));

vi.mock('@/stores/generate', () => ({
  useGenerateStore: () => ({
    isLoading: isLoadingRef,
    images: imagesRef,
    pendingTransforms: ref({}),
    isTransformInProgress: () => transformRunningRef.value,
  }),
}));

vi.mock('@/stores/user', () => ({
  useUserStore: () => ({
    history: historyRef,
    isReady: isReadyRef,
  }),
}));

import { useAppStore } from '@/stores/app';

import ResultCanvas from '@/components/Dashboard/Canvas/ResultCanvas.vue';

const TOOL_HINT = '[data-testid="tool-feed-empty"]';

function openTool(feature: FeatureType) {
  useAppStore().feature = feature;
}

describe('ResultCanvas', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    isLoadingRef.value = false;
    imagesRef.value = [];
    historyRef.value = [];
    isReadyRef.value = true;
    transformRunningRef.value = false;
  });

  it('shows starter prompts when idle with no saved generations', () => {
    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find('[data-testid="result-canvas"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="starter-prompts-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="user-generations-stub"]').exists()).toBe(false);
  });

  it('shows user generations when history has image items', () => {
    historyRef.value = [{ featureType: FeatureType.IMAGE }];

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find('[data-testid="user-generations-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="starter-prompts-stub"]').exists()).toBe(false);
  });

  it('keeps the generations feed mounted while loading so results stream in place', () => {
    isLoadingRef.value = true;

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find('[data-testid="user-generations-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="starter-prompts-stub"]').exists()).toBe(false);
  });

  it('shows a loading skeleton until user history is ready', () => {
    isReadyRef.value = false;

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find('[data-testid="result-canvas-loading"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="starter-prompts-stub"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="user-generations-stub"]').exists()).toBe(false);
  });

  it('shows the tool feed with a how-to hint when an image tool has no results yet', () => {
    openTool(FeatureType.REMOVE_BG);

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find('[data-testid="user-generations-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="starter-prompts-stub"]').exists()).toBe(false);
    expect(wrapper.get(TOOL_HINT).text()).toContain('transparent background');
  });

  it('hides the tool hint once the tool has results', () => {
    openTool(FeatureType.UPSCALE);
    historyRef.value = [{ featureType: FeatureType.UPSCALE }];

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find(TOOL_HINT).exists()).toBe(false);
  });

  it('hides the tool hint while the tool job is running', () => {
    openTool(FeatureType.COLORIZE);
    transformRunningRef.value = true;

    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find(TOOL_HINT).exists()).toBe(false);
  });

  it('never shows the tool hint on text-to-image', () => {
    const wrapper = mount(ResultCanvas, { global: { stubs: { BeforeAfter: true } } });

    expect(wrapper.find(TOOL_HINT).exists()).toBe(false);
  });
});
