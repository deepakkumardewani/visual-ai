import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

const route = { path: '/text-to-image' };
const usePageSeo = vi.fn((options: unknown) =>
  typeof options === 'function' ? options() : options,
);

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRoute: () => route,
  };
});

vi.mock('@/composables/usePageSeo', () => ({
  usePageSeo: (options: unknown) => usePageSeo(options),
}));

vi.mock('@/composables/useLenis', () => ({
  useLenis: () => undefined,
  scrollToSection: vi.fn(),
}));

import { scrollToSection } from '@/composables/useLenis';
import FeatureLanding from '@/pages/FeatureLanding.vue';

const stubs = {
  AmbientCanvas: { template: '<div class="ambient-stub" />' },
  LandingNav: { template: '<nav class="nav-stub" />' },
  FeatureLandingHero: {
    template: '<section class="hero-stub" />',
    props: ['landing', 'samples', 'costLabel', 'selected'],
  },
  FeatureLandingIntro: {
    template: '<section class="intro-stub" />',
    props: ['definition', 'handles'],
  },
  FeatureResultsWall: {
    template: '<section class="wall-stub" />',
    props: ['samples', 'selected'],
  },
  FeatureClosingCta: {
    template: '<section class="close-stub" />',
    props: ['ctaLabel', 'createPath', 'costLine', 'imageSrc'],
  },
  FeatureLandingSteps: {
    template: '<section class="steps-stub" />',
    props: ['sectionId', 'heading', 'headingId', 'steps'],
  },
  FaqSection: { template: '<div class="faq-stub" />', props: ['faqs', 'heading'] },
  FeatureLandingMore: { template: '<div class="more-stub" />', props: ['pages'] },
  LandingFooter: { template: '<footer class="footer-stub" />' },
};

describe('FeatureLanding', () => {
  it('renders feature sections for a known SEO path', () => {
    route.path = '/text-to-image';
    usePageSeo.mockClear();
    const wrapper = mount(FeatureLanding, { global: { stubs } });

    expect(wrapper.find('.fl').exists()).toBe(true);
    expect(wrapper.find('.hero-stub').exists()).toBe(true);
    expect(wrapper.find('.steps-stub').exists()).toBe(true);
    expect(wrapper.find('.faq-stub').exists()).toBe(true);

    const order = ['hero', 'intro', 'steps', 'wall', 'faq', 'close', 'more'].map((name) =>
      wrapper.html().indexOf(`${name}-stub`),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);

    const seo = usePageSeo.mock.results.at(-1)?.value as { title: string; jsonLd: unknown[] };
    expect(seo.title).toBeTruthy();
    expect(Array.isArray(seo.jsonLd)).toBe(true);
    expect(seo.jsonLd.length).toBeGreaterThan(0);
  });

  it('renders nothing when the path is unknown and noindexes the page', () => {
    route.path = '/not-a-feature';
    usePageSeo.mockClear();
    const wrapper = mount(FeatureLanding, { global: { stubs } });
    expect(wrapper.find('.fl').exists()).toBe(false);

    const seo = usePageSeo.mock.results.at(-1)?.value as { robots: string; title: string };
    expect(seo.robots).toBe('noindex, follow');
    expect(seo.title).toBe('Visual AI');
  });
});

describe('FeatureLanding nav anchors', () => {
  const FEATURE_PATHS = [
    '/photo-restorer',
    '/image-upscaler',
    '/colorize-photo',
    '/remove-background',
    '/text-to-image',
  ];

  it.each(FEATURE_PATHS)('every nav link on %s resolves to a section id', (path) => {
    route.path = path;
    const wrapper = mount(FeatureLanding, {
      attachTo: document.body,
      global: {
        stubs: {
          ...stubs,
          LandingNav: {
            name: 'LandingNav',
            props: ['links'],
            template: '<nav class="nav-stub" />',
          },
          FeatureLandingSteps: {
            props: ['sectionId', 'heading', 'headingId', 'steps'],
            template: '<section :id="sectionId" />',
          },
          FaqSection: { props: ['faqs', 'heading'], template: '<section id="faq" />' },
        },
      },
    });

    const links = wrapper.getComponent({ name: 'LandingNav' }).props('links') as { href: string }[];
    expect(links.length).toBeGreaterThan(0);
    for (const { href } of links) expect(document.querySelector(href)).not.toBeNull();
    wrapper.unmount();
  });

  it('moves focus to the stage once a results tile has scrolled it into view', async () => {
    route.path = '/remove-background';
    const focusSelected = vi.fn();
    const wrapper = mount(FeatureLanding, {
      global: {
        stubs: {
          ...stubs,
          FeatureLandingHero: {
            template: '<section class="hero-stub" />',
            props: ['landing', 'samples', 'costLabel', 'selected'],
            setup: (_: unknown, { expose }: { expose: (api: object) => void }) =>
              expose({ focusSelected }),
          },
          FeatureResultsWall: {
            emits: ['select'],
            template: '<button class="wall-tile" @click="$emit(\'select\', 2)" />',
          },
        },
      },
    });

    await wrapper.get('.wall-tile').trigger('click');
    const [target, options] = vi.mocked(scrollToSection).mock.calls.at(-1)!;
    expect(target).toBe('#feature-stage');
    expect(focusSelected).not.toHaveBeenCalled();
    options?.onComplete?.();
    expect(focusSelected).toHaveBeenCalledTimes(1);
  });
});
