import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useMediaSurfaceTheme } from './useMediaSurfaceTheme';

const Host = defineComponent({
  setup() {
    useMediaSurfaceTheme();
    return () => h('div');
  },
});

describe('useMediaSurfaceTheme', () => {
  it('marks <html> on media routes only', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/create', component: Host },
        { path: '/library', component: Host, meta: { mediaSurface: true } },
      ],
    });
    await router.push('/library');
    const wrapper = mount(Host, { global: { plugins: [router] } });
    const isMarked = () => document.documentElement.hasAttribute('data-media-surface');
    expect(isMarked()).toBe(true);

    await router.push('/create');
    expect(isMarked()).toBe(false);
    wrapper.unmount();
  });
});
