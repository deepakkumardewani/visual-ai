import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NoResults from '@/components/History/NoResults.vue';
import { useCollectionsStore } from '@/stores/collections';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

const push = vi.fn();

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({ push }),
  };
});

describe('NoResults', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    push.mockClear();
  });

  it('prompts create when history is empty', async () => {
    const user = useUserStore();
    user.history = [];
    const wrapper = mount(NoResults, { props: { isFavorites: false, groupedHistory: [] } });
    expect(wrapper.text()).toContain('Nothing here yet');
    await wrapper.get('button').trigger('click');
    expect(push).toHaveBeenCalled();
  });

  it('shows favorites empty copy', () => {
    const user = useUserStore();
    user.history = [];
    const wrapper = mount(NoResults, { props: { isFavorites: true, groupedHistory: [] } });
    expect(wrapper.text()).toContain('No favorites yet');
  });

  it('shows "No favorites yet" when images exist but none are favorited', () => {
    const user = useUserStore();
    user.history = [{ _id: '1', isFavorite: false } as never];
    const wrapper = mount(NoResults, { props: { isFavorites: true, groupedHistory: [] } });
    expect(wrapper.text()).toContain('No favorites yet');
    expect(wrapper.text()).not.toContain('No favorites match');
  });

  it('shows "No favorites match" when favorites exist but filters hide them', () => {
    const user = useUserStore();
    user.history = [{ _id: '1', isFavorite: true } as never];
    const wrapper = mount(NoResults, { props: { isFavorites: true, groupedHistory: [] } });
    expect(wrapper.text()).toContain('No favorites match');
  });

  it('shows filter empty copy when history exists', () => {
    const user = useUserStore();
    user.history = [{ _id: '1' } as never];
    const wrapper = mount(NoResults, { props: { isFavorites: false, groupedHistory: [] } });
    expect(wrapper.text()).toContain('No results match your filters.');
  });

  it('favorites empty state offers a Go to Create action that navigates', async () => {
    const user = useUserStore();
    user.history = [{ _id: '1', isFavorite: false } as never];
    const wrapper = mount(NoResults, { props: { isFavorites: true, groupedHistory: [] } });
    expect(wrapper.find('[data-testid="favorites-empty"]').exists()).toBe(true);
    await wrapper.get('[data-testid="favorites-empty"] button').trigger('click');
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('does not show the favorites empty state when favorites are listed', () => {
    const user = useUserStore();
    user.history = [{ _id: '1', isFavorite: true } as never];
    const wrapper = mount(NoResults, {
      props: { isFavorites: true, groupedHistory: [{ date: 'today' }] },
    });
    expect(wrapper.text()).toBe('');
  });

  it('shows the selected collection name when it is empty', () => {
    const user = useUserStore();
    user.history = [{ _id: '1' } as never];
    const collections = useCollectionsStore();
    collections.collections = [{ id: 'c1', name: 'Landscapes' } as never];
    collections.selectedCollectionId = 'c1';
    const wrapper = mount(NoResults, { props: { isFavorites: false, groupedHistory: [] } });
    expect(wrapper.text()).toContain('Landscapes is empty');
  });

  it('falls back to a generic collection label when the id is unknown', () => {
    const user = useUserStore();
    user.history = [{ _id: '1' } as never];
    const collections = useCollectionsStore();
    collections.selectedCollectionId = 'missing';
    const wrapper = mount(NoResults, { props: { isFavorites: false, groupedHistory: [] } });
    expect(wrapper.text()).toContain('this collection is empty');
  });

  it('uses totalCount over image history to decide the empty state', () => {
    const user = useUserStore();
    user.history = [];
    const wrapper = mount(NoResults, {
      props: { isFavorites: false, groupedHistory: [], totalCount: 3 },
    });
    expect(wrapper.text()).toContain('No results match your filters.');
    expect(wrapper.text()).not.toContain('Nothing here yet');
  });

  it('"No favorites match" offers Clear search only when a search is active', async () => {
    const user = useUserStore();
    user.history = [{ _id: '1', isFavorite: true }] as never;
    const history = useHistoryStore();
    const wrapper = mount(NoResults, { props: { isFavorites: true, groupedHistory: [] } });
    expect(wrapper.find('[data-testid="favorites-clear-search"]').exists()).toBe(false);
    history.searchQuery = 'zebra';
    await wrapper.vm.$nextTick();
    await wrapper.get('[data-testid="favorites-clear-search"]').trigger('click');
    expect(history.searchQuery).toBe('');
    expect(wrapper.find('[data-testid="favorites-clear-search"]').exists()).toBe(false);
  });
});
