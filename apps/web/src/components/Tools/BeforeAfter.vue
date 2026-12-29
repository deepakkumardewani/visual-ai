<script setup lang="ts">
/**
 * Two versions of one picture with a draggable divider. The divider follows the pointer directly
 * (never tweened) and is a keyboard slider; the after layer fades in once its file has loaded (M19).
 */
import { computed, ref, watch } from 'vue';

const DIVIDER_START = 50;
const DIVIDER_MIN = 0;
const DIVIDER_MAX = 100;
const KEY_STEP = 2;
const KEY_PAGE_STEP = 10;

const props = withDefaults(
  defineProps<{
    beforeSrc: string;
    afterSrc: string;
    beforeAlt?: string;
    afterAlt?: string;
    label?: string;
    beforeLabel?: string;
    afterLabel?: string;
    /** e.g. a blend that puts a sketch's ink on the paper behind it. */
    beforeClass?: string;
  }>(),
  {
    beforeAlt: 'Before',
    afterAlt: 'After',
    label: 'Compare before and after',
    beforeLabel: 'Before',
    afterLabel: 'After',
    beforeClass: undefined,
  },
);

const emit = defineEmits<{ error: [] }>();

const root = ref<HTMLElement | null>(null);
const knob = ref<HTMLElement | null>(null);
const divider = ref(DIVIDER_START);
const isAfterReady = ref(false);
const isDragging = ref(false);

const valueText = computed(
  () => `${Math.round(divider.value)}% ${props.beforeLabel.toLowerCase()}`,
);
const clamp = (value: number) => Math.min(DIVIDER_MAX, Math.max(DIVIDER_MIN, value));

watch(
  () => props.afterSrc,
  () => {
    isAfterReady.value = false;
  },
);

function follow(event: PointerEvent) {
  const box = root.value?.getBoundingClientRect();
  if (!box?.width) return;
  divider.value = clamp(((event.clientX - box.left) / box.width) * DIVIDER_MAX);
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  // Keeps the browser from dragging the image or moving focus off the knob.
  event.preventDefault();
  root.value?.setPointerCapture(event.pointerId);
  isDragging.value = true;
  knob.value?.focus({ preventScroll: true });
  follow(event);
}

function onPointerMove(event: PointerEvent) {
  if (isDragging.value) follow(event);
}

const KEY_TARGET: Record<string, (value: number) => number> = {
  ArrowLeft: (value) => value - KEY_STEP,
  ArrowDown: (value) => value - KEY_STEP,
  ArrowRight: (value) => value + KEY_STEP,
  ArrowUp: (value) => value + KEY_STEP,
  PageDown: (value) => value - KEY_PAGE_STEP,
  PageUp: (value) => value + KEY_PAGE_STEP,
  Home: () => DIVIDER_MIN,
  End: () => DIVIDER_MAX,
};

function onKeydown(event: KeyboardEvent) {
  const target = KEY_TARGET[event.key];
  if (!target) return;
  event.preventDefault();
  divider.value = clamp(target(divider.value));
}
</script>

<template>
  <div
    ref="root"
    data-testid="before-after"
    class="tw-group/compare tw-relative tw-h-full tw-w-full tw-cursor-ew-resize tw-touch-pan-y tw-select-none tw-overflow-hidden"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="isDragging = false"
    @pointercancel="isDragging = false"
  >
    <img
      :src="beforeSrc"
      :alt="beforeAlt"
      draggable="false"
      class="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain"
      :class="beforeClass"
    />
    <div
      class="tw-absolute tw-inset-0 tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-150"
      :class="isAfterReady ? 'tw-opacity-100' : 'tw-opacity-0'"
      :style="{ clipPath: `inset(0 0 0 ${divider}%)` }"
      data-testid="before-after-after"
    >
      <img
        :src="afterSrc"
        :alt="afterAlt"
        draggable="false"
        class="tw-h-full tw-w-full tw-object-contain"
        @load="isAfterReady = true"
        @error="emit('error')"
      />
    </div>
    <span
      class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-3.5 tw-rounded-full tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))]"
      >{{ beforeLabel }}</span
    >
    <span
      class="tw-pointer-events-none tw-absolute tw-right-3.5 tw-top-3.5 tw-rounded-full tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))]"
      >{{ afterLabel }}</span
    >
    <!-- Zero-width rail at the divider: it carries the position, so the knob is free to scale. -->
    <div class="tw-absolute tw-inset-y-0 tw-w-0" :style="{ left: `${divider}%` }">
      <span
        aria-hidden="true"
        class="tw-absolute tw-inset-y-0 -tw-left-px tw-w-0.5 tw-bg-[rgb(var(--tw-on-scrim))] tw-ring-1 tw-ring-[rgb(var(--tw-scrim)/0.2)]"
      />
      <div
        class="tw-absolute tw-left-0 tw-top-1/2 tw-h-11 tw-w-11 -tw-translate-x-1/2 -tw-translate-y-1/2"
      >
        <div
          ref="knob"
          role="slider"
          tabindex="0"
          :aria-label="label"
          :aria-valuemin="DIVIDER_MIN"
          :aria-valuemax="DIVIDER_MAX"
          :aria-valuenow="Math.round(divider)"
          :aria-valuetext="valueText"
          data-testid="before-after-knob"
          class="tw-grid tw-h-full tw-w-full tw-place-items-center tw-rounded-full tw-bg-[rgb(var(--tw-on-scrim))] tw-text-[rgb(var(--tw-scrim))] tw-shadow-elevated tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none"
          :class="
            isDragging
              ? 'tw-scale-[0.94] motion-reduce:tw-scale-100'
              : 'hover:tw-scale-[1.08] motion-reduce:hover:tw-scale-100'
          "
          @keydown="onKeydown"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-h-5 tw-w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4v16M8 8.5L4.5 12 8 15.5M16 8.5l3.5 3.5-3.5 3.5" />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>
