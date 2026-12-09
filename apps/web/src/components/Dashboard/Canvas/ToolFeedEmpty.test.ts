import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { FeatureType } from '@/types';

import ToolFeedEmpty from '@/components/Dashboard/Canvas/ToolFeedEmpty.vue';
import { TOOL_EMPTY_EXAMPLES } from '@/utils/toolEmptyExamples';
import { TRANSFORM_FEATURES } from '@/utils/transformFeatures';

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

function mountEmpty(feature: (typeof TRANSFORM_FEATURES)[number]) {
  return mount(ToolFeedEmpty, {
    props: { feature },
    global: { stubs: { BeforeAfter: BeforeAfterStub } },
  });
}

describe('ToolFeedEmpty', () => {
  beforeEach(() => {
    reducedMotion.value = false;
  });

  it.each(TRANSFORM_FEATURES)('shows its own example, steps and hint for %s', (feature) => {
    const wrapper = mountEmpty(feature);
    const example = TOOL_EMPTY_EXAMPLES[feature];

    expect(wrapper.find('h3').text()).not.toBe('');
    expect(wrapper.text()).toContain('Your results will appear here.');
    expect(wrapper.findComponent(BeforeAfterStub).props()).toMatchObject({
      before: example.before,
      after: example.after,
    });
    const steps = wrapper.findAll('[data-testid="tool-feed-empty-steps"] li');
    expect(steps.map((step) => step.text().replace(/^\d/, ''))).toEqual(example.steps);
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
