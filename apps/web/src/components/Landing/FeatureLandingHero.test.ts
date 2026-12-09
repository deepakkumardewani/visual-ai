import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import FeatureLandingHero from '@/components/Landing/FeatureLandingHero.vue';
import type { FeatureLandingCopy } from '@/utils/featureLandings';
import { FeatureType } from '@/types';

const landing: FeatureLandingCopy = {
  path: '/text-to-image',
  feature: FeatureType.IMAGE,
  createPath: '/create/image',
  keyword: 'Text to image',
  navLabel: 'Generate',
  title: 'Text to image',
  description: 'Generate images from a prompt.',
  h1: 'Turn words into images',
  definition: 'Describe a scene and Visual AI generates a still.',
  lede: 'Describe a scene and get a still.',
  handles: ['One', 'Two', 'Three'],
  howHeading: 'How it works',
  steps: ['Write a prompt', 'Pick a model', 'Generate'],
  ctaLabel: 'Open generator',
  faqs: [],
};

describe('FeatureLandingHero', () => {
  it('renders the h1 and CTAs', () => {
    const wrapper = mount(FeatureLandingHero, {
      props: { landing, samples: undefined, costLabel: '2 credits' },
      global: {
        stubs: {
          LandingButton: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          FeatureStage: true,
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    });

    expect(wrapper.text()).toContain('Turn words into images');
    expect(wrapper.text()).toContain('Open generator');
    expect(wrapper.text()).toContain('See credit packs');
    expect(wrapper.text()).toContain('Describe a scene and get a still.');
    expect(wrapper.text()).toContain('2 credits per image, free daily credits, no card');
    expect(wrapper.findAll('h1')).toHaveLength(1);
  });

  it('renders the stage and forwards the hint key when samples exist', () => {
    const wrapper = mount(FeatureLandingHero, {
      props: {
        landing,
        samples: {
          kind: 'prompt',
          samples: [{ url: '/a.webp', prompt: 'a fox', aspectRatio: '1:1' }],
        },
        costLabel: '2 credits',
      },
      global: {
        stubs: {
          LandingButton: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          FeatureStage: {
            props: ['hintKey'],
            template: '<div class="stage-stub">{{ hintKey }}</div>',
          },
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    });
    expect(wrapper.find('#feature-stage').exists()).toBe(true);
    expect(wrapper.get('.stage-stub').text()).toBe(landing.feature);
  });

  it('focusSelected puts focus on the selected stage thumb, not body', async () => {
    const wrapper = mount(FeatureLandingHero, {
      attachTo: document.body,
      props: {
        landing,
        selected: 1,
        samples: {
          kind: 'prompt',
          samples: [
            { url: '/a.webp', prompt: 'a fox', aspectRatio: '1:1' },
            { url: '/b.webp', prompt: 'a owl', aspectRatio: '1:1' },
          ],
        },
        costLabel: '2 credits',
      },
      global: {
        stubs: {
          LandingButton: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    });

    await (wrapper.vm as unknown as { focusSelected: () => Promise<void> }).focusSelected();

    const active = document.activeElement as HTMLElement;
    expect(active).not.toBe(document.body);
    expect(active.getAttribute('role')).toBe('radio');
    expect(active.getAttribute('aria-checked')).toBe('true');
    wrapper.unmount();
  });
});
