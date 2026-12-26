<script setup lang="ts">
/** Every cue the model performs, under group headings; the popover and the sheet both show it. */
import { getModelDefinition, type SpeechModelKey } from '@visual-ai/shared';
import { computed } from 'vue';

import CueButton from '@/components/Speech/CueButton.vue';
import {
  CUE_GROUP_LABELS,
  cueGroups,
  cueLabel,
  groupedTagItems,
  type TtsTagItem,
} from '@/components/Speech/cueLabels';

const INWORLD_2_KEY: SpeechModelKey = 'INWORLD_TTS_2';

const props = defineProps<{ modelKey: SpeechModelKey }>();
defineEmits<{ insert: [item: TtsTagItem] }>();

const groups = computed(() => cueGroups(groupedTagItems(props.modelKey)));
const hint = computed(() =>
  props.modelKey === INWORLD_2_KEY
    ? `Tags for ${getModelDefinition(props.modelKey).label} go before the text they affect.`
    : 'A cue plays where you place it in the script.',
);
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-3.5" data-testid="tag-menu">
    <section
      v-for="{ group, entries } in groups"
      :key="group"
      role="group"
      :aria-label="CUE_GROUP_LABELS[group]"
      class="tw-flex tw-flex-wrap tw-gap-x-1.5 tw-gap-y-2 max-md:tw-gap-y-4"
    >
      <span
        class="tw-w-full tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
        aria-hidden="true"
      >
        {{ CUE_GROUP_LABELS[group] }}
      </span>
      <CueButton
        v-for="{ item } in entries"
        :key="item.key"
        :label="cueLabel(item)"
        data-testid="tag-insert"
        :data-tag="item.label"
        @click="$emit('insert', item)"
      />
    </section>
    <p class="tw-m-0 tw-text-xs tw-text-ink-muted" data-testid="tts-hint">{{ hint }}</p>
  </div>
</template>
