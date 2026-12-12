<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';

import { aspectFrameSize, parseAspectRatio } from '@/utils/aspectFrame';
import type { ASPECT_RATIOS } from '@/utils/constants';

import AspectRatioPreview from '@/components/Dashboard/Sidebar/AspectRatioPreview.vue';
import ChevronCaret from '@/components/primitives/ChevronCaret.vue';
import Popover from '@/components/primitives/Popover.vue';

type AspectOption = (typeof ASPECT_RATIOS)[number];

const props = defineProps<{
  options: AspectOption[];
  modelValue: AspectOption;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: AspectOption];
}>();

const TRIGGER_ICON_BOX = { width: 16, height: 16, padding: 0 };

const open = ref(false);
const hovered = ref<AspectOption | null>(null);
const root = ref<HTMLElement | null>(null);

/** Shape order: portrait, square, landscape; auto last. Within a shape, nearest to square first. */
function shapeRank(title: string): number {
  const ratio = parseAspectRatio(title);
  if (!ratio) return 3;
  if (ratio.w === ratio.h) return 1;
  return ratio.w < ratio.h ? 0 : 2;
}

function squareDistance(title: string): number {
  const ratio = parseAspectRatio(title);
  return ratio ? Math.abs(Math.log(ratio.w / ratio.h)) : 0;
}

const orderedOptions = computed(() =>
  [...props.options].sort((a, b) => {
    const rank = shapeRank(a.title) - shapeRank(b.title);
    if (rank !== 0) return rank;
    // Portrait runs tall to square, landscape runs square to wide.
    const dist = squareDistance(a.title) - squareDistance(b.title);
    return shapeRank(a.title) === 0 ? -dist : dist;
  }),
);

const previewed = computed(() => hovered.value ?? props.modelValue);
const liveLabel = computed(() => `${previewed.value.name} ${previewed.value.title}`);

const triggerIcon = computed(() => aspectFrameSize(props.modelValue.title, TRIGGER_ICON_BOX));
const isAutoSelected = computed(() => props.modelValue.title === 'auto');

function focusTrigger() {
  root.value?.querySelector<HTMLElement>('[data-testid="aspect-trigger"]')?.focus();
}

function commit(ratio: AspectOption) {
  emit('update:modelValue', ratio);
  open.value = false;
  hovered.value = null;
  void nextTick(focusTrigger);
}

/** Touch taps commit directly, so only a real mouse drives the hover preview. */
function onChipPointerEnter(event: PointerEvent, ratio: AspectOption) {
  if (event.pointerType === 'mouse') hovered.value = ratio;
}

function onListFocusOut(event: FocusEvent) {
  const next = event.relatedTarget;
  if (next instanceof Node && (event.currentTarget as HTMLElement).contains(next)) return;
  hovered.value = null;
}

function onListKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const chips = Array.from(
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]'),
  );
  const index = chips.indexOf(document.activeElement as HTMLElement);
  const step = event.key === 'ArrowRight' ? 1 : -1;
  event.preventDefault();
  chips[(index + step + chips.length) % chips.length]?.focus();
}

function setOpen(value: boolean) {
  open.value = value;
  if (!value) hovered.value = null;
}
</script>

<template>
  <div ref="root" class="aspect-root" data-testid="aspect-ratio-picker" data-tour="sizes">
    <Popover
      :open="open"
      unstyled-trigger
      autofocus-selector='[aria-selected="true"]'
      @update:open="setOpen"
    >
      <template #trigger="{ open: isOpen, triggerProps }">
        <button
          v-bind="triggerProps as Record<string, unknown>"
          data-testid="aspect-trigger"
          :aria-label="`Aspect ratio, ${modelValue.title}`"
          class="aspect-trigger"
        >
          <span class="tw-text-body-sm tw-font-medium tw-text-ink">Aspect ratio</span>
          <span class="tw-flex tw-items-center tw-gap-2 tw-text-body-sm tw-text-ink-muted">
            <svg
              class="aspect-trigger__icon"
              viewBox="0 0 16 16"
              width="16"
              height="16"
              aria-hidden="true"
            >
              <rect
                :x="triggerIcon.x"
                :y="triggerIcon.y"
                :width="triggerIcon.width"
                :height="triggerIcon.height"
                rx="2"
                :stroke-dasharray="isAutoSelected ? '3 2' : undefined"
              />
            </svg>
            <span data-testid="aspect-trigger-value" class="tw-tabular-nums">{{
              modelValue.title
            }}</span>
            <ChevronCaret :open="isOpen" />
          </span>
        </button>
      </template>

      <div class="aspect-panel" data-testid="aspect-panel">
        <AspectRatioPreview :title="previewed.title" :name="previewed.name" />
        <span class="tw-sr-only" aria-live="polite">{{ liveLabel }}</span>
        <div
          class="aspect-chips"
          role="listbox"
          aria-label="Aspect ratio"
          @keydown="onListKeydown"
          @pointerleave="hovered = null"
          @focusout="onListFocusOut"
        >
          <button
            v-for="ratio in orderedOptions"
            :key="ratio.title"
            type="button"
            role="option"
            class="aspect-chip"
            :data-testid="`aspect-${ratio.title}`"
            :aria-selected="modelValue.title === ratio.title"
            :aria-label="`${ratio.name} ${ratio.title}`"
            @pointerenter="onChipPointerEnter($event, ratio)"
            @focus="hovered = ratio"
            @click="commit(ratio)"
          >
            {{ ratio.title === 'auto' ? 'Auto' : ratio.title }}
          </button>
        </div>
      </div>
    </Popover>
  </div>
</template>

<style scoped>
/* Popover's wrapper is inline-block; the trigger row must span the rail. */
.aspect-root :deep(> .tw-inline-block) {
  display: block;
  width: 100%;
}

.aspect-trigger {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 2.5rem;
  padding: 0 0.75rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.5rem;
  background: rgb(var(--tw-surface-2));
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    transform 150ms ease;
}

.aspect-trigger:hover {
  border-color: rgb(var(--tw-accent) / 0.4);
  background: rgb(var(--tw-surface-3));
}

.aspect-trigger:active {
  transform: scale(0.985);
}

.aspect-trigger:focus-visible,
.aspect-chip:focus-visible {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 3px;
}

.aspect-trigger__icon rect {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
}

.aspect-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(15rem, calc(100vw - 4rem));
}

.aspect-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.aspect-chip {
  min-height: 2rem;
  padding: 0 0.75rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 999px;
  font-size: 0.8125rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tw-ink-muted));
  transition:
    background-color 150ms ease,
    color 150ms ease,
    border-color 150ms ease,
    transform 150ms ease;
}

.aspect-chip:hover {
  color: rgb(var(--tw-ink));
  border-color: rgb(var(--tw-accent) / 0.5);
}

.aspect-chip:active {
  transform: scale(0.95);
}

.aspect-chip[aria-selected='true'] {
  background: rgb(var(--tw-ink));
  border-color: rgb(var(--tw-ink));
  color: rgb(var(--tw-canvas));
}

@media (max-width: 767.98px) {
  .aspect-trigger {
    min-height: 2.75rem;
  }

  .aspect-chip {
    min-height: 2.75rem;
    min-width: 2.75rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .aspect-trigger,
  .aspect-chip {
    transition: none;
  }

  .aspect-trigger:active,
  .aspect-chip:active {
    transform: none;
  }
}
</style>
