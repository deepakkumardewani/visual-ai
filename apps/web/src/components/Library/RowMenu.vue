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
  STUDIO_LABEL,
  rowMenuGroups,
  DESKTOP_QUERY,
  placeMenu,
} from './rowMenu';
import { onClickOutside, onKeyStroke, useMediaQuery } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';

import { handoffTargetsFor } from '@/composables/useStudioHandoff';
import { useFlagsStore } from '@/stores/flags';

import CoverArt from '@/components/Audio/CoverArt.vue';
import { formatTimeCode } from '@/utils/timeCode';

import { coverKindOf, coverTrackOf, modelLabelOf } from './trackRow';

const props = defineProps<{
  asset: MediaAssetDto;
  /** The control that opened the menu: placement source and focus return target. */
  anchor: HTMLElement | null;
}>();

const open = defineModel<boolean>('open', { required: true });

const emit = defineEmits<{
  action: [action: RowMenuAction, asset: MediaAssetDto];
  handoff: [target: HandoffTarget, asset: MediaAssetDto];
}>();

const flagsStore = useFlagsStore();
const isDesktop = useMediaQuery(DESKTOP_QUERY);

const ENTER_OFFSET_VAR = '--row-menu-enter-y';

const panel = ref<HTMLElement | null>(null);
const placement = ref<Record<string, string>>({});

const groups = computed(() =>
  rowMenuGroups(props.asset, handoffTargetsFor(props.asset, flagsStore.isEnabled)),
);
const menuId = computed(() => `row-menu-${props.asset.id}`);
const isAudio = computed(() => props.asset.type === 'audio');
const meta = computed(() => {
  const parts = [STUDIO_LABEL[props.asset.feature] ?? 'Image'];
  if (props.asset.durationSec) parts.push(formatTimeCode(props.asset.durationSec));
  parts.push(modelLabelOf(props.asset));
  return parts.join(' · ');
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
  const { side, style } = placeMenu(
    props.anchor.getBoundingClientRect(),
    panel.value.offsetHeight,
    {
      width: window.innerWidth,
      height: window.innerHeight,
    },
  );
  // M15 slides in from the trigger's side, so an above-menu rises from below its own edge.
  placement.value = { ...style, [ENTER_OFFSET_VAR]: side === 'above' ? '-0.5rem' : '0.5rem' };
}

function close(returnFocus: boolean) {
  if (!open.value) return;
  open.value = false;
  if (returnFocus) props.anchor?.focus();
}

function choose(item: RowMenuItem) {
  close(true);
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
    close(true);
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
  close(true);
});

onClickOutside(panel, () => close(false), { ignore: [computed(() => props.anchor)] });

watch(
  open,
  async (isOpen) => {
    if (!isOpen) return;
    // Measure the menu's natural height, not one capped by the last placement.
    placement.value = {};
    await nextTick();
    place();
    focusStep('first');
  },
  { immediate: true },
);
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="open && !isDesktop"
        aria-hidden="true"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.35)]"
      />
    </Transition>
    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="tw-translate-y-[var(--row-menu-enter-y,0.5rem)] tw-opacity-0 motion-reduce:tw-translate-y-0"
      leave-to-class="tw-translate-y-[var(--row-menu-enter-y,0.5rem)] tw-opacity-0 motion-reduce:tw-translate-y-0"
    >
      <div
        v-if="open"
        ref="panel"
        :style="placement"
        data-testid="row-menu"
        class="tw-fixed tw-z-50 tw-flex tw-max-h-[80dvh] tw-flex-col tw-overflow-y-auto tw-rounded-card-lg tw-bg-canvas tw-p-2 tw-font-body tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline md:tw-w-[20rem]"
        :class="isDesktop ? '' : 'tw-inset-x-2 tw-bottom-[calc(var(--tw-player-offset)+0.5rem)]'"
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
          <template v-for="(group, groupIndex) in groups" :key="groupIndex">
            <li
              role="separator"
              class="tw-mx-2 tw-my-1.5 tw-h-px tw-bg-hairline"
              :class="{ 'tw-mt-0': groupIndex === 0 }"
            />
            <li v-for="item in group" :key="item.id" role="none">
              <button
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
          </template>
        </ul>
      </div>
    </Transition>
  </Teleport>
</template>
