<script setup lang="ts">
/**
 * The one studio layout. At 1024px and up: a composer column at the composer-width token and a
 * stage that fills the rest, each scrolling on its own inside a viewport-tall frame that ends
 * above the bottom player. Below 1024px: one column with a Create / Library switch (both panes
 * stay mounted so composer state survives a tab change) and an optional sticky mobile bar.
 * `state` comes from useStudioLayout: a quiet loading stage, the centered hero, or the split.
 */
import { useMediaQuery } from '@vueuse/core';
import { computed, nextTick, useSlots, useTemplateRef, watch } from 'vue';

import {
  DOCK_SOURCE_ATTR,
  DOCK_TARGET_ATTR,
  FOCUS_PREFERRED_ATTR,
  FOCUS_TARGET_ATTR,
  STUDIO_TAB,
  type StudioAccent,
  type StudioTab,
} from '@/components/Studio/studioFrameTokens';
import { useMotion } from '@/composables/useDashboardMotion';
import { STUDIO_LAYOUT_STATE, type StudioLayoutState } from '@/composables/useStudioLayout';

import { BREAKPOINT } from '@/utils/layout';
import { MOTION_EASE, MOTION_STAGGER_MS } from '@/utils/motionTokens';

const DOCK_SCALE = 1.06;
const DOCK_START_OPACITY = 0.6;
const PANE_SHIFT_PX = 24;
// Quiet first-load placeholder rows: still, no shimmer.
const QUIET_ROW_COUNT = 5;

const props = withDefaults(
  defineProps<{
    studio: StudioAccent;
    state?: StudioLayoutState;
    /** Below 1024px, split into Create / Library tabs. Off stacks both panes (legacy screens). */
    mobileTabs?: boolean;
    /** Tab label for the stage pane below 1024px. */
    stageLabel?: string;
    /** Status line of the quiet loading stage. */
    loadingLabel?: string;
    /** A job is running; when one starts below 1024px the switch follows it to the stage. */
    busy?: boolean;
  }>(),
  {
    state: STUDIO_LAYOUT_STATE.split,
    mobileTabs: true,
    busy: false,
    stageLabel: 'Library',
    loadingLabel: 'Loading your library',
  },
);

const tab = defineModel<StudioTab>('tab', { default: STUDIO_TAB.create });

const slots = useSlots();
const motion = useMotion();

const heroEl = useTemplateRef<HTMLElement>('hero');
const composerEl = useTemplateRef<HTMLElement>('composer');
const stageEl = useTemplateRef<HTMLElement>('stage');

const hasStage = computed(() => Boolean(slots.stage));
const showTabs = computed(() => props.mobileTabs && hasStage.value);
const isBelowDesktop = useMediaQuery(`(max-width: ${BREAKPOINT.DESKTOP_MIN - 1}px)`);
/** The switch is on screen: tabs enabled and the viewport is below 1024px. */
const tabsActive = computed(() => showTabs.value && isBelowDesktop.value);
const isLoading = computed(() => props.state === STUDIO_LAYOUT_STATE.loading);

// The mockup follows a new job in the stage (generating / success at 375), which also keeps
// result toasts clear of the sticky Generate bar.
watch(
  () => props.busy,
  (isBusy) => {
    if (isBusy && tabsActive.value) tab.value = STUDIO_TAB.library;
  },
);

/** Pane hidden below 1024px by the switch; desktop always shows both. */
function hiddenOnMobile(pane: StudioTab) {
  return showTabs.value && tab.value !== pane ? 'max-lg:tw-hidden' : '';
}

function fade(el: HTMLElement | null, options: { duration: number; delay?: number }) {
  el?.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: options.duration,
    delay: options.delay ?? 0,
    easing: MOTION_EASE,
    fill: 'backwards',
  });
}

