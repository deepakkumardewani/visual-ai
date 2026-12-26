<script lang="ts">
/**
 * The cues most scripts use, in toolbar order. Some models have no tag for a mood but take it as a
 * direction, so each cue lists what can stand for it. A cue with no match gives its place away.
 */
const QUICK_CUES: readonly { ids: readonly string[]; label?: string }[] = [
  { ids: ['pause'] },
  { ids: ['whispering', 'whisper in a hushed style'], label: 'Whisper' },
  { ids: ['laugh'] },
  { ids: ['sigh'] },
  { ids: ['happy'] },
  { ids: ['sad', 'say sadly with deliberate pauses in a low voice'], label: 'Sad' },
  { ids: ['breathe'] },
  { ids: ['cough'] },
];
const QUICK_CUE_COUNT = 6;

const PANEL_CLASS =
  'tw-w-[21rem] tw-rounded-2xl tw-border tw-border-solid tw-border-border tw-bg-canvas tw-p-3.5 tw-text-ink-primary tw-shadow-elevated';
</script>

<script setup lang="ts">
import type { SpeechModelKey } from '@visual-ai/shared';
import { useMediaQuery } from '@vueuse/core';
import { computed, ref, useId } from 'vue';

import Popover from '@/components/primitives/Popover.vue';
import CueButton from '@/components/Speech/CueButton.vue';
import { cueLabel, groupedTagItems, type TtsTagItem } from '@/components/Speech/cueLabels';
import CueMenu from '@/components/Speech/CueMenu.vue';
import BottomSheet from '@/components/Studio/BottomSheet.vue';

import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

const MORE_LABEL = 'More cues';

const props = defineProps<{ modelKey: SpeechModelKey }>();
const emit = defineEmits<{ insert: [item: TtsTagItem] }>();

const isMoreOpen = ref(false);
const isTouchWidth = useMediaQuery(TOUCH_WIDTH_QUERY);
const sheetId = useId();

/** What an item is matched by: a tag's id, a direction's own words, or "pause". */
function cueId({ node }: TtsTagItem) {
  if (node.type === 'tag') return node.id;
  return node.type === 'direction' ? node.text : node.type;
}

const items = computed(() => groupedTagItems(props.modelKey));
const quickItems = computed(() => {
  const preferred = QUICK_CUES.flatMap(({ ids, label }) => {
    const item = items.value.find((entry) => ids.includes(cueId(entry)));
    return item ? [{ item, label: label ?? cueLabel(item) }] : [];
  });
  const others = items.value
    .filter(({ node }) => node.type === 'tag')
    .filter((item) => !preferred.some((quick) => quick.item === item))
    .map((item) => ({ item, label: cueLabel(item) }));
  return [...preferred, ...others].slice(0, QUICK_CUE_COUNT);
});

/** Cue buttons do not take focus on a tap, so the sheet is told where to return it. */
function toggleSheet({ currentTarget }: MouseEvent) {
  if (!isMoreOpen.value && currentTarget instanceof HTMLElement) currentTarget.focus();
  isMoreOpen.value = !isMoreOpen.value;
}

function insertFromMenu(item: TtsTagItem) {
  isMoreOpen.value = false;
  emit('insert', item);
}
</script>

<template>
  <div
    role="toolbar"
    aria-label="Insert a cue"
    class="tw-flex tw-items-center tw-gap-1 tw-pr-3.5"
    data-testid="tag-toolbar"
  >
    <!-- The cues scroll when they run out of room; More stays put beside them. -->
    <div
      class="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-overflow-x-auto tw-py-2.5 tw-pl-3.5 tw-pr-0.5 [scrollbar-width:none]"
    >
      <span
        class="tw-mr-1 tw-shrink-0 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
        aria-hidden="true"
      >
        Cues
      </span>
      <CueButton
        v-for="{ item, label } in quickItems"
        :key="item.key"
        :label="label"
        data-testid="tag-insert"
        :data-tag="item.label"
        @click="emit('insert', item)"
      />
    </div>
    <template v-if="isTouchWidth">
      <CueButton
        label="More"
        :expanded="isMoreOpen"
        :aria-label="MORE_LABEL"
        aria-haspopup="dialog"
        :aria-controls="sheetId"
        data-testid="tag-more"
        @click="toggleSheet"
      >
        <kbd class="tw-font-body tw-text-xs tw-text-ink-muted" title="Type / in the script">/</kbd>
      </CueButton>
      <BottomSheet
        v-model:open="isMoreOpen"
        :label="MORE_LABEL"
        :panel-id="sheetId"
        body-class="tw-px-4 tw-pb-6 tw-pt-3"
      >
        <CueMenu :model-key="modelKey" @insert="insertFromMenu" />
      </BottomSheet>
    </template>
    <Popover
      v-else
      v-model:open="isMoreOpen"
      unstyled-trigger
      animated
      :trap-focus="false"
      :panel-class="PANEL_CLASS"
      class="tw-shrink-0"
    >
      <template #trigger="{ triggerProps }">
        <CueButton
          v-bind="triggerProps"
          label="More"
          :expanded="isMoreOpen"
          :aria-label="MORE_LABEL"
          data-testid="tag-more"
        >
          <kbd class="tw-font-body tw-text-xs tw-text-ink-muted" title="Type / in the script"
            >/</kbd
          >
        </CueButton>
      </template>
      <CueMenu :model-key="modelKey" @insert="insertFromMenu" />
    </Popover>
  </div>
</template>
