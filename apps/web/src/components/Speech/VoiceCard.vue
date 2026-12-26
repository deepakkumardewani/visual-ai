<script setup lang="ts">
/**
 * One stock voice to cast. A native radio covers the card, so the whole card selects and arrow keys
 * move the choice; the audition button is its sibling and only ever plays a static clip (R29).
 */
import type { VoiceCatalogKey } from '@visual-ai/shared';
import { computed, useId } from 'vue';

import { NO_PREVIEW_HINT, useVoicePreview } from '@/composables/useVoicePreview';

import { voiceTraitsFor } from '@/utils/voiceTraits';

import EqualiserBars from '@/components/Audio/EqualiserBars.vue';

const props = defineProps<{
  catalog: VoiceCatalogKey;
  voiceId: string;
  /** Display name; the id is what gets selected and sent. */
  name: string;
  /** Shown beside "Voice preview" in the player. */
  modelName: string;
  /** Radio group name shared by the cards of one strip. */
  group: string;
}>();

const selectedVoice = defineModel<string>({ required: true });

const hintId = useId();

const { key, sample, face, isPlaying, label: auditionLabel, toggle } = useVoicePreview(props);

const traits = computed(() => voiceTraitsFor(props.catalog, props.voiceId));
const isSelected = computed(() => selectedVoice.value === props.voiceId);
const radioLabel = computed(() => (traits.value ? `${props.name}, ${traits.value}` : props.name));
</script>

<template>
  <div
    data-testid="voice-option"
    :data-voice="voiceId"
    class="tw-relative tw-isolate tw-flex tw-h-full tw-min-w-0 tw-flex-col tw-gap-2.5 tw-rounded-2xl tw-bg-canvas tw-p-3 tw-text-left tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-ring-1 before:tw-ring-inset before:tw-ring-border before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 has-[input:active]:tw-scale-[0.97] has-[input:focus-visible]:tw-outline has-[input:focus-visible]:tw-outline-2 has-[input:focus-visible]:tw-outline-offset-2 has-[input:focus-visible]:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:before:tw-duration-fast motion-reduce:has-[input:active]:tw-scale-100"
  >
    <span
      class="tw-pointer-events-none tw-absolute tw-inset-0 -tw-z-10 tw-rounded-[inherit] tw-bg-accent-subtle tw-ring-2 tw-ring-inset tw-ring-accent tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      :class="isSelected ? 'tw-opacity-100' : 'tw-opacity-0'"
      aria-hidden="true"
      data-testid="voice-outline"
    />
    <input
      v-model="selectedVoice"
      type="radio"
      :name="group"
      :value="voiceId"
      :aria-label="radioLabel"
      :aria-describedby="sample ? undefined : hintId"
      class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-opacity-0"
    />

    <div class="tw-pointer-events-none tw-flex tw-items-center tw-justify-between">
      <span
        class="tw-relative tw-grid tw-size-10 tw-place-items-center tw-overflow-hidden tw-rounded-full"
        aria-hidden="true"
      >
        <img
          :src="face"
          alt=""
          draggable="false"
          class="tw-absolute tw-inset-0 tw-block tw-size-full"
        />
        <span class="tw-absolute tw-inset-0 tw-bg-[rgb(var(--tw-scrim)/0.4)]" />
        <span
          class="tw-relative tw-font-display tw-text-lg tw-leading-none tw-text-[rgb(var(--tw-on-scrim))]"
          >{{ name.charAt(0) }}</span
        >
      </span>
      <button
        type="button"
        :disabled="!sample"
        :aria-label="auditionLabel"
        :title="sample ? undefined : NO_PREVIEW_HINT"
        data-testid="voice-audition"
        class="tw-pointer-events-auto tw-relative tw-grid tw-size-[2.125rem] tw-place-items-center tw-rounded-full tw-border-0 tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo after:tw-absolute after:-tw-inset-1.5 after:tw-rounded-full after:tw-content-[''] hover:tw-scale-[1.06] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-[0.92] disabled:tw-cursor-not-allowed disabled:tw-opacity-40 disabled:hover:tw-scale-100 disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:hover:tw-scale-100 motion-reduce:active:tw-scale-100"
        :class="
          isPlaying
            ? 'tw-bg-ink-primary tw-text-canvas'
            : 'tw-bg-transparent tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-border'
        "
        @click="toggle"
      >
        <EqualiserBars
          v-if="isPlaying && sample"
          :url="sample"
          :seed="key"
          data-testid="voice-eq"
        />
        <svg v-else viewBox="0 0 24 24" class="tw-size-3.5" aria-hidden="true">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </button>
    </div>

    <div class="tw-pointer-events-none tw-min-w-0">
      <p
        class="tw-m-0 tw-truncate tw-text-[0.9375rem] tw-font-semibold tw-leading-snug tw-text-ink-primary"
        :title="name"
      >
        {{ name }}
      </p>
      <p
        v-if="traits"
        class="tw-m-0 tw-truncate tw-text-xs tw-text-ink-muted"
        data-testid="voice-traits"
      >
        {{ traits }}
      </p>
    </div>

    <!-- Both labels share one slot, so casting never changes the card height. -->
    <div class="tw-pointer-events-none tw-mt-auto tw-grid tw-text-xs">
      <span
        class="tw-col-start-1 tw-row-start-1 tw-inline-flex tw-items-center tw-gap-1 tw-font-bold tw-uppercase tw-tracking-widest tw-text-ink-primary tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        :class="isSelected ? 'tw-opacity-100' : 'tw-opacity-0'"
        aria-hidden="true"
        data-testid="voice-cast"
      >
        <svg
          class="tw-size-3 tw-text-accent-text"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        Cast
      </span>
      <span
        v-if="!sample"
        :id="hintId"
        class="tw-col-start-1 tw-row-start-1 tw-truncate tw-text-ink-muted tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        :class="isSelected ? 'tw-opacity-0' : 'tw-opacity-100'"
        >{{ NO_PREVIEW_HINT }}</span
      >
    </div>
  </div>
</template>
