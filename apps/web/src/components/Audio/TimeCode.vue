<script lang="ts">
import { formatTimeCode, formatTimeCodeOf, wholeSeconds } from '@/utils/timeCode';

// Re-exported for existing SFC importers; non-SFC modules import from '@/utils/timeCode'.
export { formatTimeCode, formatTimeCodeOf, wholeSeconds };
</script>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ seconds: number }>();

const formatted = computed(() => formatTimeCode(props.seconds));
</script>

<template>
  <time class="tw-tabular-nums" data-testid="time-code" :datetime="`PT${wholeSeconds(seconds)}S`">
    {{ formatted }}
  </time>
</template>
