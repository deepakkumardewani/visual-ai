<script setup lang="ts">
/**
 * Dev-only stand-in for a studio composer, used by /dev/studio-frame to exercise StudioFrame,
 * StudioHero and MobileGenerateBar with realistic content. Real composers arrive per studio.
 */
import { computed } from 'vue';

import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import { DOCK_TARGET_ATTR } from '@/components/Studio/studioFrameTokens';

const PROMPT_LIMIT = 2000;
const MOODS = ['Mellow', 'Nostalgic', 'Dreamy', 'Lo-fi hip hop', 'Jazz'] as const;
const GENERATE_COST = 4;

const props = withDefaults(defineProps<{ hero?: boolean; busy?: boolean }>(), {
  hero: false,
  busy: false,
});

const emit = defineEmits<{ generate: [] }>();

const prompt = defineModel<string>('prompt', { required: true });
const moods = defineModel<string[]>('moods', { default: () => [] });

const emptyReason = computed(() => (prompt.value.trim() ? '' : 'Describe the music first.'));

function toggleMood(mood: string) {
  moods.value = moods.value.includes(mood)
    ? moods.value.filter((item) => item !== mood)
    : [...moods.value, mood];
}
</script>

<template>
  <div
    :[DOCK_TARGET_ATTR]="hero ? undefined : ''"
    class="tw-overflow-hidden tw-rounded-[1.375rem] tw-bg-canvas tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-hairline"
  >
    <label class="tw-block tw-px-[1.125rem] tw-pt-4">
      <span class="tw-sr-only">Prompt</span>
      <textarea
        v-model="prompt"
        :maxlength="PROMPT_LIMIT"
        placeholder="Describe the music: mood, instruments, tempo"
        class="tw-block tw-w-full tw-resize-none tw-border-0 tw-bg-transparent tw-p-0 tw-text-[1.0625rem] tw-leading-relaxed tw-text-ink-primary tw-outline-none placeholder:tw-text-ink-faint"
        :class="hero ? 'tw-h-28' : 'tw-h-24'"
      />
    </label>
    <p class="tw-m-0 tw-px-[1.125rem] tw-text-right tw-text-xs tw-tabular-nums tw-text-ink-faint">
      {{ prompt.length }} / {{ PROMPT_LIMIT }}
    </p>
    <div class="tw-flex tw-flex-wrap tw-gap-1.5 tw-px-[1.125rem] tw-pb-3.5 tw-pt-2">
      <button
        v-for="mood in MOODS"
        :key="mood"
        type="button"
        :aria-pressed="moods.includes(mood)"
        class="tw-group/chip tw-relative tw-isolate tw-inline-flex tw-h-[1.875rem] tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3 tw-text-[0.8125rem] tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-accent-subtle before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-base before:tw-ease-studio-out-expo before:tw-content-[''] hover:tw-text-ink-primary active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-pressed:tw-font-semibold aria-pressed:tw-text-ink-primary aria-pressed:tw-ring-accent/60 aria-pressed:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
        @click="toggleMood(mood)"
      >
        <span class="tw-size-2 tw-rounded-full tw-bg-accent" aria-hidden="true" />
        <svg
          class="chip-check tw-hidden tw-size-3 group-aria-pressed/chip:tw-block"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        {{ mood }}
      </button>
    </div>
    <div
      class="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-3 tw-py-2.5"
    >
      <!-- Below 1024px the split composer's model pill and Generate live in MobileGenerateBar (R87). -->
      <PillButton
        name="Model"
        label="Stable Audio 2.5"
        :class="{ 'max-lg:tw-hidden': !props.hero }"
      />
      <PillButton name="Duration" label="2:00" />
      <GenerateButton
        class="tw-ml-auto"
        :class="props.hero ? 'max-lg:tw-w-full max-lg:tw-justify-between' : 'max-lg:tw-hidden'"
        :cost="GENERATE_COST"
        :busy="busy"
        :disabled="Boolean(emptyReason)"
        @generate="emit('generate')"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
/* M21: the check pops in when a chip is selected. */
@keyframes chip-check-in {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}

@keyframes chip-check-fade {
  from {
    opacity: 0;
  }
}

.chip-check {
  animation: chip-check-in var(--tw-duration-base) var(--tw-ease-out-expo) both;
}

@media (prefers-reduced-motion: reduce) {
  .chip-check {
    animation: chip-check-fade 150ms var(--tw-ease-out-expo) both;
  }
}
</style>
