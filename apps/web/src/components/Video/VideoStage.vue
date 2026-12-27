<script setup lang="ts">
/**
 * The studio's preview stage. One box holds every state (take, running job, error), so starting a
 * render never moves the page (R85). The staged take dims under the job card, then cross-fades.
 */
import type { MediaAssetDto, MediaJobStage } from '@visual-ai/shared';
import { computed, ref, watch } from 'vue';

import type { IImageObject } from '@/types';

import UnsavedResultNotice from '@/components/Dashboard/Canvas/UnsavedResultNotice.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

import type { MediaJobState } from '@/composables/useMediaJob';

import VideoJobCard from './VideoJobCard.vue';
import { FULL_RENDER_LABEL, stageMetaOf, videoRatioOf, WIDESCREEN_RATIO } from './videoMeta';
import VideoResult from './VideoResult.vue';

const props = defineProps<{
  /** The take on stage; null before the first one exists. */
  asset: MediaAssetDto | null;
  state: MediaJobState;
  /** What the running or failed job was started with. */
  job: { prompt: string; modelLabel: string; meta: string };
  /** The staged take is the draft this visit just rendered. */
  draft?: boolean;
  /** Resolution and price of the full render; omitted when there is nothing to render up to. */
  finalRender?: { resolution: string; cost: number };
}>();

const emit = defineEmits<{
  'render-final': [];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  retry: [];
  dismiss: [];
  edit: [];
}>();

const progress = computed<{ stage: MediaJobStage; elapsedMs: number } | null>(() => {
  const { state } = props;
  if (state.phase === 'submitting' || state.phase === 'queued') {
    return { stage: 'queued', elapsedMs: 0 };
  }
  return state.phase === 'running' ? { stage: state.stage, elapsedMs: state.elapsedMs } : null;
});
const error = computed(() =>
  props.state.phase === 'failed' || props.state.phase === 'rejected' ? props.state : null,
);

const stage = ref<HTMLElement | null>(null);
/** The error card leaves with its focused button, so focus moves to the stage first. */
function leaveError(event: 'retry' | 'dismiss') {
  stage.value?.focus({ preventScroll: true });
  if (event === 'retry') emit('retry');
  else emit('dismiss');
}
const isCovered = computed(() => Boolean(progress.value || error.value));

/** Tall and square takes sit inside a widescreen box: at full width they would fill the page. */
const boxRatio = computed(() => {
  const ratio = props.asset && videoRatioOf(props.asset);
  return Math.max(ratio ?? WIDESCREEN_RATIO, WIDESCREEN_RATIO);
});

/** Only a finished job arrives with scale (M16); picking another take cross-fades (M19). */
const isArriving = ref(false);
watch(
  () => (props.state.phase === 'succeeded' ? props.state.asset.id : null),
  (id) => {
    isArriving.value = id !== null;
  },
  { flush: 'sync' },
);

const dismissedNoticeId = ref<string | null>(null);
// UnsavedResultNotice only reads the result's url, for its download link.
const unsavedResult = computed<IImageObject | null>(() => {
  const { asset } = props;
  if (!asset || asset.saved || dismissedNoticeId.value === asset.id) return null;
  return {
    userId: '',
    prompt: asset.prompt ?? asset.title,
    featureType: asset.feature,
    images: [
      {
        name: asset.title,
        aiImageUrl: asset.url,
        resolution: '',
        aspectRatio: '',
        width: asset.width ?? 0,
        height: asset.height ?? 0,
        format: asset.format ?? '',
        bytes: asset.bytes ?? 0,
      },
    ],
  };
});

const PRESS_CLASS =
  'tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.97] motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:active:tw-scale-100 motion-reduce:active:tw-opacity-80';
const WASH_CLASS =
  "tw-relative tw-isolate before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-3 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 motion-reduce:before:tw-duration-fast";
</script>

