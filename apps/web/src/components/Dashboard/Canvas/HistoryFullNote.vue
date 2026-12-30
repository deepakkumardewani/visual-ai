<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

const dialogStore = useDialogStore();
const { isPro } = storeToRefs(useUserStore());
const { historyCap, historyFullLevel, savedCount } = storeToRefs(useHistoryStore());

const message = computed(() =>
  historyFullLevel.value === 'full'
    ? "History full - new creations won't be saved. Delete old images to make room."
    : `History almost full (${savedCount.value}/${historyCap.value}). Delete old images to keep saving new ones.`,
);
</script>

<template>
  <p
    v-if="historyFullLevel !== 'none'"
    role="status"
    data-testid="history-full-note"
    :data-level="historyFullLevel"
    class="tw-m-0 tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-px-1 tw-text-caption tw-text-ink-primary"
  >
    <font-awesome-icon
      icon="fa-solid fa-circle-info"
      class="tw-text-accent-text"
      aria-hidden="true"
    />
    <span>{{ message }}</span>
    <button
      v-if="!isPro"
      type="button"
      data-testid="history-full-upgrade"
      class="tw-relative tw-rounded-chip tw-font-semibold before:tw-absolute before:-tw-inset-x-2 before:-tw-inset-y-2 before:tw-content-[''] tw-text-accent-text tw-underline-offset-2 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-underline active:tw-scale-[0.96] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:active:tw-opacity-80"
      @click="dialogStore.showPricing()"
    >
      Upgrade
    </button>
  </p>
</template>
