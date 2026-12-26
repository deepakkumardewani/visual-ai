<script setup lang="ts">
/**
 * "Cast a voice": the model's stock voices as a scrollable row of cards that can spread into a grid.
 * Same contract as the list it replaces: `modelKey` in, the voice id through v-model.
 */
import {
  getModelDefinition,
  TTS_DEFAULT_VOICE,
  TTS_VOICES,
  type SpeechModelKey,
} from '@visual-ai/shared';
import { useResizeObserver } from '@vueuse/core';
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue';

import { useMotion } from '@/composables/useDashboardMotion';

import { voiceDisplayName, voiceTraitsFor } from '@/utils/voiceTraits';

import VoiceCard from '@/components/Speech/VoiceCard.vue';

const props = defineProps<{ modelKey: SpeechModelKey }>();
const voice = defineModel<string>({ required: true });

const { allowTransforms } = useMotion();
const group = useId();
const headingId = useId();
const listId = useId();

const list = ref<HTMLElement | null>(null);
/** The voice a model change fell back to, until the user moves off it. */
const fallbackVoice = ref<string | null>(null);
const isExpanded = ref(false);
/** Set by the first toggle, so the row does not fade in on page load. */
const hasToggled = ref(false);
const isOverflowing = ref(false);

const model = computed(() => getModelDefinition(props.modelKey));
const catalog = computed(() => model.value.media?.voices);
const voices = computed(() => (catalog.value ? TTS_VOICES[catalog.value] : []));
const summary = computed(() => {
  if (!catalog.value) return '';
  const traits = voiceTraitsFor(catalog.value, voice.value);
  return traits ? `${voiceDisplayName(voice.value)}, ${traits}` : voiceDisplayName(voice.value);
});

/** Compared with the live voice because a write to it only lands once the parent re-renders. */
const notice = computed(() =>
  fallbackVoice.value !== null && fallbackVoice.value === voice.value
    ? `Voice changed to ${voiceDisplayName(fallbackVoice.value)}`
    : '',
);

function measureOverflow() {
  const element = list.value;
  if (!element || isExpanded.value) return;
  isOverflowing.value = element.scrollWidth > element.clientWidth + 1;
}

/** Scrolls the row itself, never the page, and only when the cast card is not fully in view. */
function revealSelected(behavior: ScrollBehavior) {
  const element = list.value;
  const card = element?.querySelector('input:checked')?.closest('li');
  if (!element || !card || isExpanded.value) return;
  const row = element.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  if (box.left >= row.left && box.right <= row.right) return;
  const centred = box.left - row.left - (row.width - box.width) / 2;
  element.scrollTo({ left: element.scrollLeft + centred, behavior });
}

async function toggleExpanded() {
  hasToggled.value = true;
  isExpanded.value = !isExpanded.value;
  await nextTick();
  measureOverflow();
  revealSelected('instant');
}

/** Keeps the selection when the new model has it, otherwise falls back to its default (R-TTS-7). */
function syncVoiceToModel() {
  fallbackVoice.value = null;
  isExpanded.value = false;
  hasToggled.value = false;
  if (!catalog.value || voices.value.some((entry) => entry.id === voice.value)) return;
  fallbackVoice.value = TTS_DEFAULT_VOICE[catalog.value];
  voice.value = fallbackVoice.value;
}

/** Any control may change the voice (the footer pill shares it); returning must not revive the notice. */
function dismissFallback(_next: string, previous: string) {
  if (previous === fallbackVoice.value) fallbackVoice.value = null;
}

watch(() => props.modelKey, syncVoiceToModel, { immediate: true });
watch(
  voices,
  () => {
    measureOverflow();
    revealSelected('instant');
  },
  { flush: 'post' },
);
watch(voice, dismissFallback);
watch(voice, () => revealSelected(allowTransforms.value ? 'smooth' : 'instant'), { flush: 'post' });
useResizeObserver(list, measureOverflow);
onMounted(() => {
  measureOverflow();
  revealSelected('instant');
});
</script>

