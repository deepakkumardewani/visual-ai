import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NoResults from '@/components/History/NoResults.vue';
import { useCollectionsStore } from '@/stores/collections';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

const push = vi.fn();

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({ push }),
  };
});

const mountWith = (totalCount: number) => mount(NoResults, { props: { totalCount } });

describe('NoResults', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    push.mockClear();
  });

  it('prompts create when a collection is still selected but nothing is left', async () => {
    useCollectionsStore().selectedCollectionId = 'c1';
    const wrapper = mountWith(0);
    expect(wrapper.text()).toContain('Nothing here yet');
    await wrapper.get('button').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: APP_SURFACE.CREATE });
  });

  it('shows the selected collection name when it is empty', () => {
    const collections = useCollectionsStore();
    collections.collections = [{ id: 'c1', name: 'Landscapes' } as never];
    collections.selectedCollectionId = 'c1';
    const wrapper = mountWith(1);
    expect(wrapper.text()).toContain('Landscapes is empty');
    expect(wrapper.text()).not.toContain('Nothing here yet');
  });

  it('falls back to a generic collection label when the id is unknown', () => {
    useCollectionsStore().selectedCollectionId = 'missing';
    expect(mountWith(1).text()).toContain('this collection is empty');
  });
});
