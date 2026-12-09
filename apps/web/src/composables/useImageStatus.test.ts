import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';

import { useImageStatus } from '@/composables/useImageStatus';

describe('useImageStatus', () => {
  it('starts loading for a src and errors right away without one', () => {
    expect(useImageStatus('https://x/a.png').status.value).toBe('loading');
    expect(useImageStatus('').status.value).toBe('error');
    expect(useImageStatus(null).status.value).toBe('error');
    expect(useImageStatus(undefined).status.value).toBe('error');
  });

  it('settles on load and on error', () => {
    const loaded = useImageStatus('https://x/a.png');
    loaded.onLoad();
    expect(loaded.status.value).toBe('loaded');

    const failed = useImageStatus('https://x/a.png');
    failed.onError();
    expect(failed.status.value).toBe('error');
  });

  it('resets to loading when the src changes, even after an error', async () => {
    const src = ref('https://x/a.png');
    const { status, onError } = useImageStatus(src);
    onError();

    src.value = 'https://x/b.png';
    await nextTick();
    expect(status.value).toBe('loading');

    src.value = '';
    await nextTick();
    expect(status.value).toBe('error');
  });
});