<template>
  <section
    v-if="catalog"
    :aria-labelledby="headingId"
    class="voices tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5"
    data-testid="voice-strip"
  >
    <div class="tw-flex tw-items-baseline tw-gap-2.5">
      <h3
        :id="headingId"
        class="tw-m-0 tw-whitespace-nowrap tw-font-display tw-text-lg tw-font-normal tw-leading-tight tw-text-ink-primary"
      >
        Cast a voice
      </h3>
      <p
        :title="notice || summary"
        class="tw-m-0 tw-min-w-0 tw-flex-1 tw-truncate tw-text-[0.8125rem] tw-leading-snug tw-text-ink-muted"
      >
        <span role="status" data-testid="voice-notice">{{ notice }}</span>
        <span v-if="!notice" data-testid="voice-summary">{{ summary }}</span>
      </p>
      <button
        v-if="isOverflowing || isExpanded"
        type="button"
        :aria-expanded="isExpanded"
        :aria-controls="listId"
        data-testid="voice-toggle"
        class="tw-relative tw-inline-flex tw-shrink-0 tw-items-center tw-gap-0.5 tw-whitespace-nowrap tw-rounded-chip tw-border-0 tw-bg-transparent tw-p-0 tw-text-[0.8125rem] tw-font-semibold tw-text-ink tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo after:tw-absolute after:-tw-inset-x-2 after:-tw-inset-y-3 after:tw-content-[''] hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        @click="toggleExpanded"
      >
        {{ isExpanded ? 'Show fewer' : 'All voices' }}
        <svg
          class="tw-size-3.5 tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
          :class="{ '-tw-rotate-90': isExpanded }"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M10 7l5 5-5 5" />
        </svg>
      </button>
    </div>

    <!-- The scroller clips, so its padding leaves room for each card's focus outline. -->
    <ul
      :id="listId"
      ref="list"
      role="radiogroup"
      :aria-labelledby="headingId"
      class="no-scrollbar -tw-mx-1 -tw-mb-1 tw-mt-0 tw-grid tw-list-none tw-gap-2.5 tw-p-1"
      :class="[
        isExpanded
          ? 'voices--grid'
          : 'voices--row tw-snap-x tw-snap-proximity tw-scroll-px-1 tw-grid-flow-col tw-overflow-x-auto',
        hasToggled && (isExpanded ? 'voices--spread' : 'voices--gather'),
      ]"
      data-testid="voice-list"
    >
      <li
        v-for="entry in voices"
        :key="entry.id"
        role="presentation"
        class="tw-min-w-0 tw-snap-start"
      >
        <VoiceCard
          v-model="voice"
          :catalog="catalog"
          :voice-id="entry.id"
          :name="voiceDisplayName(entry.id)"
          :model-name="model.label"
          :group="group"
        />
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
/*
 * Phones show a peek of the next card. Wider rows fit whole cards only, so none is cut at the
 * column edge (R90); fewer voices than columns stretch to fill the row. Columns follow the strip's
 * own width, as it is narrow in the docked column and wide in the hero.
 */
.voices {
  container-type: inline-size;
}

.voices--row,
.voices--grid {
  --voice-columns: 2;
  --voice-gap: theme('spacing[2.5]');

  @container (min-width: 27rem) {
    --voice-columns: 3;
  }

  @container (min-width: 36rem) {
    --voice-columns: 4;
  }

  @container (min-width: 44rem) {
    --voice-columns: 5;
  }
}

.voices--row {
  grid-auto-columns: 9.375rem;

  @container (min-width: 27rem) {
    grid-auto-columns: minmax(
      calc((100% - (var(--voice-columns) - 1) * var(--voice-gap)) / var(--voice-columns)),
      1fr
    );
  }
}

.voices--grid {
  grid-template-columns: repeat(var(--voice-columns), minmax(0, 1fr));
}

/* Two names for one fade: a changed animation name is what replays it on every toggle. */
@keyframes voices-spread {
  from {
    opacity: 0;
  }
}

@keyframes voices-gather {
  from {
    opacity: 0;
  }
}

.voices--spread {
  animation: voices-spread var(--tw-duration-base) var(--tw-ease-out-expo);
}

.voices--gather {
  animation: voices-gather var(--tw-duration-base) var(--tw-ease-out-expo);
}

@media (prefers-reduced-motion: reduce) {
  .voices--spread,
  .voices--gather {
    animation-duration: 150ms;
  }
}
</style>
