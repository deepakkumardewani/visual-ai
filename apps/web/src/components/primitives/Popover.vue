<script setup lang="ts">
import { onClickOutside, useEventListener, useResizeObserver } from '@vueuse/core';
import { type ComponentPublicInstance, computed, nextTick, ref, watch } from 'vue';

import { useFocusTrap } from '@/composables/useFocusTrap';

const props = withDefaults(
  defineProps<{
    open?: boolean;
    placement?: 'bottom-start' | 'bottom-end' | 'top-start';
    /** Constrain the panel to the trigger's width instead of its own intrinsic width. */
    matchTriggerWidth?: boolean;
    /** Render the trigger slot as the clickable control, without the default 44px bordered button. */
    unstyledTrigger?: boolean;
    /**
     * Opt-in for panels with a text input above the options: arrow keys move over
     * `[role="option"]` only (skipping buttons such as a clear control), ArrowDown from the
     * input enters the list, and Home/End/ArrowUp keep their native caret behaviour while typing.
     */
    navigateOptionsFromInput?: boolean;
    /** Opt-in CSS selector focused on open instead of the first item; no match falls back to it. */
    autofocusSelector?: string;
  }>(),
  {
    open: undefined,
    placement: 'bottom-start',
    matchTriggerWidth: false,
    unstyledTrigger: false,
    navigateOptionsFromInput: false,
    autofocusSelector: undefined,
  },
);

const DEFAULT_ITEM_SELECTOR = 'button:not([disabled]), [role="option"], [role="menuitem"]';
const OPTION_ITEM_SELECTOR = '[role="option"]';
const itemSelector = () =>
  props.navigateOptionsFromInput ? OPTION_ITEM_SELECTOR : DEFAULT_ITEM_SELECTOR;

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const internalOpen = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const triggerElement = ref<HTMLElement | null>(null);

const isControlled = props.open !== undefined;
const isOpen = ref(isControlled ? props.open : internalOpen.value);

watch(
  () => props.open,
  (value) => {
    if (isControlled && value !== undefined) {
      isOpen.value = value;
    }
  },
);

const setOpen = (value: boolean) => {
  isOpen.value = value;
  if (!isControlled) {
    internalOpen.value = value;
  }
  emit('update:open', value);
};

const toggle = () => setOpen(!isOpen.value);
const close = () => setOpen(false);

const onTriggerKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggle();
  } else if (event.key === 'ArrowDown' && !isOpen.value) {
    event.preventDefault();
    setOpen(true);
  } else if (event.key === 'Escape' && isOpen.value) {
    event.preventDefault();
    close();
    triggerElement.value?.focus();
  }
};

/** Function-ref signature Vue's VNodeRef expects; the trigger may be a native element or a component. */
function setTriggerElement(el: Element | ComponentPublicInstance | null) {
  const node: unknown = el && '$el' in el ? el.$el : el;
  triggerElement.value = node instanceof HTMLElement ? node : null;
}

const unstyledTriggerProps = computed(() => ({
  ref: setTriggerElement,
  type: 'button' as const,
  'aria-haspopup': 'dialog' as const,
  'aria-expanded': isOpen.value,
  onClick: toggle,
  onKeydown: onTriggerKeydown,
}));

const onPanelKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
    triggerElement.value?.focus();
    return;
  }

  const panel = panelRef.value;
  if (!panel) return;

  const items = Array.from(panel.querySelectorAll<HTMLElement>(itemSelector()));
  if (items.length === 0) return;

  const typingInInput = props.navigateOptionsFromInput && event.target instanceof HTMLInputElement;
  if (typingInInput && event.key !== 'ArrowDown') return;

  const activeIndex = items.indexOf(document.activeElement as HTMLElement);

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    const next = activeIndex === -1 ? 0 : (activeIndex + 1) % items.length;
    items[next]?.focus();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    const next = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
    items[next]?.focus();
  } else if (event.key === 'Home') {
    event.preventDefault();
    items[0]?.focus();
  } else if (event.key === 'End') {
    event.preventDefault();
    items[items.length - 1]?.focus();
  }
};

onClickOutside(
  panelRef,
  (event) => {
    if (!isOpen.value) return;
    const target = event.target as Node;
    if (triggerRef.value?.contains(target)) return;
    close();
  },
  { ignore: [triggerRef] },
);

useFocusTrap(panelRef, isOpen);

const VIEWPORT_MARGIN_PX = 16;
const PANEL_GAP_PX = 8;
const MIN_PANEL_HEIGHT_PX = 120;

