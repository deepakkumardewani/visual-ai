<script setup lang="ts">
/**
 * Results a tool delivered but could not store. The newest gets the full notice, older ones a row
 * each. These are the only copies, so closing one asks first.
 */
import { useNow } from '@vueuse/core';
import { computed, nextTick, ref, shallowRef, watch, useId, useTemplateRef } from 'vue';

import AppModal from '@/components/AppModal.vue';
import UnsavedResultNotice from '@/components/Dashboard/Canvas/UnsavedResultNotice.vue';
import { FOCUS_TARGET_ATTR, UNSAVED_NOTICE_ATTR } from '@/components/Studio/studioFrameTokens';

import { useOutputDownload } from '@/composables/useOutputDownload';
import { useUnsavedResultsStore } from '@/stores/unsavedResults';

import { isDownloadExpired, madeAtLabel, toUnsavedResult } from '@/utils/unsavedResult';

const props = defineProps<{
  /** Which tool's results; the key they were kept under. */
  tool: string;
  /** The finished file on the stage, if any. */
  stagedId?: string;
}>();

/** The dialog is teleported out of the app root, which is where the body font is set. */
const DIALOG_FONT_CLASS = 'tw-font-body';
const PILL_CLASS =
  'pill tw-h-11 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-px-4 tw-text-sm tw-font-semibold tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100';
const ROW_BUTTON_CLASS =
  'row-button tw-h-11 tw-shrink-0 tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-3 tw-text-xs tw-font-semibold tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';

const EXPIRY_CHECK_MS = 15_000;

const store = useUnsavedResultsStore();
const { download } = useOutputDownload();

const now = useNow({ interval: EXPIRY_CHECK_MS });
const results = computed(() =>
  store.listFor(props.tool).map(({ asset, madeAt }) => ({
    asset,
    madeAt,
    name: `${asset.title}, ${madeAtLabel(madeAt)}`,
    isExpired: isDownloadExpired(madeAt, now.value.getTime()),
  })),
);
type UnsavedItem = (typeof results.value)[number];

const newest = computed(() => results.value[0]);
const older = computed(() => results.value.slice(1));
const owner = computed(() => (newest.value?.asset.id === props.stagedId ? 'this' : 'your last'));

const root = useTemplateRef<HTMLElement>('root');
/** Outlives the dialog, which still shows its name while fading out. */
const pendingDiscard = shallowRef<UnsavedItem | null>(null);
const isAsking = ref(false);
const titleId = useId();
const textId = useId();

/** An expired file is already lost, so there is nothing to ask. */
function requestDiscard(item: UnsavedItem) {
  if (item.isExpired) {
    void discard(item);
    return;
  }
  pendingDiscard.value = item;
  isAsking.value = true;
}

function close() {
  isAsking.value = false;
}

/**
 * The dialog's button still holds focus while it fades out, so always move it: to the next
 * result's X, else the stage.
 */
function focusAfterDiscard() {
  const target =
    root.value?.querySelector<HTMLElement>('[data-testid="unsaved-dismiss"]') ??
    document.querySelector<HTMLElement>(`[${FOCUS_TARGET_ATTR}]`);
  target?.focus({ preventScroll: true });
}

async function discard({ asset }: UnsavedItem) {
  store.discard(asset);
  close();
  await nextTick();
  // AppModal hands focus back to the removed button on the next frame; this runs after it.
  requestAnimationFrame(focusAfterDiscard);
}

// Another user signing in takes the results with them, so the question has to go too.
watch(results, (list) => {
  if (!list.some(({ asset }) => asset.url === pendingDiscard.value?.asset.url)) close();
});

function confirmDiscard() {
  if (isAsking.value && pendingDiscard.value) void discard(pendingDiscard.value);
}
</script>

<template>
  <div
    v-if="newest"
    ref="root"
    :[UNSAVED_NOTICE_ATTR]="''"
    class="notice tw-overflow-hidden tw-rounded-card tw-border tw-border-solid tw-border-gold/40 tw-bg-gold/10"
  >
    <UnsavedResultNotice
      class="!tw-m-0 !tw-rounded-none !tw-border-0 !tw-bg-transparent"
      :result="toUnsavedResult(newest.asset)"
      :noun="newest.asset.type"
      :owner="owner"
      :made-at="newest.madeAt"
      :is-expired="newest.isExpired"
      @dismiss="requestDiscard(newest)"
    />
    <ul
      v-if="older.length"
      aria-label="Earlier results that weren’t saved"
      class="tw-m-0 tw-max-h-36 tw-list-none tw-overflow-y-auto tw-p-0"
    >
      <li
        v-for="item in older"
        :key="item.asset.url"
        data-testid="unsaved-older-item"
        class="tw-flex tw-items-center tw-gap-1 tw-border-0 tw-border-t tw-border-solid tw-border-gold/40 tw-pl-4 tw-pr-2 tw-text-sm tw-text-ink"
      >
        <span class="tw-min-w-0 tw-flex-1 tw-py-1.5">
          <span class="tw-block tw-truncate">{{ item.asset.title }}</span>
          <span class="tw-block tw-text-xs tw-text-ink-muted">
            {{ item.isExpired ? 'Download expired' : 'Not saved' }}, {{ madeAtLabel(item.madeAt) }}
          </span>
        </span>
        <button
          v-if="!item.isExpired"
          type="button"
          data-testid="unsaved-older-download"
          :aria-label="`Download ${item.name}`"
          :class="ROW_BUTTON_CLASS"
          class="tw-text-ink hover:tw-underline"
          @click="download(item.asset)"
        >
          Download
        </button>
        <button
          type="button"
          data-testid="unsaved-older-discard"
          :aria-label="`${item.isExpired ? 'Remove' : 'Discard'} ${item.name}`"
          :class="ROW_BUTTON_CLASS"
          class="tw-text-ink-muted hover:tw-text-ink"
          @click="requestDiscard(item)"
        >
          {{ item.isExpired ? 'Remove' : 'Discard' }}
        </button>
      </li>
    </ul>
  </div>

  <AppModal
    :open="isAsking"
    max-width="26rem"
    :show-close="false"
    :labelled-by="titleId"
    :described-by="textId"
    trap-focus
    @close="close"
  >
    <template #title>Discard this {{ pendingDiscard?.asset.type }}?</template>
    <p
      :id="textId"
      :class="DIALOG_FONT_CLASS"
      class="tw-m-0 tw-break-words tw-text-sm tw-text-ink-muted"
    >
      <strong
        class="tw-mb-2 tw-block tw-font-semibold tw-text-ink-primary"
        data-testid="unsaved-discard-name"
      >
        {{ pendingDiscard?.name }}
      </strong>
      It wasn't saved to your library. Unless you've downloaded it, it can't be recovered.
    </p>
    <template #actions>
      <button
        type="button"
        :class="[PILL_CLASS, DIALOG_FONT_CLASS]"
        class="tw-bg-transparent tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline"
        @click="close"
      >
        Keep
      </button>
      <button
        type="button"
        data-testid="unsaved-discard-confirm"
        :class="[PILL_CLASS, DIALOG_FONT_CLASS]"
        class="tw-bg-[rgb(var(--tw-danger))] tw-text-canvas"
        @click="confirmDiscard"
      >
        Discard
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
/* Arrival scrolls here; without this the sticky header would cover the first line. */
.notice {
  scroll-margin-top: calc(var(--app-header-h, 4rem) + 0.75rem);
}

.pill:focus-visible,
.row-button:focus-visible {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;
}

/* The list clips anything outside its rows. */
.row-button:focus-visible {
  outline-offset: -2px;
}
</style>
