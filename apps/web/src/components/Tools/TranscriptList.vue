<script lang="ts">
const STAGGER_MS = 40;
/** Lines below the fold arrive together with the last visible one. */
const MAX_STAGGERED = 8;
</script>

<script setup lang="ts">
/** The transcript line by line. A line jumps the video to it; the one being spoken is marked. */
import { computed, useTemplateRef, watch } from 'vue';

import { formatTimeCode } from '@/utils/timeCode';
import { lineIndexAt, type TranscriptLine } from '@/utils/transcript';

const props = defineProps<{ lines: readonly TranscriptLine[]; currentTime: number }>();
defineEmits<{ seek: [seconds: number] }>();

const list = useTemplateRef<HTMLElement>('list');
const currentIndex = computed(() => lineIndexAt(props.lines, props.currentTime));

// Moves the list only, never the page, and only when the line has left it.
watch(
  currentIndex,
  (index) => {
    const box = list.value;
    const line = box?.children[index] as HTMLElement | undefined;
    if (!box || !line) return;
    const isAbove = line.offsetTop < box.scrollTop;
    const isBelow = line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight;
    if (isAbove || isBelow) box.scrollTop = line.offsetTop;
  },
  { flush: 'post' },
);
</script>

<template>
  <ol
    ref="list"
    class="tw-relative tw-m-0 tw-max-h-[22rem] tw-list-none tw-overflow-y-auto tw-p-1"
    data-testid="transcript-lines"
  >
    <li
      v-for="(line, index) in lines"
      :key="index"
      class="line"
      :style="{ animationDelay: `${Math.min(index, MAX_STAGGERED) * STAGGER_MS}ms` }"
    >
      <button
        type="button"
        :aria-current="index === currentIndex ? 'true' : undefined"
        data-testid="transcript-line"
        class="tw-group/line tw-relative tw-grid tw-min-h-11 tw-w-full tw-grid-cols-[2.75rem_minmax(0,1fr)] tw-gap-2 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-left tw-text-sm tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent aria-[current=true]:tw-text-ink-primary"
        @click="$emit('seek', line.start)"
      >
        <span
          aria-hidden="true"
          class="tw-absolute tw-inset-0 tw-rounded-md tw-bg-surface-3 tw-opacity-0 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-hover/line:tw-opacity-60 group-active/line:tw-opacity-100 motion-reduce:tw-duration-fast"
        />
        <span
          aria-hidden="true"
          class="tw-absolute tw-inset-0 tw-overflow-hidden tw-rounded-md tw-bg-accent/10 tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
          :class="index === currentIndex ? 'tw-opacity-100' : 'tw-opacity-0'"
        >
          <span class="tw-absolute tw-inset-y-2 tw-left-0 tw-w-1 tw-rounded-full tw-bg-accent" />
        </span>
        <span class="tw-relative tw-pt-px tw-text-xs tw-tabular-nums tw-text-ink-muted">
          {{ formatTimeCode(line.start) }}
          <span
            v-if="index === currentIndex"
            class="tw-block tw-font-semibold tw-text-accent-text"
            data-testid="transcript-now"
            >Now</span
          >
        </span>
        <span class="tw-relative">{{ line.text }}</span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.line {
  animation: line-arrive 320ms var(--tw-ease-out-expo) both;
}

@keyframes line-arrive {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .line {
    animation: none;
  }
}
</style>
