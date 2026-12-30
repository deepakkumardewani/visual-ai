import { nextTick, watch, type Ref } from 'vue';
import { useRouter } from 'vue-router';

import type { MediaAssetDto } from '@visual-ai/shared';

import { toPlayerTrack } from '@/components/Library/trackRow';
import { UNSAVED_NOTICE_ATTR } from '@/components/Studio/studioFrameTokens';

import type { MediaJobState } from '@/composables/useMediaJob';
import { useReducedMotion } from '@/composables/useReducedMotion';

import { useAppStore } from '@/stores/app';
import { usePlayerStore } from '@/stores/player';

import { LIBRARY_PATH } from '@/utils/dashboardRoutes';

/** Sliders, radios and file inputs are left out: nobody loses their place in those. */
const TEXT_FIELD_SELECTOR =
  'textarea, [contenteditable="true"], input:not([type="range"], [type="radio"], [type="checkbox"], [type="file"])';

export interface ArrivalNotice {
  text: string;
  action: { label: string; run: () => void };
}

export interface TrackArrivalOptions {
  state: Readonly<Ref<MediaJobState>>;
  /** Holds the studio's track list. */
  stage: Readonly<Ref<HTMLElement | null>>;
  /** Replaces the "is ready" toast for results with a better next step (a video draft). */
  notice?: (asset: MediaAssetDto) => ArrivalNotice | undefined;
}

/** What a studio does when its job finishes: load the player (audio), say so, move focus. */
export function useTrackArrival({ state, stage, notice }: TrackArrivalOptions) {
  const router = useRouter();
  const appStore = useAppStore();
  const player = usePlayerStore();
  const prefersReducedMotion = useReducedMotion();

  /** Keyboard users land on the new track, unless they have already moved on to something else. */
  async function focusTrack(id: string) {
    const isIdle =
      document.activeElement === document.body ||
      document.activeElement?.matches('[data-testid="studio-generate"]');
    await nextTick();
    if (!isIdle) return;
    // A preview stage marks its result `data-arrival-id` and comes before the list.
    const rows =
      stage.value?.querySelectorAll<HTMLElement>('[data-arrival-id], [data-asset-id]') ?? [];
    const row = Array.from(rows).find(
      ({ dataset }) => dataset.arrivalId === id || dataset.assetId === id,
    );
    row?.querySelector('button')?.focus({ preventScroll: true });
  }

  /**
   * The user may have scrolled past the notice, and it holds the only way to the file. Never moves
   * the page under somebody who is typing.
   */
  async function revealUnsavedNotice() {
    if (document.activeElement?.matches(TEXT_FIELD_SELECTOR)) return;
    await nextTick();
    document.querySelector(`[${UNSAVED_NOTICE_ATTR}]`)?.scrollIntoView({
      behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }

  function announce(asset: MediaAssetDto) {
    const custom = notice?.(asset);
    const openLibrary = { label: 'Open', run: () => void router.push(LIBRARY_PATH) };
    const action = custom?.action ?? (asset.saved ? openLibrary : undefined);
    appStore.snackbarText = custom?.text ?? `“${asset.title}” is ready`;
    appStore.snackbarDetail = { tone: 'success', ...(action && { action }) };
    appStore.snackbar = true;
  }

  watch(
    () => (state.value.phase === 'succeeded' ? state.value.asset : null),
    (asset) => {
      if (!asset) return;
      // Never cut off what the user is listening to.
      if (asset.type === 'audio' && player.status !== 'playing')
        player.prepare(toPlayerTrack(asset));
      announce(asset);
      void focusTrack(asset.id);
      if (!asset.saved) void revealUnsavedNotice();
    },
  );
}
