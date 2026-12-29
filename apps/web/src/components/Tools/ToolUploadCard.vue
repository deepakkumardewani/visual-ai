<script setup lang="ts">
/** The file on its way up, over its own dimmed preview (M3). */
import { onMounted, ref } from 'vue';

const BYTES_PER_MB = 1024 * 1024;
/** The browser reports no byte progress for this request, so the bar never claims to be done. */
const IN_FLIGHT_FILL = 0.7;

defineProps<{ name: string; sizeBytes: number; maxBytes: number }>();

const fill = ref(0);
const megabytes = (bytes: number) => (bytes / BYTES_PER_MB).toFixed(1).replace(/\.0$/, '');

// One frame at zero, so the bar visibly starts.
onMounted(() => {
  requestAnimationFrame(() => {
    fill.value = IN_FLIGHT_FILL;
  });
});
</script>

<template>
  <div
    role="status"
    data-testid="tool-uploading"
    class="tw-w-full tw-max-w-[22.5rem] tw-rounded-card tw-bg-canvas tw-px-3.5 tw-py-3 tw-text-[0.84375rem] tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline"
  >
    <p class="tw-m-0 tw-truncate tw-font-semibold tw-text-ink-primary">Uploading {{ name }}</p>
    <div
      class="tw-my-2 tw-h-1 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
      aria-hidden="true"
    >
      <span
        class="tw-block tw-h-full tw-origin-left tw-bg-accent tw-transition-transform tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-none"
        :style="{ transform: `scaleX(${fill})` }"
      />
    </div>
    <p class="tw-m-0 tw-tabular-nums tw-text-ink-muted">
      {{ megabytes(sizeBytes) }} MB of {{ megabytes(maxBytes) }} MB max
    </p>
  </div>
</template>
