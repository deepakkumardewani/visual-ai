import { createPinia, setActivePinia } from 'pinia';
import { shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useHistoryStore } from '@/stores/history';

import LibraryPage from './LibraryPage.vue';

const auth = vi.hoisted(() => ({ isSignedIn: true }));
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }));

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'library', query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('LibraryPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const mountPage = (isSignedIn: boolean) => {
    auth.isSignedIn = isSignedIn;
    const historyStore = useHistoryStore();
    historyStore.mediaAssets = [{ id: 'loaded-earlier' }] as typeof historyStore.mediaAssets;
    const loadMedia = vi.spyOn(historyStore, 'loadMedia').mockResolvedValue();
    shallowMount(LibraryPage);
    return loadMedia;
  };

  it('refetches an already loaded list on open, so a job finished elsewhere appears', () => {
    expect(mountPage(true)).toHaveBeenCalledOnce();
  });

  it('asks for nothing when signed out', () => {
    expect(mountPage(false)).not.toHaveBeenCalled();
  });
});
