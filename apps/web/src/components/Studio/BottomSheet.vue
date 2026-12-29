<script lang="ts">
/**
 * `pill`: a pill's options at touch width (M2). `picker`: the model picker on mobile (M16).
 * `settings`: a tool's whole control set, rising from the bottom edge (sheetIn).
 */
export type BottomSheetMotion = 'pill' | 'picker' | 'settings';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SCRIM_CLASS = 'tw-transition-opacity tw-ease-studio-out-expo motion-reduce:tw-duration-fast';
const PANEL_CLASS =
  'tw-transition-[transform,opacity] tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast';

/** Lift and scale per motion row; reduced motion keeps only the opacity fade at 150ms. */
const PANEL_FROM: Record<BottomSheetMotion, string> = {
  pill: 'tw-opacity-0 tw-translate-y-1 tw-scale-[0.98] motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100',
  picker:
    'tw-opacity-0 tw-translate-y-3.5 tw-scale-[0.985] motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100',
  settings: 'tw-translate-y-full motion-reduce:tw-translate-y-0 motion-reduce:tw-opacity-0',
};
const PANEL_ENTER: Record<BottomSheetMotion, string> = {
  pill: 'tw-duration-studio-base',
  picker: 'tw-duration-studio-slow',
  settings: 'tw-duration-studio-slow',
};
const SCRIM_ENTER: Record<BottomSheetMotion, string> = {
  pill: 'tw-duration-studio-base',
  picker: 'tw-duration-studio-base',
  settings: 'tw-duration-studio-slow',
};
/** The scrim leaves with the panel. */
const LEAVE: Record<BottomSheetMotion, string> = {
  pill: 'tw-duration-200',
  picker: 'tw-duration-200',
  settings: 'tw-duration-studio-base',
};
</script>

<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';

import { useFocusTrap } from '@/composables/useFocusTrap';

const props = withDefaults(
  defineProps<{
    /** Accessible name of the sheet (and of its close control). */
    label: string;
    motion?: BottomSheetMotion;
    /** Replaces the default padded surface (the picker lays out its own panes). */
    bodyClass?: string;
    /** id on the dialog, for the opener's aria-controls. */
    panelId?: string;
  }>(),
  { motion: 'pill', bodyClass: 'tw-px-3 tw-pb-6', panelId: undefined },
);

const open = defineModel<boolean>('open', { required: true });

const panelRef = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;

const panelEnterClass = computed(() => `${PANEL_CLASS} ${PANEL_ENTER[props.motion]}`);

function close() {
  open.value = false;
}

useFocusTrap(panelRef, open);

onKeyStroke('Escape', (event) => {
  if (!open.value) return;
  event.preventDefault();
  close();
});

/** The page can be rebuilt behind an open sheet; the new opener names this sheet too. */
function returnFocus() {
  const target = opener?.isConnected
    ? opener
    : props.panelId &&
      document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(props.panelId)}"]`);
  if (target) target.focus();
  opener = null;
}

watch(open, async (isOpen) => {
  if (isOpen) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await nextTick();
    const first = panelRef.value?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (first ?? panelRef.value)?.focus();
    return;
  }
  returnFocus();
});
</script>

<template>
  <Teleport to="body">
    <Transition
      :enter-active-class="`${SCRIM_CLASS} ${SCRIM_ENTER[motion]}`"
      :leave-active-class="`${SCRIM_CLASS} ${LEAVE[motion]}`"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="open"
        data-testid="bottom-sheet-scrim"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.45)]"
        aria-hidden="true"
        @click="close"
      />
    </Transition>
    <Transition
      :enter-active-class="panelEnterClass"
      :leave-active-class="`${PANEL_CLASS} ${LEAVE[motion]}`"
      :enter-from-class="PANEL_FROM[motion]"
      :leave-to-class="PANEL_FROM[motion]"
    >
      <div
        v-if="open"
        :id="panelId"
        ref="panelRef"
        role="dialog"
        aria-modal="true"
        :aria-label="label"
        tabindex="-1"
        data-testid="bottom-sheet"
        class="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-50 tw-flex tw-max-h-[88dvh] tw-origin-bottom tw-flex-col tw-overflow-hidden tw-rounded-t-card-lg tw-border tw-border-b-0 tw-border-hairline tw-bg-canvas tw-pb-[env(safe-area-inset-bottom,0px)] tw-font-body tw-text-ink-primary tw-shadow-elevated focus:tw-outline-none"
      >
        <!-- The grab handle doubles as a large close target for thumbs. -->
        <button
          type="button"
          :aria-label="`Close ${label}`"
          data-testid="bottom-sheet-handle"
          class="tw-group/handle tw-flex tw-h-6 tw-w-full tw-shrink-0 tw-items-center tw-justify-center tw-border-0 tw-bg-transparent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent"
          @click="close"
        >
          <span
            class="tw-h-1 tw-w-10 tw-rounded-full tw-bg-ink-faint/50 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover/handle:tw-scale-x-110 group-active/handle:tw-scale-x-90 motion-reduce:tw-transition-none motion-reduce:group-hover/handle:tw-scale-x-100 motion-reduce:group-active/handle:tw-scale-x-100"
            aria-hidden="true"
          />
        </button>
        <div
          class="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overscroll-contain"
          :class="bodyClass"
        >
          <slot :close="close" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
