<script lang="ts">
import { HEADER_PANEL_TRANSITION, MENU_RISE_TRANSITION } from '@/utils/menuMotion';

const DEFAULT_PANEL_CLASS =
  'tw-rounded-md tw-border tw-border-hairline tw-bg-surface-1 tw-p-3 tw-shadow-elevated';

/** M2: lift 4px and scale .98 to rest; 260ms in, 200ms out; opacity only at 150ms when reduced. */
const PANEL_TRANSITION = {
  enterActiveClass:
    'tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast',
  leaveActiveClass:
    'tw-transition-[transform,opacity] tw-duration-200 tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast',
  enterFromClass:
    'tw-opacity-0 -tw-translate-y-1 tw-scale-[0.98] motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100',
  leaveToClass:
    'tw-opacity-0 -tw-translate-y-1 tw-scale-[0.98] motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100',
} as const;

const PANEL_MOTIONS = {
  drop: PANEL_TRANSITION,
  rise: MENU_RISE_TRANSITION,
  header: HEADER_PANEL_TRANSITION,
} as const;

let panelSequence = 0;
</script>

<script setup lang="ts">
import { onClickOutside, useEventListener, useResizeObserver } from '@vueuse/core';
import { type ComponentPublicInstance, computed, nextTick, ref, watch } from 'vue';

import { useFocusTrap } from '@/composables/useFocusTrap';

import { APP_HEADER_HEIGHT_VAR } from '@/utils/layout';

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
    /**
     * Keep Tab inside the panel (default). Non-modal popovers pass false: Tab moves on and focus
     * leaving the panel closes it.
     */
    trapFocus?: boolean;
    /** Replaces the default card styling of the panel's inner surface. */
    panelClass?: string;
    /** Fade and lift the panel in and out (opacity/transform; opacity only under reduced motion). */
    animated?: boolean;
    /** Pass false when the slot brings its own widget role (a listbox), so no unnamed dialog wraps it. */
    dialogRole?: boolean;
    /** Which `animated` motion: the pill popover's drop (M2), the overflow menu's rise (M15), or the header's 150ms drop. */
    motion?: keyof typeof PANEL_MOTIONS;
  }>(),
  {
    open: undefined,
    placement: 'bottom-start',
    matchTriggerWidth: false,
    unstyledTrigger: false,
    navigateOptionsFromInput: false,
    autofocusSelector: undefined,
    trapFocus: true,
    panelClass: DEFAULT_PANEL_CLASS,
    animated: false,
    dialogRole: true,
    motion: 'drop',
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

panelSequence += 1;
const panelId = `popover-panel-${panelSequence}`;

const unstyledTriggerProps = computed(() => ({
  ref: setTriggerElement,
  type: 'button' as const,
  'aria-haspopup': 'dialog' as const,
  'aria-expanded': isOpen.value,
  'aria-controls': panelId,
  onClick: toggle,
  onKeydown: onTriggerKeydown,
}));

const transitionClasses = computed(() => {
  if (!props.animated) return {};
  return PANEL_MOTIONS[props.motion];
});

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
    void returnFocusIfLost();
  },
  { ignore: [triggerRef] },
);

/** A click on inert page space would drop focus to <body>; send it back to the trigger instead. */
async function returnFocusIfLost() {
  await nextTick();
  const active = document.activeElement;
  if (!active || active === document.body) triggerElement.value?.focus();
}

useFocusTrap(
  panelRef,
  computed(() => isOpen.value && props.trapFocus),
);

/** Non-modal panels close once focus moves anywhere outside both the panel and its trigger. */
function onPanelFocusout(event: FocusEvent) {
  if (props.trapFocus || !isOpen.value) return;
  const next = event.relatedTarget;
  if (!(next instanceof Node)) return;
  if (panelRef.value?.contains(next) || triggerRef.value?.contains(next)) return;
  close();
}

const VIEWPORT_MARGIN_PX = 16;
const PANEL_GAP_PX = 8;
const MIN_PANEL_HEIGHT_PX = 120;
/** Enough room to scroll a long panel comfortably without moving it to the other side. */
const COMFORTABLE_PANEL_HEIGHT_PX = 280;

/** Highest point an upward panel may reach: it must never cover the app header. */
function upwardLimit(): number {
  const published = getComputedStyle(document.documentElement).getPropertyValue(
    APP_HEADER_HEIGHT_VAR,
  );
  const headerHeight = Number.parseFloat(published) || 0;
  return Math.max(VIEWPORT_MARGIN_PX, headerHeight + PANEL_GAP_PX);
}

/**
 * Keeps the preferred side while the panel fits or has comfortable room to scroll; otherwise takes
 * the larger side. Comparing room, not fit, keeps panels that cap themselves to
 * `--popover-available-h` from flipping back and forth as their measured height changes.
 */
function shouldOpenUp(panelHeight: number, spaceAbove: number, spaceBelow: number): boolean {
  const prefersUp = props.placement === 'top-start';
  const [preferred, other] = prefersUp ? [spaceAbove, spaceBelow] : [spaceBelow, spaceAbove];
  const needed = Math.min(panelHeight, COMFORTABLE_PANEL_HEIGHT_PX);
  const staysPut = preferred >= needed || preferred >= other;
  return staysPut ? prefersUp : !prefersUp;
}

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
  // scrollHeight is the full content height even when max-height clips it; add the borders back.
  const panelHeight = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
  const panelWidth = panel.offsetWidth || triggerRect.width;

  const spaceBelow = window.innerHeight - triggerRect.bottom - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;
  const topLimit = upwardLimit();
  const spaceAbove = triggerRect.top - PANEL_GAP_PX - topLimit;
  const openUp = shouldOpenUp(panelHeight, spaceAbove, spaceBelow);
  const available = Math.max(MIN_PANEL_HEIGHT_PX, openUp ? spaceAbove : spaceBelow);
  const usedHeight = Math.min(panelHeight, available);

  const top = openUp
    ? Math.max(topLimit, triggerRect.top - usedHeight - PANEL_GAP_PX)
    : Math.max(VIEWPORT_MARGIN_PX, triggerRect.bottom + PANEL_GAP_PX);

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
      :aria-controls="panelId"
      class="tw-inline-flex tw-min-h-11 tw-rounded-chip tw-border tw-border-hairline tw-bg-surface-1 tw-px-4 tw-py-2 tw-text-ink tw-transition-colors tw-duration-fast hover:tw-border-accent/40 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-[0.1875rem] motion-reduce:tw-transition-none"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <slot name="trigger" :open="isOpen" />
    </button>
    <slot v-else name="trigger" :open="isOpen" :trigger-props="unstyledTriggerProps" />

    <Teleport to="body">
      <Transition v-bind="transitionClasses">
        <div
          v-if="isOpen"
          :id="panelId"
          ref="panelRef"
          :role="dialogRole ? 'dialog' : undefined"
          tabindex="-1"
          class="tw-fixed tw-z-50 tw-min-w-[12rem] tw-overflow-y-auto tw-overscroll-contain tw-font-body"
          :class="panelClass"
          :style="floatingStyle"
          @keydown="onPanelKeydown"
          @focusout="onPanelFocusout"
        >
          <!-- Panel styling sits on the scroller itself: an inner panel's shadow would be clipped square by overflow. -->
          <slot />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
