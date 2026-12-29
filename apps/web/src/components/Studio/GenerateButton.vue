<script lang="ts">
const GENERATE_LABEL = 'Generate';
</script>

<script setup lang="ts">
/**
 * The one studio Generate button. Its label never changes and its box never resizes between
 * idle, busy and disabled (R85), so the composer around it does not jump when a job starts.
 * Jobs at or above the expensive threshold ask for confirmation first.
 */
import { computed, nextTick, ref } from 'vue';

import { EXPENSIVE_JOB_CREDITS } from '@visual-ai/shared';

import ConfirmChainActionDialog from '@/components/Dialogs/ConfirmChainActionDialog.vue';
import CreditCostBadge from '@/components/primitives/CreditCostBadge.vue';

defineOptions({ inheritAttrs: false });

const CONFIRM_DIALOG_SELECTOR = '[aria-labelledby="chain-confirm-title"]';
const CANCEL_BUTTON_SELECTOR = '.modal-btn--ghost';

const props = withDefaults(
  defineProps<{
    cost: number;
    /** Blocks generating; the button stays focusable so `describedBy` can explain why. */
    disabled?: boolean;
    /** Id of the element that explains why Generate is blocked or will not run. */
    describedBy?: string;
    busy?: boolean;
    /** Fill the row (mobile bar): label left, cost right. */
    block?: boolean;
    /** The tool's own verb, e.g. "Watermark"; one label per screen, never per state. */
    label?: string;
  }>(),
  {
    disabled: false,
    describedBy: undefined,
    busy: false,
    block: false,
    label: GENERATE_LABEL,
  },
);

const emit = defineEmits<{ generate: [] }>();

const confirmOpen = ref(false);
const isInactive = computed(() => props.disabled || props.busy);
const needsConfirm = computed(() => props.cost >= EXPENSIVE_JOB_CREDITS);

// Focus lands on Cancel so an expensive job is never confirmed by a stray Enter.
async function focusCancel() {
  await nextTick();
  // Two frames: AppModal focuses its own panel in a rAF, which would otherwise win.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      document
        .querySelector(CONFIRM_DIALOG_SELECTOR)
        ?.querySelector<HTMLElement>(CANCEL_BUTTON_SELECTOR)
        ?.focus();
    }),
  );
}

function onClick() {
  if (isInactive.value) return;
  if (!needsConfirm.value) {
    emit('generate');
    return;
  }
  confirmOpen.value = true;
  void focusCancel();
}

function onConfirm() {
  confirmOpen.value = false;
  emit('generate');
}
</script>

<template>
  <button
    v-bind="$attrs"
    type="button"
    data-testid="studio-generate"
    :aria-disabled="disabled || undefined"
    :aria-busy="busy || undefined"
    :aria-describedby="describedBy"
    class="tw-relative tw-isolate tw-inline-flex tw-h-11 tw-min-w-max tw-shrink-0 tw-items-center tw-gap-2.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-accent tw-pl-5 tw-pr-2 tw-text-[0.9375rem] tw-font-semibold tw-text-on-accent tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-canvas/15 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:-tw-translate-y-px hover:before:tw-opacity-100 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-40 aria-disabled:hover:tw-translate-y-0 aria-disabled:hover:before:tw-opacity-0 aria-disabled:active:tw-scale-100 aria-busy:tw-cursor-progress aria-busy:tw-opacity-80 motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
    :class="block ? 'tw-w-full tw-justify-between' : 'tw-justify-center'"
    @click="onClick"
  >
    {{ label }}
    <CreditCostBadge
      :cost="cost"
      class="tw-h-7 !tw-rounded-full !tw-px-2.5 tw-text-[0.8125rem] tw-tabular-nums"
    />
  </button>
  <ConfirmChainActionDialog
    :open="confirmOpen"
    :action-name="label"
    for-generate
    :credit-cost="cost"
    @close="confirmOpen = false"
    @confirm="onConfirm"
  />
</template>