/** M18 + M19: the hero composer settles into the left column, then the stage slides in. */
function dock(sourceRect: DOMRect | undefined) {
  const column = composerEl.value;
  if (!column) return;
  const duration = motion.duration('slow');
  if (!motion.allowTransforms.value || !sourceRect) {
    fade(column, { duration });
    fade(stageEl.value, { duration });
    return;
  }
  const target = column.querySelector(`[${DOCK_TARGET_ATTR}]`) ?? column;
  const targetRect = target.getBoundingClientRect();
  const dx = sourceRect.left - targetRect.left;
  const dy = sourceRect.top - targetRect.top;
  column.animate(
    [
      {
        opacity: DOCK_START_OPACITY,
        transform: `translate(${dx}px, ${dy}px) scale(${DOCK_SCALE})`,
      },
      { opacity: 1, transform: 'none' },
    ],
    { duration, easing: MOTION_EASE, fill: 'backwards' },
  );
  stageEl.value?.animate(
    [
      { opacity: 0, transform: `translateX(${PANE_SHIFT_PX}px)` },
      { opacity: 1, transform: 'none' },
    ],
    { duration, delay: MOTION_STAGGER_MS.min, easing: MOTION_EASE, fill: 'backwards' },
  );
}

/** M20: loading resolves with a plain cross-fade into whatever replaced it. */
function settleFromLoading(next: StudioLayoutState) {
  const duration = motion.duration('slow');
  if (next === STUDIO_LAYOUT_STATE.hero) fade(heroEl.value, { duration });
  else fade(stageEl.value, { duration });
}

/** The hero and the split each draw their own stage, so the control that was focused may be gone. */
function restoreFocus(previous: Element | null) {
  if (!previous || previous.isConnected) return;
  // Something else has already taken it.
  if (document.activeElement !== document.body) return;
  const area = composerEl.value ?? heroEl.value;
  const target = area?.querySelector<HTMLElement>(`[${FOCUS_TARGET_ATTR}]`);
  target?.querySelector<HTMLElement>(`[${FOCUS_PREFERRED_ATTR}]`)?.focus({ preventScroll: true });
  // Still nowhere when there is no such control, or it cannot take focus.
  if (document.activeElement === document.body) target?.focus({ preventScroll: true });
}

// Pre-flush so the hero composer is still in the DOM when its rect and focus are read.
watch(
  () => props.state,
  async (next, previous) => {
    const sourceRect = heroEl.value
      ?.querySelector(`[${DOCK_SOURCE_ATTR}]`)
      ?.getBoundingClientRect();
    const focused = document.activeElement;
    await nextTick();
    restoreFocus(focused);
    if (previous === STUDIO_LAYOUT_STATE.loading) settleFromLoading(next);
    else if (previous === STUDIO_LAYOUT_STATE.hero && next === STUDIO_LAYOUT_STATE.split) {
      dock(sourceRect);
    }
  },
);

// M24: the incoming pane fades in; reduced motion swaps instantly.
watch(tab, async (next) => {
  if (!motion.allowTransforms.value || !tabsActive.value) return;
  await nextTick();
  fade(next === STUDIO_TAB.create ? composerEl.value : stageEl.value, {
    duration: motion.duration('base'),
  });
});

function selectTab(next: StudioTab) {
  tab.value = next;
}

/** Arrow keys move between the two tabs (WAI-ARIA tabs pattern). */
function onTabKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const next = tab.value === STUDIO_TAB.create ? STUDIO_TAB.library : STUDIO_TAB.create;
  selectTab(next);
  const list = event.currentTarget as HTMLElement;
  void nextTick(() => list.querySelector<HTMLElement>(`[data-studio-tab="${next}"]`)?.focus());
}

/**
 * From 640 to 767px App.vue shrinks a page to the space under its header. The panes only scroll from
 * 1024px, so shrinking would slide the stage over the composer: fill that space, never less.
 */
const KEEP_HEIGHT_CLASS = 'sm:max-md:!tw-flex-[1_0_auto]';
</script>

