<script setup lang="ts">
/** Sort choice: a pill that opens a listbox. Focus opens on the current sort and returns to the pill. */
import type { MediaListSort } from '@visual-ai/shared';
import { ref, useId } from 'vue';

import Popover from '@/components/primitives/Popover.vue';

import { SORT_LABEL } from './libraryView';

const props = defineProps<{
  sort: MediaListSort;
  options: readonly MediaListSort[];
  /** Phones on the Library page show the icon only; the name stays for assistive tech. */
  iconOnlyOnPhone?: boolean;
}>();
const emit = defineEmits<{ change: [sort: MediaListSort] }>();

const PANEL_CLASS =
  'tw-rounded-card-lg tw-bg-canvas tw-p-2 tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-hairline';
const CURRENT_OPTION_SELECTOR = '[role="option"][aria-selected="true"]';

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const listId = useId();

function closeToTrigger() {
  open.value = false;
  root.value?.querySelector<HTMLElement>('[aria-haspopup="listbox"]')?.focus();
}

function choose(option: MediaListSort) {
  closeToTrigger();
  if (option !== props.sort) emit('change', option);
}

/** A native select jumps to the option a typed letter starts; every label starts differently. */
function onListKeydown(event: KeyboardEvent) {
  // The list sits at the end of <body>, so Tab from it would land nowhere useful.
  if (event.key === 'Tab') {
    event.preventDefault();
    closeToTrigger();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const index = props.options.findIndex(
    (option) => SORT_LABEL[option][0].toLowerCase() === event.key.toLowerCase(),
  );
  if (index === -1) return;
  event.preventDefault();
  const list = event.currentTarget as HTMLElement;
  list.querySelectorAll<HTMLElement>('[role="option"]')[index]?.focus();
}
</script>

<template>
  <span ref="root" class="tw-inline-flex tw-flex-none">
    <Popover
      v-model:open="open"
      unstyled-trigger
      animated
      motion="rise"
      placement="bottom-end"
      :trap-focus="false"
      :dialog-role="false"
      :autofocus-selector="CURRENT_OPTION_SELECTOR"
      :panel-class="PANEL_CLASS"
    >
      <template #trigger="{ triggerProps }">
        <button
          v-bind="triggerProps"
          aria-haspopup="listbox"
          :aria-controls="open ? listId : undefined"
          :aria-label="`Sort: ${SORT_LABEL[sort]}`"
          data-testid="library-sort"
          class="tw-group/sort tw-relative tw-isolate tw-inline-flex tw-h-10 tw-cursor-pointer tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-canvas tw-px-3 tw-text-sm tw-font-medium tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-accent-subtle before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:tw-ring-ink-muted active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-expanded:tw-ring-accent/50 aria-expanded:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
        >
          <svg
            class="tw-size-4 tw-flex-none tw-text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M8 4.5v15M4.5 16 8 19.5 11.5 16M16 19.5v-15M12.5 8 16 4.5 19.5 8" />
          </svg>
          <span data-testid="library-sort-label" :class="iconOnlyOnPhone && 'max-md:tw-hidden'">{{
            SORT_LABEL[sort]
          }}</span>
          <svg
            class="tw-size-3.5 tw-flex-none tw-text-ink-muted tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-aria-expanded/sort:tw-rotate-180 motion-reduce:tw-transition-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </template>
      <div :id="listId" role="listbox" aria-label="Sort" @keydown="onListKeydown">
        <button
          v-for="option in options"
          :key="option"
          type="button"
          role="option"
          tabindex="-1"
          :aria-selected="option === sort"
          :data-testid="`library-sort-${option}`"
          class="tw-group/option tw-relative tw-isolate tw-flex tw-min-h-10 tw-w-full tw-items-center tw-justify-between tw-gap-4 tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-3 tw-text-left tw-text-[0.9375rem] tw-font-medium tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent focus-visible:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
          @click="choose(option)"
        >
          {{ SORT_LABEL[option] }}
          <svg
            class="tw-size-4 tw-flex-none tw-text-accent tw-opacity-0 group-aria-selected/option:tw-opacity-100"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </button>
      </div>
    </Popover>
  </span>
</template>
