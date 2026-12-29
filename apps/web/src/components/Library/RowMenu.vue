<script setup lang="ts">
/**
 * Grouped overflow menu for one library item: a popover under its trigger on desktop, a sheet
 * above the player at 375 (M15 for both). Focus moves in on open and returns to the trigger.
 */
import type { MediaAssetDto } from '@visual-ai/shared';
import type { HandoffTarget } from '@/composables/useStudioHandoff';
import {
  RowMenuAction,
  RowMenuItem,
  rowMenuGroups,
  studioLabelOf,
  DESKTOP_QUERY,
  placeMenu,
} from './rowMenu';
import { onClickOutside, onKeyStroke, useEventListener, useMediaQuery } from '@vueuse/core';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { handoffTargetsFor } from '@/composables/useStudioHandoff';
import { useFlagsStore } from '@/stores/flags';

import CoverArt from '@/components/Audio/CoverArt.vue';
import { formatTimeCode } from '@/utils/timeCode';

import { coverKindOf, coverTrackOf, modelLabelOf } from './trackRow';

const props = defineProps<{
  asset: MediaAssetDto;
  /** The control that opened the menu: placement source and focus return target. */
  anchor: HTMLElement | null;
  /** Names the studio "Reuse" leads to; the item's own studio by default. */
  reuseStudio?: string;
}>();

const open = defineModel<boolean>('open', { required: true });

const emit = defineEmits<{
  action: [action: RowMenuAction, asset: MediaAssetDto];
  handoff: [target: HandoffTarget, asset: MediaAssetDto];
  /** The trigger is hidden or gone, so the host has to give focus a new home. */
  'anchor-lost': [asset: MediaAssetDto];
}>();

const flagsStore = useFlagsStore();
const route = useRoute();
const isDesktop = useMediaQuery(DESKTOP_QUERY);

const panel = ref<HTMLElement | null>(null);
const placement = ref<Record<string, string>>({});
/** Measured uncapped on open, so re-placing never works from an already shortened panel. */
let naturalSize = { width: 0, height: 0 };
/** Items are hidden under the pinned group, so a fade above it shows the list goes on. */
const hasMoreBelow = ref(false);
/** Fractional scroll positions can stop just short of the end. */
const SCROLL_END_TOLERANCE_PX = 1;

/** A studio does not offer to send a file to itself: the page is already open, so nothing happens. */
const targets = computed(() =>
  handoffTargetsFor(props.asset, flagsStore.isEnabled).filter(
    ({ routeName }) => routeName !== route?.name,
  ),
);
const groups = computed(() => rowMenuGroups(props.asset, targets.value, props.reuseStudio));
/** A capped menu scrolls; Delete stays in view so the shortened list never looks complete. */
const PINNED_GROUP_CLASS = 'tw-sticky -tw-bottom-2 tw-z-10 -tw-mb-2 tw-bg-canvas tw-pb-2';
const isPinned = (group: RowMenuItem[]) => group.some((item) => item.danger);

const menuId = computed(() => `row-menu-${props.asset.id}`);
const isAudio = computed(() => props.asset.type === 'audio');
const meta = computed(() => {
  const parts = [studioLabelOf(props.asset)];
  if (props.asset.durationSec) parts.push(formatTimeCode(props.asset.durationSec));
  parts.push(modelLabelOf(props.asset));
  // A tool and its model share one name, which would otherwise read "Autocaption · 0:04 · Autocaption".
  return [...new Set(parts)].join(' · ');
});

function menuItems(): HTMLElement[] {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
}

function focusStep(step: 'first' | 'last' | 'next' | 'previous') {
  const items = menuItems();
  if (!items.length) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  const index = {
    first: 0,
    last: items.length - 1,
    next: (current + 1) % items.length,
    previous: (current - 1 + items.length) % items.length,
  }[step];
  items[index]?.focus();
}

/** Anchored to the trigger (below, else flipped above); the 375 sheet keeps its own position. */
function place() {
  if (!isDesktop.value || !props.anchor || !panel.value) {
    placement.value = {};
    return;
  }
  placement.value = placeMenu(props.anchor.getBoundingClientRect(), naturalSize, {
    width: window.innerWidth,
    height: window.innerHeight,
  }).style;
}

function updateScrollCue() {
  const el = panel.value;
  hasMoreBelow.value =
    !!el && el.scrollHeight - el.scrollTop - el.clientHeight > SCROLL_END_TOLERANCE_PX;
}

async function measureAndPlace() {
  placement.value = {};
  await nextTick();
  if (!panel.value) return;
  naturalSize = {
    width: panel.value.offsetWidth,
    height: panel.value.offsetHeight,
  };
  place();
}

// After render, so the cue reads the panel at its new height.
watch(placement, updateScrollCue, { flush: 'post' });

/** The panel is fixed, so it follows its trigger and closes once that leaves the screen. */
function followAnchor() {
  if (!open.value || !isDesktop.value || !props.anchor) return;
  const { top, bottom, width } = props.anchor.getBoundingClientRect();
  const isHidden = width === 0;
  if (isHidden || bottom < 0 || top > window.innerHeight) close({ preventScroll: true });
  else place();
}

function onScroll(event: Event) {
  if (event.target instanceof Node && panel.value?.contains(event.target)) return;
  followAnchor();
}

// Capture: scroll does not bubble, and the list may scroll inside its own pane.
useEventListener(window, 'scroll', onScroll, { capture: true, passive: true });
useEventListener(window, 'resize', followAnchor);
// The sheet has no placement to change, but its height cap follows the viewport.
useEventListener(window, 'resize', updateScrollCue);

/** Focus the user has already put elsewhere, such as a clicked search field, is left alone. */
function hasFocusToReturn() {
  const active = document.activeElement;
  return !active || active === document.body || !!panel.value?.contains(active);
}

