<script setup lang="ts">
/** A video tool's page: the tool alone for a first run, then beside what it has made. */
import StudioFrame from '@/components/Studio/StudioFrame.vue';

defineProps<{
  state: InstanceType<typeof StudioFrame>['$props']['state'];
  busy: boolean;
  loadingLabel: string;
}>();

/** `tool` is drawn in one of two places, never both. */
defineSlots<{ tool: () => unknown; outputs: () => unknown }>();

/** The outputs pane is a fixed 22.5rem column; the stage takes the rest. */
const STAGE_COLUMN = { '--tw-composer-width': 'calc(100% - 22.5rem)' };
</script>

<template>
  <StudioFrame
    studio="tools"
    :state="state"
    :mobile-tabs="false"
    :busy="busy"
    :style="STAGE_COLUMN"
    :loading-label="loadingLabel"
  >
    <template #hero>
      <div
        class="tw-mx-auto tw-w-full tw-max-w-[67.5rem] tw-px-4 tw-pb-6 tw-pt-4 lg:tw-px-7 lg:tw-pb-10 lg:tw-pt-7"
      >
        <slot name="tool" />
      </div>
    </template>
    <template #composer><slot name="tool" /></template>
    <template #loading-rows>
      <div class="tw-grid tw-grid-cols-2 tw-gap-2.5" aria-hidden="true">
        <div class="tw-aspect-video tw-rounded-xl tw-bg-surface-2" />
        <div class="tw-aspect-video tw-rounded-xl tw-bg-surface-2" />
        <div class="tw-aspect-video tw-rounded-xl tw-bg-surface-2 tw-opacity-60" />
        <div class="tw-aspect-video tw-rounded-xl tw-bg-surface-2 tw-opacity-30" />
      </div>
    </template>
    <template #stage><slot name="outputs" /></template>
  </StudioFrame>
</template>
