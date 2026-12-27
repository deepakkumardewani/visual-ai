<script setup lang="ts">
/**
 * Dev-only harness for the studio primitives (pill, popover, sheet, media model picker) and the
 * bottom player, used by browser checks before a studio consumes them. Never shipped in prod.
 */
import {
  MODEL_IDS,
  MODEL_REGISTRY,
  type MediaCostInput,
  type MediaModelKey,
} from '@visual-ai/shared';
import { computed, onBeforeUnmount, ref } from 'vue';

import CreditCostBadge from '@/components/primitives/CreditCostBadge.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import SegmentedControl from '@/components/primitives/SegmentedControl.vue';
import {
  AUTO_LENGTH,
  resolvedLength,
  type LengthChoice,
  type MediaModelChoice,
} from '@/components/Studio/mediaModelOptions';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import PillPopover from '@/components/Studio/PillPopover.vue';

import { usePlayerStore } from '@/stores/player';

import { coverSeedOf } from '@/utils/coverArt';
import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';
import { mediaCredits } from '@/utils/mediaCredits';
import { MEDIA_MODELS } from '@/utils/models';
import { formatTimeCode } from '@/utils/timeCode';

const MUSIC_MODELS: readonly MediaModelKey[] = ['STABLE_AUDIO_25', 'LYRIA_2', 'MINIMAX_MUSIC_26'];
const UNAVAILABLE = {
  MINIMAX_MUSIC_26: { reason: 'Vocals and lyrics are made in the Song studio.', badge: 'Song' },
};
const PROMPT = 'Slow lo-fi hip hop for a rainy evening, soft vinyl crackle, brushed drums';
const SAMPLE_RATE = 8000;
const TONE_HZ = 220;
const TONE_GAIN = 0.04;

const modelKey = ref<MediaModelKey>('STABLE_AUDIO_25');
const length = ref<LengthChoice>(120);
const pickerOpen = ref(false);
const durationOpen = ref(false);

const lengthMode = computed({
  get: () => (length.value === AUTO_LENGTH ? 'auto' : 'set'),
  set: (mode: 'auto' | 'set') => {
    length.value =
      mode === 'auto' ? AUTO_LENGTH : (resolvedLength(modelKey.value, AUTO_LENGTH) ?? 30);
  },
});
const range = computed(() => MODEL_REGISTRY[modelKey.value].media?.durationSec);
const lengthSec = computed(() => resolvedLength(modelKey.value, length.value) ?? 0);
const costInput = (): MediaCostInput => ({ kind: 'file' });
const cost = computed(() => mediaCredits(modelKey.value, costInput()));
const modelLabel = computed(() => MODEL_REGISTRY[modelKey.value].label);
const modelProvider = computed(
  () => MEDIA_MODELS.find((entry) => entry.id === MODEL_IDS[modelKey.value])?.provider ?? '',
);

function onChoose(choice: MediaModelChoice) {
  modelKey.value = choice.modelKey;
  length.value = choice.length;
}

function onSlide(event: Event) {
  length.value = Number((event.target as HTMLInputElement).value);
}

/** Two slow beating swells, so the decoded waveform has musical-looking peaks instead of a flat line. */
function envelope(sample: number): number {
  const t = sample / SAMPLE_RATE;
  return 0.2 + 0.8 * Math.abs(Math.sin(t * 0.9) * Math.sin(t * 0.23 + 1));
}

