<script setup lang="ts">
import { onClickOutside, useEventListener } from '@vueuse/core';
import { computed, nextTick, ref } from 'vue';

import type { MediaAssetDto } from '@visual-ai/shared';

import { useFlagsStore } from '@/stores/flags';

import { isFocusLost } from '@/utils/focus';

import {
  type HandoffTarget,
  handoffTargetsFor,
  useStudioHandoff,
} from '@/composables/useStudioHandoff';

const props = defineProps<{ asset: MediaAssetDto }>();

const { open: openTarget } = useStudioHandoff();
const flagsStore = useFlagsStore();

const targets = computed(() => handoffTargetsFor(props.asset, flagsStore.isEnabled));
const menuId = `handoff-menu-${props.asset.id}`;
const isOpen = ref(false);
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const items = ref<HTMLButtonElement[]>([]);
const menu = ref<HTMLElement | null>(null);

const VIEWPORT_GUTTER_PX = 16;
const PLAYER_OFFSET_VAR = '--tw-player-offset';

/** Offset from the trigger's left edge; 0 unless the menu would run past the right gutter. */
const menuShiftPx = ref(0);
const opensAbove = ref(false);

type FocusStep = 'first' | 'last' | 'next' | 'previous';

function focusItem(step: FocusStep) {
  const list = items.value;
  if (!list.length) return;
  const current = list.indexOf(document.activeElement as HTMLButtonElement);
  const index = {
    first: 0,
    last: list.length - 1,
    next: (current + 1) % list.length,
    previous: (current - 1 + list.length) % list.length,
  }[step];
  list[index]?.focus();
}

/** Below the trigger and left-aligned; shifted left, or flipped above, only when that is cut off. */
function placeMenu() {
  if (!root.value || !menu.value) return;
  const anchor = root.value.getBoundingClientRect();
  const { offsetWidth, offsetHeight, offsetTop } = menu.value;
  const furthestLeft = window.innerWidth - VIEWPORT_GUTTER_PX - offsetWidth;
  menuShiftPx.value = Math.min(0, furthestLeft - anchor.left);

  // Menu height plus its CSS gap, read from whichever side the menu is on now.
  const extent = opensAbove.value ? -offsetTop : offsetTop - anchor.height + offsetHeight;
  const playerOffset =
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue(PLAYER_OFFSET_VAR)) || 0;
  const roomBelow = window.innerHeight - playerOffset - VIEWPORT_GUTTER_PX - anchor.bottom;
  const roomAbove = anchor.top - VIEWPORT_GUTTER_PX;
  opensAbove.value = extent > roomBelow && extent <= roomAbove;
}

useEventListener(window, 'resize', () => {
  if (isOpen.value) placeMenu();
});

async function openMenu(step: FocusStep = 'first') {
  isOpen.value = true;
  await nextTick();
  placeMenu();
  // Focus scrolls its target into view, so the menu has to be in its final place first.
  await nextTick();
  focusItem(step);
}

function closeMenu(returnFocus: boolean) {
  isOpen.value = false;
  if (returnFocus) trigger.value?.focus();
}

function choose(target: HandoffTarget) {
  closeMenu(true);
  void openTarget(target, props.asset);
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') openIfKey(event, 'first');
  else if (event.key === 'ArrowUp') openIfKey(event, 'last');
}

function openIfKey(event: KeyboardEvent, step: FocusStep) {
  event.preventDefault();
  void openMenu(step);
}

const MENU_KEY_STEPS: Record<string, FocusStep> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeMenu(true);
    return;
  }
  // Tab leaves the menu; focus goes back to the trigger so it continues from a known place.
  if (event.key === 'Tab') {
    closeMenu(true);
    return;
  }
  const step = MENU_KEY_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  focusItem(step);
}

onClickOutside(root, () => {
  // A click on another control keeps focus there; one on empty space would drop it.
  if (isOpen.value) closeMenu(isFocusLost());
});
</script>

<template>
  <div v-if="targets.length" ref="root" class="handoff" data-testid="handoff-menu">
    <button
      ref="trigger"
      type="button"
      class="handoff__trigger"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      :aria-controls="isOpen ? menuId : undefined"
      data-testid="handoff-trigger"
      @click="isOpen ? closeMenu(true) : openMenu()"
      @keydown="onTriggerKeydown"
    >
      Use in...
    </button>
    <Transition name="handoff-menu">
      <ul
        v-if="isOpen"
        :id="menuId"
        ref="menu"
        role="menu"
        aria-label="Use in"
        class="handoff__menu"
        :class="{ 'handoff__menu--above': opensAbove }"
        :style="{ left: `${menuShiftPx}px` }"
        @keydown="onMenuKeydown"
      >
        <li v-for="target in targets" :key="target.routeName" role="none">
          <button
            ref="items"
            type="button"
            role="menuitem"
            class="handoff__item"
            :data-testid="`handoff-${target.routeName}`"
            @click="choose(target)"
          >
            {{ target.label }}
          </button>
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.handoff {
  position: relative;
  align-self: flex-start;
}

.handoff__trigger,
.handoff__item {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 1rem;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink-primary));
  cursor: pointer;
  transition: transform var(--tw-duration-fast) var(--tw-ease-out-expo);

  // The wash is its own layer so hover animates opacity, never background-color.
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    background: rgb(var(--tw-surface-2));
    opacity: 0;
    transition: opacity var(--tw-duration-fast) var(--tw-ease-out-expo);
  }

  &:hover::before,
  &:focus-visible::before {
    opacity: 1;
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--studio-accent, var(--tw-ink-primary)));
    outline-offset: 2px;
  }
}

.handoff__trigger {
  border: 1px solid rgb(var(--tw-border));
  border-radius: 9999px;
  background: transparent;
}

.handoff__menu {
  position: absolute;
  top: calc(100% + 0.25rem);
  z-index: 20;
  min-width: 12rem;
  max-width: calc(100vw - 2rem);
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 0.75rem;
  background: rgb(var(--tw-surface-1));
}

.handoff__menu--above {
  top: auto;
  bottom: calc(100% + 0.25rem);
}

.handoff__item {
  width: 100%;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  text-align: left;
  white-space: nowrap;
}

// M15: the menu rises 8px into place.
.handoff-menu-enter-active {
  transition:
    transform var(--tw-duration-base) var(--tw-ease-out-expo),
    opacity var(--tw-duration-base) var(--tw-ease-out-expo);
}

.handoff-menu-leave-active {
  transition:
    transform var(--tw-duration-fast) var(--tw-ease-out-expo),
    opacity var(--tw-duration-fast) var(--tw-ease-out-expo);
}

.handoff-menu-enter-from,
.handoff-menu-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .handoff__trigger,
  .handoff__item {
    transition: none;

    &:active {
      transform: none;
    }
  }

  // 150ms mirrors MOTION_REDUCED_FADE_MS: the reduced-motion fallback is a short opacity fade.
  .handoff__trigger::before,
  .handoff__item::before,
  .handoff-menu-enter-active,
  .handoff-menu-leave-active {
    transition: opacity 150ms var(--tw-ease-out-expo);
  }

  .handoff-menu-enter-from,
  .handoff-menu-leave-to {
    transform: none;
  }
}
</style>