/** Every way of closing goes through here, so focus always returns to the trigger (AC4). */
function close(focusOptions?: FocusOptions) {
  if (!open.value) return;
  const returnsFocus = hasFocusToReturn();
  open.value = false;
  if (!returnsFocus) return;
  props.anchor?.focus(focusOptions);
  if (document.activeElement !== props.anchor) emit('anchor-lost', props.asset);
}

function choose(item: RowMenuItem) {
  close();
  if (item.target) emit('handoff', item.target, props.asset);
  else emit('action', item.id as RowMenuAction, props.asset);
}

const MENU_KEY_STEPS: Record<string, 'first' | 'last' | 'next' | 'previous'> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

function onKeydown(event: KeyboardEvent) {
  // Tab leaves the menu; focus goes back to the trigger so it continues from a known place.
  if (event.key === 'Tab') {
    event.preventDefault();
    close();
    return;
  }
  const step = MENU_KEY_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  focusStep(step);
}

onKeyStroke('Escape', (event) => {
  if (!open.value) return;
  event.preventDefault();
  close();
});

onClickOutside(panel, () => close({ preventScroll: true }), {
  ignore: [computed(() => props.anchor)],
});

// The anchor is watched too: clicking another trigger closes and reopens within one tick, so `open`
// alone never changes and the menu would stay at the previous row.
watch(
  [open, () => props.anchor],
  async ([isOpen, anchor], _previous, onCleanup) => {
    if (!isOpen) return;
    anchor?.setAttribute('aria-expanded', 'true');
    onCleanup(() => anchor?.removeAttribute('aria-expanded'));
    await measureAndPlace();
    focusStep('first');
  },
  { immediate: true },
);

watch(isDesktop, async () => {
  if (!open.value) return;
  await measureAndPlace();
  // The breakpoint can also hide the trigger, which leaves nothing to place against.
  followAnchor();
});

onBeforeUnmount(() => {
  if (open.value && hasFocusToReturn()) props.anchor?.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <Transition
      appear
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="open && !isDesktop"
        aria-hidden="true"
        data-testid="row-menu-scrim"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.35)]"
      />
    </Transition>
    <Transition
      appear
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0"
      leave-to-class="tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0"
    >
      <div
        v-if="open"
        ref="panel"
        :style="placement"
        data-testid="row-menu"
        class="tw-fixed tw-z-50 tw-flex tw-max-h-[80dvh] tw-flex-col tw-overflow-y-auto tw-scroll-pb-28 tw-rounded-card-lg tw-bg-canvas tw-p-2 tw-font-body tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-hairline md:tw-w-[20rem]"
        :class="isDesktop ? '' : 'tw-inset-x-2 tw-bottom-[calc(var(--tw-player-offset)+0.5rem)]'"
        @scroll.passive="updateScrollCue"
      >
        <div class="tw-flex tw-items-center tw-gap-3 tw-px-2 tw-pb-3 tw-pt-1.5">
          <CoverArt
            v-if="isAudio"
            :track="coverTrackOf(asset)"
            :kind="coverKindOf(asset)"
            size="list"
          />
          <span class="tw-min-w-0">
            <span
              class="tw-block tw-truncate tw-text-[0.9375rem] tw-font-semibold"
              :title="asset.title"
              >{{ asset.title }}</span
            >
            <span class="tw-block tw-truncate tw-text-[0.8125rem] tw-text-ink-muted">{{
              meta
            }}</span>
          </span>
        </div>
        <ul
          :id="menuId"
          role="menu"
          :aria-label="`Actions for ${asset.title}`"
          class="tw-m-0 tw-list-none tw-p-0"
          @keydown="onKeydown"
        >
          <li
            v-for="(group, groupIndex) in groups"
            :key="groupIndex"
            role="none"
            :class="{ [PINNED_GROUP_CLASS]: isPinned(group) }"
          >
            <div
              v-if="isPinned(group)"
              aria-hidden="true"
              data-testid="row-menu-scroll-cue"
              class="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-bottom-full tw-h-6 tw-bg-gradient-to-t tw-from-[rgb(var(--tw-canvas))] tw-to-transparent tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
              :class="hasMoreBelow ? 'tw-opacity-100' : 'tw-opacity-0'"
            />
            <div
              role="separator"
              class="tw-mx-2 tw-h-px tw-bg-hairline"
              :class="groupIndex === 0 ? 'tw-mb-1.5' : 'tw-my-1.5'"
            />
            <button
              v-for="item in group"
              :key="item.id"
              type="button"
              role="menuitem"
              :data-testid="`row-menu-${item.id}`"
              class="tw-relative tw-isolate tw-grid tw-w-full tw-grid-cols-[1.25rem_minmax(0,1fr)] tw-items-start tw-gap-x-3 tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-2 tw-py-1.5 tw-text-left tw-leading-snug before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent focus-visible:before:tw-opacity-100 active:before:tw-opacity-80 motion-reduce:before:tw-duration-fast"
              @click="choose(item)"
            >
              <svg
                class="tw-mt-0.5 tw-size-4"
                :class="item.danger ? 'tw-text-accent' : 'tw-text-ink-muted'"
                viewBox="0 0 24 24"
                :fill="item.id === 'favorite' && asset.favorite ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path :d="item.icon" />
              </svg>
              <span class="tw-min-w-0">
                <span
                  class="tw-block tw-text-[0.9375rem] tw-font-medium"
                  :class="item.danger ? 'tw-text-accent' : 'tw-text-ink-primary'"
                  >{{ item.label }}</span
                >
                <span class="tw-block tw-text-[0.8125rem] tw-text-ink-muted">{{
                  item.description
                }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </Transition>
  </Teleport>
</template>
