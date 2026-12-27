<script setup lang="ts">
import {
  MODEL_REGISTRY,
  TTS_VOICES,
  type MediaModelKey,
  type SpeechModelKey,
} from '@visual-ai/shared';
import { computed } from 'vue';

import { formatTimeCode } from '@/utils/timeCode';
import CreditCostBadge from '@/components/primitives/CreditCostBadge.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import SegmentedControl from '@/components/primitives/SegmentedControl.vue';
import {
  CUE_GROUP_LABELS,
  cueGroups,
  cueLabel,
  groupedTagItems,
} from '@/components/Speech/cueLabels';
import VoiceMiniCard from '@/components/Speech/VoiceMiniCard.vue';
import {
  AUTO_LENGTH,
  draftNotes,
  headlineLimit,
  kindTag,
  lengthOptions,
  lockedSetting,
  mediaGlyph,
  specRows,
  type LengthChoice,
  type MediaDraftSummary,
  type MediaModelUnavailable,
  type ModelQuote,
} from '@/components/Studio/mediaModelOptions';

import type { Model } from '@/types/model';

import { getProviderDisplayName } from '@/utils/models';
import { voiceDisplayName } from '@/utils/voiceTraits';

const props = withDefaults(
  defineProps<{
    model: Model;
    modelKey: MediaModelKey;
    /** The model the composer uses right now. */
    current: boolean;
    draft: MediaDraftSummary;
    /** What this model costs at the picked length. */
    quote: ModelQuote;
    unavailable?: MediaModelUnavailable;
    /** Off where the host already lists the draft notes (the modal's left pane). */
    showDraftNotes?: boolean;
  }>(),
  { unavailable: undefined, showDraftNotes: true },
);

const length = defineModel<LengthChoice>('length', { required: true });

const lengthChoices = computed(() => (props.unavailable ? [] : lengthOptions(props.modelKey)));
const locked = computed(() =>
  lockedSetting(props.modelKey, {
    title: props.model.title,
    unavailable: props.unavailable,
    tracksLength: props.draft.durationSec !== undefined,
  }),
);
const costSuffix = computed(() => {
  const { seconds } = props.quote;
  if (seconds === undefined) return props.draft.textChars ? ' for this script' : '';
  const time = formatTimeCode(seconds);
  return length.value === AUTO_LENGTH ? ` for Auto (${time})` : ` for ${time}`;
});
const rows = computed(() => specRows(props.modelKey));
const voiceCatalog = computed(() => MODEL_REGISTRY[props.modelKey].media?.voices);
const voices = computed(() => (voiceCatalog.value ? TTS_VOICES[voiceCatalog.value] : []));
const cues = computed(() =>
  voiceCatalog.value ? cueGroups(groupedTagItems(props.modelKey as SpeechModelKey)) : [],
);
const limitTag = computed(() => headlineLimit(props.modelKey));
const notes = computed(() => draftNotes(props.modelKey, props.draft));
const flaggedNotes = computed(() => notes.value.filter((note) => note.tone !== 'carry'));
</script>