<template>
  <div
    :data-studio="studio"
    :data-state="state"
    data-testid="studio-frame"
    :class="KEEP_HEIGHT_CLASS"
    class="tw-relative tw-flex tw-w-full tw-min-w-0 tw-flex-col tw-bg-canvas max-lg:tw-overflow-x-clip lg:tw-h-[calc(100dvh-var(--app-header-h,theme(spacing.16))-var(--tw-player-offset))]"
  >
    <section
      v-if="state === STUDIO_LAYOUT_STATE.hero"
      ref="hero"
      data-testid="studio-hero-area"
      class="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col lg:tw-overflow-y-auto"
    >
      <slot name="hero" />
    </section>

    <template v-else>
      <div v-if="showTabs" class="tw-px-4 tw-pt-3 lg:tw-hidden">
        <div
          role="tablist"
          aria-label="Studio view"
          data-testid="studio-tabs"
          class="tw-flex tw-w-full tw-rounded-full tw-bg-surface-2 tw-p-[0.1875rem]"
          @keydown="onTabKeydown"
        >
          <button
            v-for="pane in [STUDIO_TAB.create, STUDIO_TAB.library]"
            :key="pane"
            type="button"
            role="tab"
            :data-studio-tab="pane"
            :aria-selected="tab === pane"
            :aria-controls="`studio-pane-${studio}-${pane}`"
            :tabindex="tab === pane ? 0 : -1"
            class="tw-inline-flex tw-h-11 tw-flex-1 tw-items-center tw-justify-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-text-[0.84375rem] tw-font-medium tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-[0.96] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-selected:tw-bg-canvas aria-selected:tw-text-ink-primary aria-selected:tw-shadow-sm aria-selected:tw-ring-1 aria-selected:tw-ring-inset aria-selected:tw-ring-hairline motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
            @click="selectTab(pane)"
          >
            <svg
              class="tw-size-4 tw-shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <template v-if="pane === STUDIO_TAB.create">
                <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z" />
                <path d="M13.5 7l3 3" />
              </template>
              <template v-else>
                <path d="M9 6h11M9 12h11M9 18h11" />
                <circle cx="4.8" cy="6" r="1" fill="currentColor" />
                <circle cx="4.8" cy="12" r="1" fill="currentColor" />
                <circle cx="4.8" cy="18" r="1" fill="currentColor" />
              </template>
            </svg>
            {{ pane === STUDIO_TAB.create ? 'Create' : stageLabel }}
          </button>
        </div>
      </div>

      <div
        class="tw-grid tw-min-h-0 tw-flex-1 tw-grid-cols-1"
        :class="
          hasStage
            ? 'lg:tw-grid-cols-[var(--tw-composer-width)_minmax(0,1fr)]'
            : 'lg:tw-grid-cols-[minmax(0,var(--tw-composer-width))] lg:tw-justify-center'
        "
      >
        <section
          :id="`studio-pane-${studio}-create`"
          ref="composer"
          data-testid="studio-compose"
          :role="showTabs ? 'tabpanel' : undefined"
          class="tw-min-h-0 tw-min-w-0 tw-px-4 tw-pb-6 tw-pt-4 lg:tw-overflow-y-auto lg:tw-px-7 lg:tw-pb-10 lg:tw-pt-7"
          :class="[
            hiddenOnMobile(STUDIO_TAB.create),
            hasStage && 'lg:tw-border-0 lg:tw-border-r lg:tw-border-solid lg:tw-border-hairline',
          ]"
        >
          <slot name="composer" />
        </section>

        <section
          v-if="hasStage"
          :id="`studio-pane-${studio}-library`"
          ref="stage"
          data-testid="studio-result"
          :role="showTabs ? 'tabpanel' : undefined"
          class="tw-min-h-0 tw-min-w-0 tw-px-4 tw-pb-7 tw-pt-5 tw-bg-surface-1 lg:tw-overflow-y-auto lg:tw-px-8 lg:tw-pb-10 lg:tw-pt-6"
          :class="hiddenOnMobile(STUDIO_TAB.library)"
        >
          <div v-if="isLoading" data-testid="studio-quiet-loading">
            <slot name="loading-header" />
            <p
              role="status"
              class="tw-m-0 tw-mb-3 tw-flex tw-items-center tw-gap-2 tw-text-[0.84375rem] tw-text-ink-muted"
            >
              <svg
                class="tw-size-4 tw-shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 7.5V12l3 2" />
              </svg>
              {{ loadingLabel }}
            </p>
            <slot name="loading-rows">
              <div class="tw-grid tw-gap-2.5" aria-hidden="true">
                <div
                  v-for="row in QUIET_ROW_COUNT"
                  :key="row"
                  class="tw-h-[4.25rem] tw-rounded-card tw-bg-surface-2"
                />
              </div>
            </slot>
          </div>
          <slot v-else name="stage" />
        </section>
      </div>

      <div
        v-if="$slots['mobile-bar']"
        class="tw-sticky tw-bottom-[var(--tw-player-offset)] tw-z-10 lg:tw-hidden"
        :class="hiddenOnMobile(STUDIO_TAB.create)"
      >
        <slot name="mobile-bar" />
      </div>
    </template>
  </div>
</template>