<template>
  <section
    v-if="asset || isCovered"
    ref="stage"
    tabindex="-1"
    data-testid="video-stage"
    aria-label="Stage"
    class="stage tw-min-w-0 tw-rounded-card-lg tw-pb-7 focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
  >
    <UnsavedResultNotice
      v-if="unsavedResult"
      class="!tw-mx-0 !tw-mt-0 tw-mb-4"
      :result="unsavedResult"
      @dismiss="dismissedNoticeId = asset?.id ?? null"
    />

    <div
      data-testid="video-stage-box"
      class="tw-relative tw-grid tw-grid-cols-1 tw-overflow-hidden tw-rounded-card-lg tw-bg-surface-2"
    >
      <!-- Sets the box height; a long error on a phone may still grow past it. -->
      <div
        class="tw-col-start-1 tw-row-start-1"
        :style="{ aspectRatio: boxRatio }"
        aria-hidden="true"
      />
      <div
        class="tw-absolute tw-inset-0 tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        :class="{ 'tw-opacity-[0.22]': isCovered }"
      >
        <Transition
          enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
          leave-active-class="tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
          :enter-from-class="
            isArriving ? 'tw-scale-90 tw-opacity-0 motion-reduce:tw-scale-100' : 'tw-opacity-0'
          "
          leave-to-class="tw-opacity-0"
          @after-enter="isArriving = false"
        >
          <div
            v-if="asset"
            :key="asset.id"
            class="tw-absolute tw-inset-0"
            :data-arrival-id="asset.id"
          >
            <VideoResult :asset="asset" :covered="isCovered" />
          </div>
        </Transition>
      </div>

      <Transition
        leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        leave-to-class="tw-opacity-0"
      >
        <div
          v-if="isCovered"
          class="tw-relative tw-col-start-1 tw-row-start-1 tw-grid tw-min-w-0 tw-grid-cols-1 tw-place-items-center tw-p-4 sm:tw-p-6"
        >
          <VideoJobCard v-if="progress" :stage="progress.stage" :elapsed-ms="progress.elapsedMs" />
          <StudioErrorState
            v-else-if="error?.phase === 'failed'"
            class="tw-w-full tw-max-w-[28rem]"
            :heading="`${job.modelLabel} couldn’t finish this one.`"
            :message="error.message"
            :no-charge="error.noCharge"
            secondary-label="Edit prompt"
            @action="leaveError('retry')"
            @secondary="emit('edit')"
          />
          <StudioErrorState
            v-else-if="error"
            class="tw-w-full tw-max-w-[28rem]"
            :message="error.message"
            action-label="Dismiss"
            secondary-label="Edit prompt"
            @action="leaveError('dismiss')"
            @secondary="emit('edit')"
          />
        </div>
      </Transition>
    </div>

    <!-- A narrow stage stacks the result's buttons under its title; the job keeps that room so the reel stays put. -->
    <div
      v-if="isCovered"
      class="stage-job-caption tw-mt-3 tw-min-h-14 tw-min-w-0 tw-px-0.5"
      data-testid="video-stage-job"
    >
      <h2
        class="tw-m-0 tw-truncate tw-font-display tw-text-2xl tw-font-normal tw-text-ink-primary"
        :title="job.prompt"
      >
        {{ job.prompt }}
      </h2>
      <p class="tw-m-0 tw-mt-0.5 tw-text-[0.8125rem] tw-text-ink-muted">{{ job.meta }}</p>
    </div>
    <div
      v-else-if="asset"
      :key="asset.id"
      class="stage-caption tw-mt-3 tw-flex tw-min-h-14 tw-items-start tw-gap-x-6 tw-gap-y-3 tw-px-0.5"
      :class="{ 'stage-caption-arrive': isArriving }"
    >
      <div class="tw-w-full tw-min-w-0 tw-flex-1">
        <h2
          class="tw-m-0 tw-truncate tw-font-display tw-text-2xl tw-font-normal tw-text-ink-primary"
          :title="asset.title"
          data-testid="video-stage-title"
        >
          {{ asset.title }}
        </h2>
        <p
          class="tw-m-0 tw-mt-0.5 tw-text-[0.8125rem] tw-text-ink-muted"
          :data-testid="draft ? 'draft-label' : undefined"
        >
          {{ stageMetaOf(asset, Boolean(draft)) }}
        </p>
      </div>
      <div class="tw-flex tw-items-center tw-gap-2">
        <button
          v-if="draft && finalRender"
          type="button"
          data-testid="render-final"
          class="stage-action tw-inline-flex tw-h-11 tw-min-w-max tw-items-center tw-gap-2.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-accent tw-pl-3.5 tw-pr-4 tw-text-left tw-text-on-accent hover:-tw-translate-y-px motion-reduce:hover:tw-translate-y-0 motion-reduce:hover:tw-opacity-90"
          :class="PRESS_CLASS"
          @click="emit('render-final')"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4 tw-shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
            <path d="M7.5 9.5v5M10.5 9.5v5M7.5 12h3M13.5 9.5v5h1a2.5 2.5 0 0 0 0-5z" />
          </svg>
          <span class="tw-grid tw-gap-0.5 tw-leading-none">
            <span class="tw-text-sm tw-font-semibold tw-leading-none">{{ FULL_RENDER_LABEL }}</span>
            <span class="tw-text-[0.6875rem] tw-font-medium tw-tabular-nums tw-leading-none"
              >{{ finalRender.resolution }} · {{ finalRender.cost }} credits</span
            >
          </span>
        </button>
        <a
          :href="asset.url"
          :download="asset.title"
          target="_blank"
          rel="noopener"
          data-testid="result-download"
          class="stage-action tw-inline-flex tw-h-11 tw-min-w-max tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-px-4 tw-text-sm tw-font-semibold tw-text-ink-primary tw-no-underline tw-ring-1 tw-ring-inset tw-ring-hairline"
          :class="[PRESS_CLASS, WASH_CLASS]"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4 tw-shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4.5v10M8 11l4 4 4-4M5 19.5h14" />
          </svg>
          <span class="stage-download-label">Download</span>
        </a>
        <!-- Favorite, rename and delete need a stored asset. -->
        <button
          v-if="asset.saved"
          type="button"
          aria-haspopup="menu"
          :aria-label="`More actions for ${asset.title}`"
          data-testid="video-stage-more"
          class="stage-action tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-primary"
          :class="[PRESS_CLASS, WASH_CLASS]"
          @click="emit('more', asset, $event.currentTarget as HTMLElement)"
        >
          <svg viewBox="0 0 24 24" class="tw-size-5" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="18.5" cy="12" r="1.4" />
          </svg>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The stage is narrow on phones and again beside the composer, so it is measured, not the screen. */
.stage {
  container-type: inline-size;
}

@container (max-width: 40rem) {
  .stage-caption {
    flex-direction: column;
  }

  /* Title, meta line, gap and a row of buttons. */
  .stage-job-caption {
    min-height: 6.84375rem;
  }
}

/* The smallest phones have room for the icon only; the name stays for screen readers. */
@container (max-width: 21rem) {
  .stage-download-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

.stage-action:focus-visible {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;
}

/* M17: title and actions follow the picture in; reduced motion shows them at once. */
.stage-caption-arrive {
  --caption-arrive-duration: 320ms;
  --caption-arrive-delay: 60ms;
  animation: stage-caption-rise var(--caption-arrive-duration) var(--tw-ease-out-expo)
    var(--caption-arrive-delay) both;
}

@keyframes stage-caption-rise {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .stage-caption-arrive {
    animation: none;
  }
}
</style>
