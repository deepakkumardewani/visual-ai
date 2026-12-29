<script setup lang="ts">
import { storeToRefs } from 'pinia';

import type { IImageObject } from '@/types';
import { HISTORY_CAP, PLAN, type MediaAssetDto } from '@visual-ai/shared';
import { computed } from 'vue';

import { useOutputDownload } from '@/composables/useOutputDownload';

import { useDialogStore } from '@/stores/dialog';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

import { downloadDeadline, madeAtLabel } from '@/utils/unsavedResult';

const props = withDefaults(
  defineProps<{
    result: IImageObject;
    /** What the result is, for the message and the download button's name. */
    noun?: MediaAssetDto['type'];
    /** "your last" when the page is showing something else. */
    owner?: 'this' | 'your last';
    /** Epoch ms. Given where results outlive the page, so the text must hold at any later time. */
    madeAt?: number;
    /** The file is gone: only say so and offer to close. */
    isExpired?: boolean;
  }>(),
  { noun: 'image', owner: 'this', madeAt: undefined, isExpired: false },
);

const emit = defineEmits<{
  dismiss: [];
}>();

const BUTTON_CLASS =
  'tw-inline-flex tw-h-11 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';
/** Icon only: a full 44px circle. */
const ICON_BUTTON_CLASS = 'tw-w-11 tw-shrink-0 tw-p-0';

const dialogStore = useDialogStore();
const { downloadItem } = useOutputDownload();
const { isPro } = storeToRefs(useUserStore());
const { historyCap: cap, savedCount: rawSavedCount } = storeToRefs(useHistoryStore());

// The server cap bounds saved history, so a downgraded user over the cap still reads "cap/cap".
const savedCount = computed(() => Math.min(rawSavedCount.value, cap.value));

const label = computed(() =>
  props.madeAt === undefined ? props.noun : `${props.noun}, ${madeAtLabel(props.madeAt)}`,
);
const dismissLabel = computed(() => {
  if (props.madeAt === undefined) return 'Dismiss';
  return `${props.isExpired ? 'Remove' : 'Discard'} ${label.value}`;
});

const headline = computed(() => {
  const subject = `${props.owner} ${props.noun} wasn't saved`;
  // History may have been full only then: an upgrade or a delete since has made room.
  const isStillFull = savedCount.value >= cap.value;
  if (props.madeAt !== undefined && !isStillFull) {
    return subject.charAt(0).toUpperCase() + subject.slice(1);
  }
  return `History full (${savedCount.value}/${cap.value}) - ${subject}`;
});
const advice = computed(() => {
  if (props.madeAt === undefined) return 'Download it within ~1 hour.';
  const made = `It was ${madeAtLabel(props.madeAt)}`;
  return props.isExpired
    ? `${made} and can no longer be downloaded.`
    : `${made}. Download it by ${downloadDeadline(props.madeAt)}.`;
});

function download() {
  // The result has no stored copy, so this downloads the provider (Replicate) URL.
  void downloadItem(props.result);
}

function upgrade() {
  dialogStore.showPricing();
}
</script>

<template>
  <div
    role="status"
    data-testid="unsaved-result-notice"
    class="tw-mx-4 tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-rounded-card tw-border tw-border-gold/40 tw-bg-gold/10 tw-px-4 tw-py-3 tw-text-sm tw-text-ink sm:tw-mx-6"
  >
    <p class="tw-m-0 tw-min-w-0 tw-flex-[1_1_16rem]">{{ headline }}. {{ advice }}</p>
    <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
      <button
        v-if="!isPro && !isExpired"
        type="button"
        data-testid="unsaved-upgrade"
        :class="BUTTON_CLASS"
        class="tw-whitespace-nowrap tw-bg-transparent tw-px-4 tw-text-[0.8125rem] tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-border hover:tw-bg-surface-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        @click="upgrade"
      >
        Upgrade to Pro ({{ HISTORY_CAP[PLAN.PRO] }} history)
      </button>
      <button
        v-if="!isExpired"
        type="button"
        data-testid="unsaved-download"
        :aria-label="`Download ${label}`"
        :class="[BUTTON_CLASS, ICON_BUTTON_CLASS]"
        class="tw-bg-accent tw-text-on-accent hover:tw-bg-accent-hover focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        @click.stop="download"
      >
        <font-awesome-icon icon="fa-solid fa-download" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="unsaved-dismiss"
        :aria-label="dismissLabel"
        :class="[BUTTON_CLASS, ICON_BUTTON_CLASS]"
        class="tw-bg-transparent tw-text-ink-muted hover:tw-bg-surface-2 hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        @click="emit('dismiss')"
      >
        <font-awesome-icon icon="fa-solid fa-xmark" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
