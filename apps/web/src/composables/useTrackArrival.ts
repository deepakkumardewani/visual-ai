import { nextTick, watch, type Ref } from 'vue';
import { useRouter } from 'vue-router';

import type { MediaAssetDto } from '@visual-ai/shared';

import { toPlayerTrack } from '@/components/Library/trackRow';

import type { MediaJobState } from '@/composables/useMediaJob';

import { useAppStore } from '@/stores/app';
import { usePlayerStore } from '@/stores/player';

const LIBRARY_PATH = '/assets';

export interface TrackArrivalOptions {
  state: Readonly<Ref<MediaJobState>>;
  /** Holds the studio's track list. */
  stage: Readonly<Ref<HTMLElement | null>>;
}

/** What an audio studio does when its job finishes: load the player, say so, move focus. */
export function useTrackArrival({ state, stage }: TrackArrivalOptions) {
  const router = useRouter();
  const appStore = useAppStore();
  const player = usePlayerStore();

  /** Keyboard users land on the new track, unless they have already moved on to something else. */
  async function focusTrack(id: string) {
    const isIdle =
      document.activeElement === document.body ||
      document.activeElement?.matches('[data-testid="studio-generate"]');
    await nextTick();
    if (!isIdle) return;
    const rows = stage.value?.querySelectorAll<HTMLElement>('[data-asset-id]') ?? [];
    const row = Array.from(rows).find((element) => element.dataset.assetId === id);
    row?.querySelector('button')?.focus({ preventScroll: true });
  }

  function announce(asset: MediaAssetDto) {
    appStore.snackbarText = `“${asset.title}” is ready`;
    appStore.snackbarDetail = {
      tone: 'success',
      ...(asset.saved && {
        action: { label: 'Open', run: () => void router.push(LIBRARY_PATH) },
      }),
    };
    appStore.snackbar = true;
  }

  watch(
    () => (state.value.phase === 'succeeded' ? state.value.asset : null),
    (asset) => {
      if (!asset) return;
      // Never cut off what the user is listening to.
      if (player.status !== 'playing') player.prepare(toPlayerTrack(asset));
      announce(asset);
      void focusTrack(asset.id);
    },
  );
}
