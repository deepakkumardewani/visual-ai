<script lang="ts">
/** Sample words, so nobody mistakes them for what the video says. */
const SAMPLE_LINES = [
  ['Your', 'words', 'go', 'here'],
  ['one', 'line', 'at', 'a', 'time'],
] as const;
const WORD_SEC = 0.5;
</script>

<script setup lang="ts">
/**
 * How the tool will caption the video: bold white, three quarters down, the spoken word lit. Only
 * for a source video; a finished file has its captions in the picture.
 */
import { computed } from 'vue';

const props = defineProps<{ currentTime: number }>();

const spoken = computed(() => {
  const wordCount = SAMPLE_LINES.flat().length;
  let word = Math.floor(props.currentTime / WORD_SEC) % wordCount;
  const line = SAMPLE_LINES.findIndex((words) => {
    if (word < words.length) return true;
    word -= words.length;
    return false;
  });
  return { line, word };
});
</script>

<template>
  <div
    class="captions tw-pointer-events-none tw-absolute tw-inset-x-0 tw-grid tw-justify-items-center"
    aria-hidden="true"
    data-testid="caption-overlay"
  >
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      leave-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <p :key="spoken.line" class="line tw-m-0 tw-whitespace-nowrap">
        <span
          v-for="(word, index) in SAMPLE_LINES[spoken.line]"
          :key="word"
          :class="index === spoken.word && 'word--spoken'"
          >{{ word }}{{ ' ' }}</span
        >
      </p>
    </Transition>
  </div>
</template>

<style scoped>
.captions {
  /* The tool's own look, the same on every theme. */
  --caption-spoken: yellow;

  top: 75%;
}

.line {
  grid-area: 1 / 1;
  color: rgb(var(--tw-on-scrim));
  font-size: 7cqh;
  font-weight: 800;
  line-height: 1.2;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.14em rgb(var(--tw-scrim));
}

.word--spoken {
  color: var(--caption-spoken);
}
</style>
