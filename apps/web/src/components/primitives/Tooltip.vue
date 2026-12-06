<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue';

type Placement = 'top' | 'bottom' | 'side';
type TipStyle = Record<string, string>;

const props = withDefaults(
  defineProps<{
    text: string;
    /**
     * `side` sits beside the closest `sideBoundary` ancestor (right, else left) so it never
     * covers sibling rows; with no room on either side it sits just left of the trigger.
     */
    placement?: Placement;
    /** Selector for the ancestor whose edges a `side` tip clears; defaults to the trigger. */
    sideBoundary?: string;
  }>(),
  { placement: 'top', sideBoundary: undefined },
);

const TRIGGER_GAP_PX = 8;
const SIDE_GAP_PX = 12;
const TIP_Z_INDEX = '70';

const triggerRef = ref<HTMLElement | null>(null);
const tipRef = ref<HTMLElement | null>(null);
const visible = ref(false);
const tipStyle = ref<TipStyle>({});
let showTimer: ReturnType<typeof setTimeout> | null = null;

function clearShowTimer() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
}

function fixedAt(top: number, left: number, transform: string): TipStyle {
  return {
    position: 'fixed',
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    transform,
    zIndex: TIP_Z_INDEX,
  };
}

function sideStyle(trigger: HTMLElement, rect: DOMRect): TipStyle {
  const boundary = (props.sideBoundary && trigger.closest(props.sideBoundary)) || trigger;
  const edges = boundary.getBoundingClientRect();
  const tipWidth = tipRef.value?.offsetWidth ?? 0;
  const centerY = rect.top + rect.height / 2;
  if (edges.right + SIDE_GAP_PX + tipWidth <= window.innerWidth) {
    return fixedAt(centerY, edges.right + SIDE_GAP_PX, 'translateY(-50%)');
  }
  if (edges.left - SIDE_GAP_PX - tipWidth >= 0) {
    return fixedAt(centerY, edges.left - SIDE_GAP_PX, 'translate(-100%, -50%)');
  }
  return fixedAt(centerY, rect.left - TRIGGER_GAP_PX, 'translate(-100%, -50%)');
}

function positionTip() {
  const el = triggerRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  if (props.placement === 'side') {
    tipStyle.value = sideStyle(el, rect);
    return;
  }
  if (props.placement === 'bottom') {
    tipStyle.value = fixedAt(rect.bottom + TRIGGER_GAP_PX, centerX, 'translateX(-50%)');
    return;
  }
  tipStyle.value = fixedAt(rect.top - TRIGGER_GAP_PX, centerX, 'translate(-50%, -100%)');
}

function show() {
  if (!props.text) return;
  clearShowTimer();
  showTimer = setTimeout(() => {
    visible.value = true;
    nextTick(positionTip);
  }, 180);
}

function hide() {
  clearShowTimer();
  visible.value = false;
}

function onScrollOrResize() {
  if (visible.value) positionTip();
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize);
}

onBeforeUnmount(() => {
  clearShowTimer();
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize);
  }
});
</script>

<template>
  <span
    ref="triggerRef"
    class="tw-inline-flex"
    @mouseenter="show"
    @mouseleave="hide"
    @focusin="show"
    @focusout="hide"
  >
    <slot />
    <Teleport to="body">
      <!-- Side tips get a wider line so short hints stay one line, no taller than a list row. -->
      <div
        v-if="visible"
        ref="tipRef"
        role="tooltip"
        class="tw-pointer-events-none tw-w-max tw-rounded-md tw-border tw-border-hairline tw-bg-surface-1 tw-px-2 tw-py-1 tw-text-caption tw-leading-snug tw-text-ink tw-shadow-elevated"
        :class="placement === 'side' ? 'tw-max-w-[16rem]' : 'tw-max-w-[12rem]'"
        :style="tipStyle"
      >
        {{ text }}
      </div>
    </Teleport>
  </span>
</template>
