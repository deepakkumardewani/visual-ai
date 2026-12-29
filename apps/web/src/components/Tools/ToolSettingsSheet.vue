<script setup lang="ts">
/** Below 1024px a tool's controls live in this bottom sheet instead of an inline inspector (R95). */
import BottomSheet from '@/components/Studio/BottomSheet.vue';

withDefaults(defineProps<{ title?: string; panelId?: string }>(), {
  title: 'Settings',
  panelId: undefined,
});

const open = defineModel<boolean>('open', { required: true });
</script>

<template>
  <BottomSheet
    v-model:open="open"
    :label="title"
    motion="settings"
    :panel-id="panelId"
    body-class="tw-px-5 tw-pb-6 tw-pt-1"
  >
    <template #default="{ close }">
      <div class="tw-mb-5 tw-flex tw-items-center tw-justify-between tw-gap-3">
        <h2 class="tw-m-0 tw-font-display tw-text-xl tw-font-normal tw-text-ink-primary">
          {{ title }}
        </h2>
        <button
          type="button"
          data-testid="tool-settings-done"
          class="tw-h-11 tw-rounded-full tw-border tw-border-solid tw-border-border tw-bg-transparent tw-px-5 tw-text-sm tw-font-semibold tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-surface-2 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
          @click="close"
        >
          Done
        </button>
      </div>
      <slot />
    </template>
  </BottomSheet>
</template>