<template>
  <article
    class="tw-flex tw-flex-col tw-gap-5"
    :aria-labelledby="`media-model-title-${modelKey}`"
    data-testid="media-model-details"
  >
    <div class="tw-flex tw-items-center tw-gap-3.5">
      <span
        class="tw-grid tw-size-12 tw-shrink-0 tw-place-items-center tw-rounded-card tw-bg-surface-2 tw-ring-1 tw-ring-inset tw-ring-hairline"
      >
        <ProviderIcon :provider="model.provider" :glyph="mediaGlyph(modelKey)" />
      </span>
      <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent">
        {{ getProviderDisplayName(model.provider) }}
      </span>
    </div>

    <div class="tw-flex tw-flex-col tw-gap-1.5">
      <h2
        :id="`media-model-title-${modelKey}`"
        class="tw-m-0 tw-font-display tw-text-display-md tw-font-normal tw-text-ink-primary"
      >
        {{ model.title }}
      </h2>
      <p class="tw-m-0 tw-max-w-[60ch] tw-text-body-base tw-text-ink">{{ model.description }}</p>
    </div>

    <ul class="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1.5 tw-p-0" aria-label="Highlights">
      <li
        v-if="current"
        class="tw-inline-flex tw-h-6 tw-items-center tw-whitespace-nowrap tw-rounded-full tw-px-2 tw-text-body-sm tw-font-semibold tw-text-accent tw-ring-1 tw-ring-inset tw-ring-accent/50"
      >
        Selected
      </li>
      <li
        v-for="tag in [kindTag(modelKey), limitTag].filter(Boolean)"
        :key="tag ?? ''"
        class="tw-inline-flex tw-h-6 tw-items-center tw-whitespace-nowrap tw-rounded-full tw-px-2 tw-text-body-sm tw-font-semibold tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
      >
        {{ tag }}
      </li>
    </ul>

    <p
      v-if="unavailable"
      class="tw-m-0 tw-rounded-card tw-bg-surface-2 tw-px-3 tw-py-2 tw-text-body-sm tw-text-ink"
      data-testid="media-model-unavailable"
    >
      {{ unavailable.reason }}
    </p>

    <dl
      class="tw-m-0 tw-grid tw-grid-cols-[minmax(0,8.75rem)_minmax(0,1fr)] tw-gap-x-4 tw-gap-y-2.5 tw-text-body-sm"
    >
      <template v-for="row in rows" :key="row.term">
        <dt class="tw-text-ink-muted">{{ row.term }}</dt>
        <dd class="tw-m-0 tw-text-ink-primary">{{ row.value }}</dd>
      </template>
    </dl>

    <div
      v-if="lengthChoices.length || locked"
      class="tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-pt-4"
    >
      <SegmentedControl
        v-if="lengthChoices.length"
        v-model="length"
        class="tw-self-start"
        :options="lengthChoices"
        label="Length"
      />
      <div v-else-if="locked" class="tw-flex tw-flex-col tw-gap-2" data-testid="media-model-locked">
        <span class="tw-text-body-sm tw-font-medium tw-text-ink-muted">{{ locked.label }}</span>
        <span
          class="tw-inline-flex tw-self-start tw-rounded-chip tw-border tw-border-solid tw-border-hairline tw-bg-surface-2 tw-p-1"
        >
          <span
            class="tw-inline-flex tw-min-h-[2.75rem] tw-items-center tw-gap-2 tw-px-3 tw-text-body-sm"
          >
            <svg
              class="tw-size-3.5 tw-text-ink-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span class="tw-font-semibold tw-tabular-nums tw-text-ink-primary">{{
              locked.value
            }}</span>
            <span class="tw-text-ink-muted">{{ locked.hint }}</span>
          </span>
        </span>
      </div>
    </div>

    <p
      class="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-text-body-sm tw-text-ink-muted"
      data-testid="media-model-cost"
      aria-live="polite"
    >
      <span>Cost now</span>
      <template v-if="quote.credits !== null">
        <span
          class="tw-inline-flex tw-rounded-full tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline [&_svg]:tw-text-accent"
        >
          <CreditCostBadge :cost="quote.credits" />
        </span>
        <span class="tw-tabular-nums tw-text-ink-primary">
          {{ quote.credits }} {{ quote.credits === 1 ? 'credit' : 'credits' }}{{ costSuffix }}
        </span>
      </template>
      <span v-else class="tw-text-ink-primary">Priced when your input is ready</span>
    </p>

    <section
      v-if="voiceCatalog"
      :aria-labelledby="`media-model-voices-${modelKey}`"
      class="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-pt-4"
      data-testid="media-model-voices"
    >
      <h3
        :id="`media-model-voices-${modelKey}`"
        class="tw-m-0 tw-font-body tw-text-body-sm tw-font-medium tw-text-ink-muted"
      >
        {{ voices.length }} {{ voices.length === 1 ? 'voice' : 'voices' }}
      </h3>
      <ul class="tw-m-0 tw-grid tw-list-none tw-gap-2 tw-p-0 sm:tw-grid-cols-2">
        <li v-for="entry in voices" :key="entry.id" class="tw-min-w-0">
          <VoiceMiniCard
            :catalog="voiceCatalog"
            :voice-id="entry.id"
            :name="voiceDisplayName(entry.id)"
            :model-name="model.title"
          />
        </li>
      </ul>
    </section>

    <section
      v-if="cues.length"
      :aria-labelledby="`media-model-cues-${modelKey}`"
      class="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-pt-4"
      data-testid="media-model-cues"
    >
      <h3
        :id="`media-model-cues-${modelKey}`"
        class="tw-m-0 tw-font-body tw-text-body-sm tw-font-medium tw-text-ink-muted"
      >
        Cues it performs
      </h3>
      <dl
        class="tw-m-0 tw-grid tw-grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)] tw-gap-x-4 tw-gap-y-2.5 tw-text-body-sm"
      >
        <template v-for="{ group, entries } in cues" :key="group">
          <dt class="tw-leading-6 tw-text-ink-muted">{{ CUE_GROUP_LABELS[group] }}</dt>
          <dd class="tw-m-0 tw-flex tw-flex-wrap tw-gap-1.5">
            <span
              v-for="{ item } in entries"
              :key="item.key"
              class="tw-inline-flex tw-min-h-6 tw-items-center tw-rounded-lg tw-bg-surface-2 tw-px-2 tw-text-ink-primary"
            >
              {{ cueLabel(item) }}
            </span>
          </dd>
        </template>
      </dl>
    </section>

    <ul
      v-if="showDraftNotes && flaggedNotes.length"
      class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-body-sm"
      data-testid="media-model-draft-notes"
    >
      <li
        v-for="note in flaggedNotes"
        :key="note.field"
        :class="note.tone === 'over' ? 'tw-text-accent' : 'tw-text-ink-muted'"
      >
        {{ note.text }}
      </li>
    </ul>
  </article>
</template>
