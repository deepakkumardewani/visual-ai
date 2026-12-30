<script setup lang="ts">
/** Type tabs of the Library page: a tablist with roving tabindex, counts and the M1 underline. */
import type { HistoryChipId } from '@/pages/utils';
import { nextTick, onMounted, ref, watch } from 'vue';

export interface LibraryTab {
  id: HistoryChipId;
  label: string;
  count: number;
}

const props = defineProps<{
  tabs: readonly LibraryTab[];
  selected: HistoryChipId;
  /** Id of the tabpanel every tab controls. */
  panelId: string;
  /** Prefix for tab ids, so the panel can point back with aria-labelledby. */
  idBase: string;
  /** False while the numbers are not known yet; a stale or partial count is never shown. */
  showCounts?: boolean;
}>();

const emit = defineEmits<{ select: [id: HistoryChipId] }>();

/** Room kept beside a revealed tab, so it never sits flush against the screen edge. */
const REVEAL_GUTTER_PX = 8;

const tablist = ref<HTMLElement | null>(null);

function targetIndex(key: string, current: number): number | null {
  const last = props.tabs.length - 1;
  switch (key) {
    case 'ArrowRight':
      return current === last ? 0 : current + 1;
    case 'ArrowLeft':
      return current === 0 ? last : current - 1;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}

async function onKeydown(event: KeyboardEvent) {
  const current = props.tabs.findIndex((tab) => tab.id === props.selected);
  const next = targetIndex(event.key, current);
  if (next === null) return;
  event.preventDefault();
  emit('select', props.tabs[next].id);
  await nextTick();
  const button = tablist.value?.querySelectorAll<HTMLElement>('[role="tab"]')[next];
  button?.focus();
}

/**
 * Brings the selected tab into view by the shortest way. Only the strip scrolls: scrollIntoView
 * would also move the page whenever the strip itself is scrolled away.
 */
function revealSelected() {
  const strip = tablist.value;
  const selectedTab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!strip || !selectedTab) return;
  const view = strip.getBoundingClientRect();
  const tab = selectedTab.getBoundingClientRect();
  const hiddenLeft = view.left + REVEAL_GUTTER_PX - tab.left;
  const hiddenRight = tab.right + REVEAL_GUTTER_PX - view.right;
  if (hiddenLeft > 0) strip.scrollLeft -= hiddenLeft;
  else if (hiddenRight > 0) strip.scrollLeft += hiddenRight;
}

onMounted(revealSelected);
// Counts widen the tabs, so a tab that fitted can be pushed out. Compared by value: a new but
// equal list must not undo the user's own scrolling.
watch(
  [() => props.selected, () => props.showCounts, () => props.tabs.map((tab) => tab.count).join()],
  revealSelected,
  { flush: 'post' },
);
</script>

<template>
  <div
    ref="tablist"
    role="tablist"
    aria-label="Library type"
    class="library-tabs tw-flex tw-min-w-0 tw-gap-0.5 tw-overflow-x-auto"
    data-testid="library-tabs"
    @keydown="onKeydown"
  >
    <button
      v-for="tab in tabs"
      :id="`${idBase}-${tab.id}`"
      :key="tab.id"
      type="button"
      role="tab"
      :aria-selected="tab.id === selected"
      :aria-controls="panelId"
      :tabindex="tab.id === selected ? 0 : -1"
      :data-testid="`library-tab-${tab.id}`"
      class="tw-group/tab tw-relative tw-isolate tw-inline-flex tw-h-11 tw-flex-none tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-card tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-[0.90625rem] tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-0.125rem] focus-visible:tw-outline-accent active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 md:tw-px-3.5"
      :class="
        tab.id === selected
          ? 'tw-font-semibold tw-text-ink-primary'
          : 'tw-font-medium tw-text-ink-muted'
      "
      @click="emit('select', tab.id)"
    >
      <span
        aria-hidden="true"
        class="-tw-z-10 tw-absolute tw-inset-x-0.5 tw-inset-y-1.5 tw-rounded-[0.625rem] tw-bg-ink-muted/10 tw-opacity-0 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-hover/tab:tw-opacity-100 motion-reduce:tw-duration-fast"
      />
      {{ tab.label }}
      <span
        v-if="showCounts && tab.count > 0"
        class="tw-text-[0.78125rem] tw-font-medium tw-tabular-nums"
        :class="tab.id === selected ? 'tw-text-accent-text' : 'tw-text-ink-muted'"
        :data-testid="`library-tab-count-${tab.id}`"
        >{{ tab.count }}</span
      >
      <span
        aria-hidden="true"
        class="tw-absolute tw-inset-x-3 tw-bottom-0 tw-h-0.5 tw-rounded-full tw-bg-accent tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
        :class="tab.id === selected ? 'tw-scale-x-100' : 'tw-scale-x-0'"
      />
    </button>
  </div>
</template>

<style scoped>
.library-tabs {
  scrollbar-width: none;
}
</style>