/** A quiet sine tone as a WAV blob, so the player has real audio without any network asset. */
function toneUrl(seconds: number): string {
  const samples = SAMPLE_RATE * seconds;
  const view = new DataView(new ArrayBuffer(44 + samples));
  const ascii = (offset: number, text: string) =>
    [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i += 1) {
    const value = Math.sin((2 * Math.PI * TONE_HZ * i) / SAMPLE_RATE) * TONE_GAIN * envelope(i);
    view.setUint8(44 + i, Math.round(128 + value * 127));
  }
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

const player = usePlayerStore();
const toneUrls: string[] = [];

function playFixtures() {
  const tracks = MEDIA_FIXTURE_TRACKS.filter((track) => track.kind === 'music').map((track) => {
    const src = toneUrl(track.durationSec);
    toneUrls.push(src);
    return {
      id: track.id,
      title: track.title,
      src,
      artist: 'Music · Stable Audio 2.5',
      coverSeed: coverSeedOf(track),
    };
  });
  void player.play(tracks[0], tracks);
}

onBeforeUnmount(() => toneUrls.forEach((url) => URL.revokeObjectURL(url)));
</script>

<template>
  <div class="tw-flex tw-max-w-composer tw-flex-col tw-gap-4">
    <div
      class="tw-flex tw-flex-col tw-gap-6 tw-rounded-card-lg tw-bg-surface-1 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-hairline"
    >
      <p class="tw-m-0 tw-text-body-lg tw-text-ink-primary">{{ PROMPT }}</p>
      <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2" data-testid="demo-action-row">
        <PillButton
          name="Model"
          :label="modelLabel"
          :expanded="pickerOpen"
          aria-controls="demo-model-picker"
          @click="pickerOpen = true"
        >
          <template #icon>
            <ProviderIcon :provider="modelProvider" size="sm" class="!tw-size-4 !tw-rounded" />
          </template>
        </PillButton>
        <PillPopover
          v-model:open="durationOpen"
          name="Duration"
          :label="length === AUTO_LENGTH ? 'length' : formatTimeCode(lengthSec)"
          :auto="length === AUTO_LENGTH"
        >
          <template #icon>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
            >
              <circle cx="12" cy="13" r="7.5" />
              <path d="M12 9.5V13l2.2 1.6M10 3h4" />
            </svg>
          </template>
          <div class="tw-flex tw-flex-col tw-gap-3 tw-px-2.5 tw-pb-2">
            <SegmentedControl
              v-model="lengthMode"
              :options="[
                { label: 'Auto', value: 'auto' },
                { label: 'Set length', value: 'set' },
              ]"
            />
            <p class="tw-m-0 tw-flex tw-items-baseline tw-gap-2">
              <span class="tw-font-display tw-text-display-md tw-tabular-nums">
                {{ formatTimeCode(lengthSec) }}
              </span>
              <span class="tw-text-body-sm tw-text-ink-muted">
                of {{ formatTimeCode(range?.max ?? 0) }} max on {{ modelLabel }}
              </span>
            </p>
            <input
              v-if="range && length !== AUTO_LENGTH"
              type="range"
              :min="range.min"
              :max="range.max"
              :value="lengthSec"
              :aria-valuetext="formatTimeCode(lengthSec)"
              aria-label="Length"
              class="tw-w-full tw-accent-accent"
              @input="onSlide"
            />
            <p
              v-if="range && length !== AUTO_LENGTH"
              class="tw-m-0 tw-flex tw-justify-between tw-text-body-sm tw-tabular-nums tw-text-ink-muted"
              aria-hidden="true"
            >
              <span>{{ formatTimeCode(range.min) }}</span>
              <span>{{ formatTimeCode(Math.round((range.min + range.max) / 2)) }}</span>
              <span>{{ formatTimeCode(range.max) }}</span>
            </p>
            <p
              class="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-pt-3 tw-text-body-sm tw-text-ink-muted"
              data-testid="demo-cost-line"
            >
              <font-awesome-icon icon="coins" class="tw-size-3.5" aria-hidden="true" />
              Cost updates as you drag: {{ cost ?? 0 }} credits
            </p>
          </div>
        </PillPopover>
        <button
          type="button"
          class="tw-ml-auto tw-inline-flex tw-h-11 tw-min-w-max tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-accent tw-px-5 tw-font-semibold tw-text-canvas focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
          data-testid="demo-generate"
        >
          Generate <CreditCostBadge :cost="cost ?? 0" />
        </button>
      </div>
    </div>
    <div class="tw-flex tw-items-center tw-gap-3">
      <PillButton
        name="Vocals"
        label="Instrumental"
        disabled-reason="Stable Audio 2.5 makes instrumentals only"
      />
      <span class="tw-text-body-sm tw-text-ink-muted">A pill the current model cannot change</span>
    </div>
    <button
      type="button"
      class="tw-self-start tw-rounded-full tw-border-0 tw-bg-surface-2 tw-px-4 tw-py-2 tw-text-body-sm tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
      data-testid="demo-play-fixtures"
      @click="playFixtures"
    >
      Play Monsoon over Pune
    </button>
    <MediaModelPicker
      dialog-id="demo-model-picker"
      v-model:open="pickerOpen"
      :models="MUSIC_MODELS"
      :selected="modelKey"
      :unavailable="UNAVAILABLE"
      :draft="{ promptChars: PROMPT.length, durationSec: length === AUTO_LENGTH ? null : length }"
      :cost-input="costInput"
      label="Choose a music model"
      section-label="Music models"
      @choose="onChoose"
    />
  </div>
</template>
