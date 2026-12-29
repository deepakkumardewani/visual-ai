import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';

import ComingSoonPanel from '@/components/ComingSoon/ComingSoonPanel.vue';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

const RouterLinkStub = defineComponent({
  props: { to: { type: Object, required: true } },
  setup:
    (props, { slots }) =>
    () =>
      h('a', { 'data-to': JSON.stringify(props.to) }, slots.default?.()),
});

function mountPanel() {
  return mount(ComingSoonPanel, {
    props: { studio: 'song', label: 'Song studio', tagline: 'Songs.', poster: '/intro/x.webp' },
    global: { stubs: { 'router-link': RouterLinkStub } },
  });
}

describe('ComingSoonPanel', () => {
  it('says the studio is coming soon, with its tagline and an honest credits note', () => {
    const wrapper = mountPanel();

    expect(wrapper.get('h1').text()).toBe('Song studio is coming soon');
    expect(wrapper.text()).toContain('Songs.');
    expect(wrapper.text()).toContain('Nothing here costs credits yet');
  });

  it('links back to Image', () => {
    const link = mountPanel().get('[data-testid="studio-placeholder-back"]');

    expect(link.text()).toBe('Back to Image');
    expect(JSON.parse(link.attributes('data-to')!)).toEqual({ name: APP_SURFACE.CREATE });
  });

  it('scopes the accent to the given studio', () => {
    const shell = mountPanel().get('[data-testid="studio-shell"]');

    expect(shell.attributes('data-studio')).toBe('song');
  });

  it('puts the described poster on the stage', () => {
    const poster = mountPanel().get(
      '[data-testid="studio-result"] [data-testid="studio-placeholder-poster"]',
    );

    expect(poster.attributes('src')).toBe('/intro/x.webp');
    expect(poster.attributes('alt')).toBe('Illustration for Song studio, coming soon');
  });

  it('draws no dashed border', () => {
    expect(mountPanel().html()).not.toContain('border-dashed');
  });
});
