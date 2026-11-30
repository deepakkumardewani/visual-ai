import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);

import { useFlag } from '@/composables/useFlag';
import { setFlags } from '@/test/flagsMock';

describe('useFlag', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('is true when the flag is on and false when off', () => {
    setFlags(['video']);
    expect(useFlag('video').value).toBe(true);
    expect(useFlag('song').value).toBe(false);
  });

  it('reacts when the flag changes', () => {
    setFlags('none');
    const video = useFlag('video');
    expect(video.value).toBe(false);
    setFlags(['video']);
    expect(video.value).toBe(true);
  });
});
