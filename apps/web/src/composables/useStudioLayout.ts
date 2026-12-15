import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';

export const STUDIO_LAYOUT_STATE = {
  loading: 'loading',
  hero: 'hero',
  split: 'split',
} as const;

export type StudioLayoutState = (typeof STUDIO_LAYOUT_STATE)[keyof typeof STUDIO_LAYOUT_STATE];

export interface StudioLayoutOptions {
  /** Which studio this layout belongs to (e.g. "music"); intro tracking is per studio. */
  studio: string;
  generationsCount: MaybeRefOrGetter<number>;
  /** True once the generations list has finished loading, so an empty list is trustworthy. */
  loadComplete: MaybeRefOrGetter<boolean>;
  jobActive: MaybeRefOrGetter<boolean>;
}

// In-memory only: the intro plays once per studio per app session, never on a revisit.
const introducedStudios = new Set<string>();

/** Test helper: forget which studios have already shown their intro. */
export function resetStudioIntros() {
  introducedStudios.clear();
}

/**
 * Loading / hero / split state for a studio page. One instance lives for one visit.
 * Hero shows only when loaded with zero generations and no job has started this visit;
 * once split, the visit stays split (a failed first job keeps the user in the studio).
 */
export function useStudioLayout(options: StudioLayoutOptions) {
  const hasSplit = ref(false);
  const playIntro = ref(false);

  const state = computed<StudioLayoutState>(() => {
    if (!toValue(options.loadComplete)) return STUDIO_LAYOUT_STATE.loading;
    const shouldSplit =
      hasSplit.value || toValue(options.jobActive) || toValue(options.generationsCount) > 0;
    return shouldSplit ? STUDIO_LAYOUT_STATE.split : STUDIO_LAYOUT_STATE.hero;
  });

  watch(
    state,
    (current, previous) => {
      if (current === STUDIO_LAYOUT_STATE.loading) return;
      if (current === STUDIO_LAYOUT_STATE.split) hasSplit.value = true;
      // First resolved state of this visit decides whether the intro plays.
      if (previous === undefined || previous === STUDIO_LAYOUT_STATE.loading) {
        const firstTime = !introducedStudios.has(options.studio);
        playIntro.value = firstTime && current === STUDIO_LAYOUT_STATE.hero;
        introducedStudios.add(options.studio);
      }
    },
    { immediate: true, flush: 'sync' },
  );

  return { state, playIntro };
}
