<script setup lang="ts">
/** One labelled part of the song: its rule, its words, and controls to move or delete it. */
import { computed, useTemplateRef } from 'vue';

import { SECTION_RULE_CLASS, UNTYPED_RULE_CLASS } from '@/components/Song/songPresets';

import type { LyricsSection } from '@/composables/useLyricsSections';

const REVEAL_CLASS =
  'tw-opacity-0 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-hover/block:tw-opacity-100 group-focus-within/block:tw-opacity-100 [@media(hover:none)]:tw-opacity-100 max-md:tw-opacity-100 motion-reduce:tw-duration-fast';
const TOOL_CLASS =
  "tw-relative tw-inline-flex tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-muted after:tw-absolute after:-tw-inset-1.5 after:tw-content-[''] max-md:after:-tw-inset-2.5 hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent";
const KEY_OFFSET: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
/** Input that arrives in bulk and may carry tag lines. */
const BULK_INPUT_TYPES = new Set(['insertFromPaste', 'insertFromDrop']);
const FIRST_LINE_PLACEHOLDER = 'Start with a line you can’t stop humming…';

const props = withDefaults(
  defineProps<{
    section: LyricsSection;
    /** 1-based place in the song, spoken when two parts share a label. */
    position: number;
    total: number;
    /** Another part has the same label ("Chorus" twice). */
    isRepeated?: boolean;
    active?: boolean;
    /** Untagged opening lines cannot move: below a tag they would join that part. */
    movable?: boolean;
    dragging?: boolean;
    /** Larger type for the expanded sheet. */
    page?: boolean;
  }>(),
  {
    isRepeated: false,
    active: false,
    movable: true,
    dragging: false,
    page: false,
  },
);

const emit = defineEmits<{
  update: [body: string];
  caret: [offset: number];
  move: [offset: number];
  grab: [event: PointerEvent];
  remove: [];
  leave: [];
  pasted: [caret: number];
}>();

const input = useTemplateRef<HTMLTextAreaElement>('input');

const isOnlyUntagged = computed(() => props.total === 1 && !props.movable);
const place = computed(() =>
  props.isRepeated ? `, part ${props.position} of ${props.total}` : '',
);
const partName = computed(() => `${props.section.label}${place.value}`);
const inputLabel = computed(() =>
  props.movable ? `${props.section.label} lyrics${place.value}` : 'Lyrics',
);
const ruleClass = computed(() =>
  props.section.type ? SECTION_RULE_CLASS[props.section.type] : UNTYPED_RULE_CLASS,
);
const textClass = computed(() =>
  props.page
    ? 'tw-text-[1.1875rem] tw-leading-[1.7] max-md:tw-text-[1.0625rem]'
    : 'tw-text-base tw-leading-[1.65]',
);
const placeholder = computed(() =>
  isOnlyUntagged.value || props.position === 1
    ? FIRST_LINE_PLACEHOLDER
    : `Write the ${props.section.label.toLowerCase()}…`,
);

function reportCaret() {
  emit('caret', input.value?.selectionStart ?? 0);
}

function onInput(event: Event) {
  const field = event.target as HTMLTextAreaElement;
  emit('update', field.value);
  reportCaret();
  // The `paste` event fires before the text lands, so the split waits for this one.
  if (BULK_INPUT_TYPES.has((event as InputEvent).inputType)) emit('pasted', field.selectionStart);
}

function onGripKeydown(event: KeyboardEvent) {
  const offset = KEY_OFFSET[event.key];
  if (!offset) return;
  event.preventDefault();
  emit('move', offset);
}
</script>

<template>
  <div
    :role="movable ? 'group' : undefined"
    :aria-label="movable ? partName : undefined"
    :data-block-id="section.id"
    class="tw-group/block tw-relative tw-isolate tw-grid tw-grid-cols-[1.375rem_1fr] tw-rounded-xl tw-py-2.5 before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-accent/10 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] motion-reduce:before:tw-duration-fast"
    :class="{
      'before:tw-opacity-100': active,
      'tw-z-10 tw-cursor-grabbing tw-bg-canvas tw-shadow-elevated': dragging,
    }"
    data-testid="lyrics-block"
  >
    <button
      v-if="movable && total > 1"
      type="button"
      :aria-label="`Move ${partName}`"
      aria-description="Use the up and down arrow keys, or drag"
      class="tw-size-[1.375rem] tw-cursor-grab tw-touch-none active:tw-cursor-grabbing"
      :class="[TOOL_CLASS, REVEAL_CLASS]"
      data-lyrics-grip
      data-testid="lyrics-block-grip"
      @pointerdown="emit('grab', $event)"
      @keydown="onGripKeydown"
    >
      <svg class="tw-size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M9 4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-6 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-6 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"
        />
      </svg>
    </button>

    <div class="tw-relative tw-col-start-2 tw-min-w-0 tw-pl-3.5 tw-pr-3">
      <span
        class="tw-absolute tw-inset-y-0 tw-left-0 tw-w-0.5 tw-rounded-full"
        :class="ruleClass"
        aria-hidden="true"
      />
      <div v-if="movable" class="tw-mb-1 tw-flex tw-min-h-6 tw-items-center tw-justify-between">
        <span
          class="tw-text-[0.71875rem] tw-font-bold tw-uppercase tw-tracking-[0.14em]"
          :class="section.type === 'chorus' ? 'tw-text-studio-accent' : 'tw-text-ink-muted'"
          >{{ section.label }}</span
        >
        <button
          type="button"
          :aria-label="`Delete ${partName}`"
          class="tw-size-6"
          :class="[TOOL_CLASS, REVEAL_CLASS]"
          data-testid="lyrics-block-delete"
          @click="emit('remove')"
        >
          <svg
            class="tw-size-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <!-- The hidden copy sets the height, so the text area grows with its words. -->
      <div class="tw-grid tw-grid-cols-[minmax(0,1fr)]" :class="textClass">
        <div
          class="tw-invisible tw-whitespace-pre-wrap [grid-area:1/1] [overflow-wrap:anywhere]"
          :class="{ 'tw-min-h-[var(--lyrics-blank-height,8rem)]': isOnlyUntagged }"
          aria-hidden="true"
        >
          {{ `${section.body} ` }}
        </div>
        <textarea
          ref="input"
          rows="1"
          :value="section.body"
          :aria-label="inputLabel"
          :placeholder="placeholder"
          class="tw-m-0 tw-block tw-w-full tw-resize-none tw-overflow-hidden tw-rounded-sm tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-primary tw-caret-accent placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-4 focus-visible:tw-outline-accent [font:inherit] [grid-area:1/1] [overflow-wrap:anywhere]"
          data-testid="lyrics-input"
          @input="onInput"
          @focus="reportCaret"
          @click="reportCaret"
          @keyup="reportCaret"
          @blur="emit('leave')"
        />
      </div>
    </div>
  </div>
</template>
