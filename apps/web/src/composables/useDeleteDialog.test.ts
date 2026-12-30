import type { MediaAssetDto } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useDeleteDialog } from '@/composables/useDeleteDialog';

import { usePlayerStore } from '@/stores/player';

const asset = { id: 'a1', title: 'Rain', type: 'audio' } as MediaAssetDto;

async function confirm(isDeleted: boolean) {
  const closeIfPlaying = vi.spyOn(usePlayerStore(), 'closeIfPlaying');
  const dialog = useDeleteDialog({ remove: async () => isDeleted, planFocus: () => vi.fn() });
  dialog.pendingDelete.value = asset;
  await dialog.confirmDelete(new Event('click'));
  return closeIfPlaying;
}

describe('useDeleteDialog and the player (R79)', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('lets go of a deleted track', async () => {
    expect(await confirm(true)).toHaveBeenCalledExactlyOnceWith('a1');
  });

  it('keeps the track when the delete fails', async () => {
    expect(await confirm(false)).not.toHaveBeenCalled();
  });
});