const floatingStyle = ref<{
  top: string;
  left: string;
  width?: string;
  maxWidth?: string;
  maxHeight?: string;
  '--popover-available-h'?: string;
}>({
  top: '-9999px',
  left: '-9999px',
});

function updatePosition() {
  const trigger = triggerRef.value;
  const panel = panelRef.value;
  if (!trigger || !panel) return;

  const triggerRect = trigger.getBoundingClientRect();
  const content = panel.firstElementChild as HTMLElement | null;
  const panelHeight = content?.scrollHeight ?? panel.scrollHeight;
  const panelWidth = panel.offsetWidth || triggerRect.width;

  const spaceBelow = window.innerHeight - triggerRect.bottom - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;
  const spaceAbove = triggerRect.top - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;
  const preferTop = props.placement === 'top-start';
  const openUp = preferTop || (panelHeight > spaceBelow && spaceAbove > spaceBelow);
  const available = Math.max(MIN_PANEL_HEIGHT_PX, openUp ? spaceAbove : spaceBelow);
  const usedHeight = Math.min(panelHeight, available);

  let top = openUp
    ? triggerRect.top - usedHeight - PANEL_GAP_PX
    : triggerRect.bottom + PANEL_GAP_PX;
  if (top < VIEWPORT_MARGIN_PX) top = VIEWPORT_MARGIN_PX;

  let left = props.placement === 'bottom-end' ? triggerRect.right - panelWidth : triggerRect.left;
  left = Math.min(
    Math.max(VIEWPORT_MARGIN_PX, left),
    window.innerWidth - panelWidth - VIEWPORT_MARGIN_PX,
  );

  floatingStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    maxWidth: `${window.innerWidth - left - VIEWPORT_MARGIN_PX}px`,
    maxHeight: `${available}px`,
    // Lets a panel that owns its own scroller cap itself to the room left, so it never nests a second scroller.
    '--popover-available-h': `${available}px`,
    width: props.matchTriggerWidth ? `${triggerRect.width}px` : undefined,
  };
}

watch(isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  updatePosition();
  panelRef.value?.focus();

  const preferred = props.autofocusSelector
    ? panelRef.value?.querySelector<HTMLElement>(props.autofocusSelector)
    : null;
  const target = preferred ?? panelRef.value?.querySelector<HTMLElement>(itemSelector());
  target?.focus();
});

// Registered only while open: the scroll listener is capture-phase, so it also sees the panel's
// own scrolling, which must not reposition it.
const openWindow = computed(() => (isOpen.value ? window : undefined));

function onAncestorScroll(event: Event) {
  const panel = panelRef.value;
  if (panel && event.target instanceof Node && panel.contains(event.target)) return;
  const trigger = triggerRef.value;
  if (!trigger) return;
  const { top, bottom } = trigger.getBoundingClientRect();
  if (bottom < 0 || top > window.innerHeight) {
    close();
    return;
  }
  updatePosition();
}

useEventListener(openWindow, 'scroll', onAncestorScroll, { capture: true, passive: true });
useEventListener(openWindow, 'resize', updatePosition);

// Content height changes (search filtering) must re-run flip direction and maxHeight.
useResizeObserver(
  computed(() => panelRef.value?.querySelector<HTMLElement>(':scope > *') ?? undefined),
  updatePosition,
);
</script>

<template>
  <div ref="triggerRef" class="tw-relative tw-inline-block">
    <button
      v-if="!unstyledTrigger"
      ref="triggerElement"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      class="tw-inline-flex tw-min-h-[44px] tw-rounded-chip tw-border tw-border-hairline tw-bg-surface-1 tw-px-4 tw-py-2 tw-text-ink tw-transition-colors tw-duration-fast hover:tw-border-accent/40 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-[3px] motion-reduce:tw-transition-none"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <slot name="trigger" :open="isOpen" />
    </button>
    <slot v-else name="trigger" :open="isOpen" :trigger-props="unstyledTriggerProps" />

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="panelRef"
        role="dialog"
        tabindex="-1"
        class="tw-fixed tw-z-50 tw-min-w-[12rem] tw-overflow-y-auto tw-overscroll-contain"
        :style="floatingStyle"
        @keydown="onPanelKeydown"
      >
        <div
          class="tw-rounded-md tw-border tw-border-hairline tw-bg-surface-1 tw-p-3 tw-shadow-elevated"
        >
          <slot />
        </div>
      </div>
    </Teleport>
  </div>
</template>
