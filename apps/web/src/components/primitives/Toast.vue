<script setup lang="ts">
import { nextTick, onBeforeUnmount, useTemplateRef, watch } from 'vue';

import { faCheck } from '@/plugins/icons';

const visible = defineModel<boolean>({ default: false });

const props = withDefaults(
  defineProps<{
    timeout?: number;
    text?: string;
    /** `success` leads with a check icon; `neutral` (errors, notices) shows the text alone. */
    tone?: 'neutral' | 'success';
    /** Label of the optional trailing action chip (e.g. "Open"); no chip when empty. */
    actionLabel?: string;
  }>(),
  { timeout: 2000, text: '', tone: 'neutral', actionLabel: '' },
);

const emit = defineEmits<{ action: [] }>();

const toast = useTemplateRef<HTMLElement>('toast');
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let isHovered = false;
/** Where focus was when the toast appeared, and where it came from when it entered the toast. */
let focusAtArrival: Element | null = null;
let focusBeforeEntry: Element | null = null;

const holdsFocus = () => Boolean(toast.value?.contains(document.activeElement));

function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function scheduleHide() {
  clearHideTimer();
  if (!visible.value) return;
  if (props.timeout < 0) return;
  hideTimer = setTimeout(() => {
    // Someone is using it; leaving the toast starts the countdown again.
    if (isHovered || holdsFocus()) return;
    visible.value = false;
  }, props.timeout);
}

function onPointer(isOver: boolean) {
  isHovered = isOver;
  if (!isOver) scheduleHide();
}

function onFocusIn({ relatedTarget }: FocusEvent) {
  if (relatedTarget instanceof Element && !toast.value?.contains(relatedTarget)) {
    focusBeforeEntry = relatedTarget;
  }
}

function giveFocusBack() {
  for (const target of [focusBeforeEntry, focusAtArrival]) {
    if (!(target instanceof HTMLElement) || !target.isConnected) continue;
    target.focus({ preventScroll: true });
    if (document.activeElement === target) return;
  }
}

function runAction() {
  emit('action');
  visible.value = false;
}

watch(visible, (isVisible) => {
  // A toast removed under the pointer never reports that the pointer left.
  isHovered = false;
  if (isVisible) {
    focusAtArrival = document.activeElement;
    focusBeforeEntry = null;
  }
  scheduleHide();
});
// Pre-flush, while the action still exists: it goes with the toast, or when another message
// replaces this one. Focus that is anywhere else, or was sent somewhere by the action, is left alone.
watch([visible, () => props.actionLabel], async () => {
  if (!holdsFocus()) return;
  const focused = document.activeElement;
  await nextTick();
  if (focused?.isConnected) return;
  // The countdown may have run out while the action held it, and not every browser reports
  // `focusout` for a removed element.
  scheduleHide();
  if (document.activeElement === document.body) giveFocusBack();
});
// A new message gets its full time, not what was left of the last one.
watch([() => props.text, () => props.timeout], scheduleHide);

onBeforeUnmount(clearHideTimer);
</script>

<template>
  <Teleport to="body">
    <!-- Full-width rail centres the pill without a transform, so M15 owns the transform alone. -->
    <div
      v-if="visible"
      class="tw-pointer-events-none tw-fixed tw-inset-x-0 tw-bottom-[calc(var(--tw-player-offset)+var(--tw-action-bar-offset)+theme(spacing.4))] tw-z-[10000] tw-flex tw-justify-center tw-px-4 tw-font-body max-lg:tw-bottom-[calc(var(--tw-player-offset)+var(--tw-action-bar-offset)+theme(spacing.6))]"
    >
      <div
        ref="toast"
        role="status"
        class="toast-arrive tw-pointer-events-auto tw-flex tw-min-h-11 tw-max-w-md tw-items-center tw-gap-2.5 tw-rounded-full tw-bg-ink-primary tw-py-1.5 tw-pl-4 tw-text-sm tw-font-medium tw-text-canvas tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline"
        :class="actionLabel ? 'tw-pr-1.5' : 'tw-pr-4'"
        @pointerenter="onPointer(true)"
        @pointerleave="onPointer(false)"
        @focusin="onFocusIn"
        @focusout="scheduleHide"
      >
        <font-awesome-icon
          v-if="tone === 'success'"
          :icon="faCheck"
          class="tw-h-4 tw-w-4 tw-shrink-0"
          aria-hidden="true"
        />
        <span class="tw-min-w-0">{{ text }}</span>
        <button
          v-if="actionLabel"
          type="button"
          class="tw-relative tw-isolate tw-inline-flex tw-h-8 tw-shrink-0 tw-items-center tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3 tw-text-sm tw-font-semibold tw-text-canvas tw-ring-1 tw-ring-inset tw-ring-canvas/30 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-canvas/15 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:-tw-inset-1.5 after:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-canvas motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
          @click="runAction"
        >
          {{ actionLabel }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
/* M15: the toast rises into place when an action reports back. */
@keyframes toast-arrive {
  from {
    opacity: 0;
    transform: translateY(0.625rem);
  }
}

@keyframes toast-fade {
  from {
    opacity: 0;
  }
}

.toast-arrive {
  animation: toast-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@media (prefers-reduced-motion: reduce) {
  /* 150ms mirrors MOTION_REDUCED_FADE_MS: reduced motion keeps only the opacity fade. */
  .toast-arrive {
    animation: toast-fade 150ms var(--tw-ease-out-expo) both;
  }
}
</style>
