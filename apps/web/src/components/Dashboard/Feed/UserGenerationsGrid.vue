<script setup lang="ts">
import { faHourglassHalf, faTableColumns } from '@fortawesome/free-solid-svg-icons';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';

import { FeatureType, type IImage, type IImageObject } from '@/types';

import { useAsideStore } from '@/stores/aside';
import { useGenerateStore } from '@/stores/generate';

import { useCreationsFeed } from '@/composables/useCreationsFeed';
import { useImageDialogItem } from '@/composables/useImageDialogItem';

import { groupByDate } from '@/pages/utils';

import GenerationErrorBanner from '@/components/Dashboard/Canvas/GenerationErrorBanner.vue';
import ResultNextActions from '@/components/Dashboard/Canvas/ResultNextActions.vue';
import ImageDialog from '@/components/Dialogs/ImageDialog.vue';
import ImageActionButtons from '@/components/History/ImageActionButtons.vue';
import SafeImage from '@/components/primitives/SafeImage.vue';
import SideBySide from '@/components/SideBySide.vue';

import { clampAspectRatio } from '@/utils/clampAspectRatio';
import { thumbUrl } from '@/utils/cloudinaryUrl';
import { jobStatusLabel, pendingPhase } from '@/utils/jobPhase';
import {
  TRANSFORM_PENDING_LABELS,
  isTransformFeature,
  transformResultLabel,
  type TransformFeature,
} from '@/utils/transformFeatures';
import { getStoredImageUrl } from '@/utils/storedImageUrl';
import { getStoredOriginalUrl } from '@/utils/transformImageUrls';

const asideStore = useAsideStore();
const generateStore = useGenerateStore();

const { typingPrompt, aspectRatio, noOfOutputs } = storeToRefs(asideStore);
const { activePrompt, jobProgress, jobStatus, transformScaleById } = storeToRefs(generateStore);
const {
  transformFeature,
  feedFeature,
  feedHistory: imageHistory,
  isPending,
  pendingTransform,
} = useCreationsFeed();

const { dialogItem: imageDialogItem, openDialog } = useImageDialogItem(imageHistory);

// An empty tool page has nothing to title yet: the empty state below speaks instead.
const showHeader = computed(() => imageHistory.value.length > 0 || isPending.value);

const groupedHistory = computed(() => groupByDate(imageHistory.value.slice()));

/** A tool job produces one image; a generation produces the requested count. */
const pendingTiles = computed(() => {
  const count = transformFeature.value ? 1 : noOfOutputs.value;
  return Array.from({ length: count }, (_, i) => i);
});

const pendingAspect = computed(() =>
  transformFeature.value ? TRANSFORM_PENDING_ASPECT : cssAspect(aspectRatio.value.title),
);

const pendingLabel = computed(() => {
  if (transformFeature.value) return `${TRANSFORM_PENDING_LABELS[transformFeature.value]}…`;
  return `Generating ${noOfOutputs.value} ${noOfOutputs.value === 1 ? 'image' : 'images'}`;
});

/** Real progress percent from SSE when the API provides it. */
const progressPercent = computed(() => {
  if (typeof jobProgress.value !== 'number' || !Number.isFinite(jobProgress.value)) return null;
  return Math.max(0, Math.min(100, Math.round(jobProgress.value)));
});

/** Label derived only from real jobStatus — no invented stages. */
const progressStatusLabel = computed(() => jobStatusLabel(jobStatus.value));

/** Starting (submitted, nothing reported yet) and processing look different, not just read different. */
const phase = computed(() => pendingPhase(jobStatus.value, jobProgress.value));

const progressRingStyle = computed(() => {
  if (progressPercent.value == null) return undefined;
  const pct = progressPercent.value;
  return {
    background: `conic-gradient(#c98a5a ${pct * 3.6}deg, rgb(var(--tw-surface-3)) 0deg)`,
  };
});

/**
 * Fresh/action rows are tracked as "the latest item" rather than by `_id`,
 * because an at-cap result (savedToHistory:false) has no `_id`.
 */
const latestItem = computed<IImageObject | undefined>(() => imageHistory.value[0]);
/** True from generation finish until the reveal animation ends: only the latest row animates. */
const freshActive = ref(false);
/** Persists after reveal animation so next-actions remain available on the latest row. */
const actionsActive = ref(false);

watch(isPending, (loading, wasLoading) => {
  if (loading) {
    actionsActive.value = false;
    return;
  }
  if (wasLoading) {
    const hasResult = latestItem.value !== undefined;
    freshActive.value = hasResult;
    actionsActive.value = hasResult;
  }
});

function isLatest(item: IImageObject): boolean {
  return item === latestItem.value;
}

/** Id-less (unsaved) results still need a stable, unique key. */
function rowKey(item: IImageObject): string {
  const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : '';
  return item._id ?? `unsaved:${createdMs}:${item.prompt}`;
}

function settleFreshRow() {
  freshActive.value = false;
}

/** Tool results have no known shape until they load; a square keeps the pending card calm. */
const TRANSFORM_PENDING_ASPECT = '1 / 1';
const TOOL_RESULT_MAX_HEIGHT = 'min(60vh, 32rem)';
const TOOL_RESULT_MAX_WIDTH = '36rem';

function getImageUrl(item: IImageObject, image: IImage): string {
  return getStoredImageUrl(image, item.featureType);
}

function isToolResult(
  item: IImageObject,
): item is IImageObject & { featureType: TransformFeature } {
  return isTransformFeature(item.featureType);
}

function isTransparentResult(item: IImageObject): boolean {
  return item.featureType === FeatureType.REMOVE_BG;
}

/** "Background removed", "Upscaled 4×", … for tool results; the prompt for generations. */
function rowTitle(item: IImageObject): string {
  if (!isToolResult(item)) return item.prompt;
  const scale = item._id ? transformScaleById.value[item._id] : undefined;
  return transformResultLabel(item.featureType, scale);
}

/**
 * The "before" image for the compare slider. Until the API has uploaded the original, the
 * newest result can fall back to the local file the user just submitted.
 */
function compareOriginal(item: IImageObject): string {
  const stored = getStoredOriginalUrl(item.images[0]);
  if (stored) return stored;
  return isLatest(item) && pendingTransform.value ? pendingTransform.value.sourceUrl : '';
}

const comparingRows = ref<ReadonlySet<string>>(new Set());

function isComparing(item: IImageObject): boolean {
  return comparingRows.value.has(rowKey(item));
}

function toggleCompare(item: IImageObject) {
  const next = new Set(comparingRows.value);
  const key = rowKey(item);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  comparingRows.value = next;
}

/** "3:2" → "3 / 2" for the CSS aspect-ratio property. */
function cssAspect(ratio: string | undefined): string {
  if (!ratio?.includes(':')) return '1 / 1';
  return ratio.replace(':', ' / ');
}

/** Width ÷ height, preferring measured pixels (tool results keep the source's shape). */
function imageRatio(image: IImage | undefined): number {
  if (image?.width && image?.height) return image.width / image.height;
  const [w, h] = (image?.aspectRatio ?? '').split(':').map(Number);
  return w && h ? w / h : 1;
}

/**
 * Tool results show one image that can flip to a compare slider; both views share this box so
 * the card keeps its size when Compare toggles, and the box follows the image's shape.
 */
function toolResultStyle(item: IImageObject) {
  const ratio = imageRatio(item.images[0]);
  return {
    aspectRatio: `${ratio}`,
    width: `min(100%, ${TOOL_RESULT_MAX_WIDTH}, calc(${TOOL_RESULT_MAX_HEIGHT} * ${ratio}))`,
  };
}

/** Grid tiles bound extreme shapes (a 1:4 pillar, a 4:1 strip); the viewer shows the full image. */
function tileStyle(item: IImageObject, index: number) {
  const delay = { animationDelay: `${index * 90}ms` };
  if (isToolResult(item)) return { ...toolResultStyle(item), ...delay };
  return { aspectRatio: `${clampAspectRatio(imageRatio(item.images[0]))}`, ...delay };
}

function dimensions(item: IImageObject): string {
  const first = item.images[0];
  return first?.width && first?.height ? `${first.width}×${first.height}` : '';
}

function generationTime(item: IImageObject): string {
  if (!item.createdAt) return '';
  return new Date(item.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Model, size and time, skipping parts a record lacks (tool results have no model). */
function metaParts(item: IImageObject): string[] {
  return [item.modelName ?? '', dimensions(item), generationTime(item)].filter(Boolean);
}

function showImage(item: IImageObject) {
  openDialog(item);
}

function onTileKeydown(event: KeyboardEvent, item: IImageObject) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    showImage(item);
  }
}

function handleRemix(prompt: string) {
  typingPrompt.value = prompt;
}
</script>

<template>
  <section
    data-testid="user-generations-grid"
    aria-label="Your generations"
    class="creations-grid"
    :class="{ 'creations-grid--bare': !showHeader }"
  >
    <header v-if="showHeader" class="tw-mb-8 tw-flex tw-items-baseline tw-gap-2.5">
      <h2 class="tw-text-lg tw-font-semibold tw-tracking-tight tw-text-ink">Your creations</h2>
      <span
        class="tw-rounded-full tw-bg-surface-2 tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-ink-muted"
      >
        {{ imageHistory.length }}
      </span>
    </header>

    <GenerationErrorBanner :feature="feedFeature" />

    <div class="creations-stack">
      <!-- Pending generation: appears in place, above previous creations -->
      <article
        v-if="isPending"
        data-testid="pending-generation-row"
        aria-live="polite"
        class="generation-row"
        :data-phase="phase"
      >
        <div class="tw-mb-3 tw-flex tw-items-center tw-gap-2 tw-text-sm">
          <span
            v-if="progressPercent != null"
            class="progress-ring"
            :style="progressRingStyle"
            :aria-label="`${progressPercent}% complete`"
          >
            <span class="progress-ring__inner">{{ progressPercent }}</span>
          </span>
          <span v-else class="pending-dot" :class="`pending-dot--${phase}`" aria-hidden="true" />
          <span class="tw-font-medium tw-text-ink">
            <template v-if="progressPercent != null">{{ progressPercent }}%</template>
            <template v-else-if="progressStatusLabel">{{ progressStatusLabel }}</template>
            <template v-else>{{ pendingLabel }}</template>
          </span>
          <span v-if="!transformFeature" class="tw-min-w-0 tw-truncate tw-text-ink-muted">
            {{ activePrompt }}
          </span>
        </div>
        <div class="generation-tiles">
          <div
            v-for="i in pendingTiles"
            :key="i"
            data-testid="pending-tile"
            class="pending-tile tw-rounded-card"
            :class="`pending-tile--${phase}`"
            :style="{ aspectRatio: pendingAspect, animationDelay: `${-i * 1.9}s` }"
          >
            <img
              v-if="pendingTransform"
              :src="pendingTransform.sourceUrl"
              alt=""
              class="pending-tile__source"
            />
            <div
              v-if="progressPercent != null"
              class="progress-ring progress-ring--lg"
              :style="progressRingStyle"
            >
              <span class="progress-ring__inner">{{ progressPercent }}%</span>
            </div>
            <font-awesome-icon
              v-else-if="phase === 'processing'"
              icon="wand-magic-sparkles"
              class="pending-tile__icon"
              aria-hidden="true"
            />
            <font-awesome-icon
              v-else
              :icon="faHourglassHalf"
              class="pending-tile__icon pending-tile__icon--starting"
              aria-hidden="true"
            />
          </div>
        </div>
      </article>

      <section
        v-for="group in groupedHistory"
        :key="group.title"
        data-testid="generation-date-group"
        class="date-group"
      >
        <h3 class="date-group__title">
          {{ group.title }}
        </h3>

        <div class="date-group__rows">
          <article
            v-for="item in group.data"
            :key="rowKey(item)"
            data-testid="user-generation-card"
            class="generation-row"
            :class="{ 'generation-row--fresh': freshActive && isLatest(item) }"
            @animationend="settleFreshRow"
          >
            <!-- Tool results can flip to a before/after slider -->
            <div
              v-if="isComparing(item)"
              data-testid="transform-compare"
              class="compare-frame tw-rounded-card"
              :style="toolResultStyle(item)"
            >
              <SideBySide
                :original-image="compareOriginal(item)"
                :enhanced-image="getImageUrl(item, item.images[0])"
                :transparent="isTransparentResult(item)"
                :max-height="TOOL_RESULT_MAX_HEIGHT"
              />
            </div>
            <!-- Primary: images are the hero -->
            <div
              v-else
              class="generation-tiles"
              :class="{ 'generation-tiles--tool': isToolResult(item) }"
            >
              <div
                v-for="(img, index) in item.images"
                :key="img._id || img.name || index"
                role="button"
                tabindex="0"
                class="generation-tile tw-group tw-relative tw-overflow-hidden tw-rounded-card tw-bg-surface-2 tw-ring-1 tw-ring-hairline/60 tw-transition-shadow tw-duration-fast hover:tw-shadow-elevated hover:tw-ring-accent/40 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-[3px]"
                :style="tileStyle(item, index)"
                :class="{ checkerboard: isTransparentResult(item) }"
                :aria-label="`View image ${index + 1} of ${item.images.length}: ${rowTitle(item).slice(0, 60)}`"
                @click="showImage(item)"
                @keydown="onTileKeydown($event, item)"
              >
                <SafeImage
                  :src="thumbUrl(getImageUrl(item, img))"
                  :alt="rowTitle(item).slice(0, 80)"
                  img-class="group-hover:tw-scale-[1.03] motion-reduce:group-hover:tw-scale-100"
                />

                <div class="tile-overlay tw-pointer-events-none tw-absolute tw-inset-0">
                  <div
                    class="tw-absolute tw-inset-x-0 tw-top-0 tw-h-16 tw-bg-gradient-to-b tw-from-black/45 tw-to-transparent"
                  />
                  <div
                    class="tw-pointer-events-auto tw-absolute tw-right-2 tw-top-2 tw-flex tw-flex-col tw-gap-1.5"
                    @click.stop
                  >
                    <ImageActionButtons :item="item" :image-index="index" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Secondary: prompt + remix, or the tool label + compare toggle -->
            <div class="generation-caption tw-mt-3">
              <div v-if="isToolResult(item)" class="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
                <p class="generation-prompt generation-prompt--tool" data-testid="transform-label">
                  {{ rowTitle(item) }}
                </p>
                <button
                  v-if="compareOriginal(item)"
                  type="button"
                  data-testid="compare-toggle"
                  class="compare-toggle"
                  :aria-pressed="isComparing(item)"
                  @click="toggleCompare(item)"
                >
                  <font-awesome-icon
                    :icon="faTableColumns"
                    class="tw-h-3 tw-w-3"
                    aria-hidden="true"
                  />
                  Compare
                </button>
              </div>
              <div v-else class="tw-flex tw-min-w-0 tw-items-start tw-justify-between tw-gap-3">
                <p class="generation-prompt" :title="item.prompt">
                  {{ item.prompt }}
                </p>
                <button
                  type="button"
                  class="remix-btn tw-shrink-0 tw-rounded-sm tw-px-1.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-ink-muted tw-transition-colors tw-duration-fast hover:tw-bg-surface-2 hover:tw-text-accent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
                  :aria-label="`Remix prompt: ${item.prompt.slice(0, 60)}`"
                  @click="handleRemix(item.prompt)"
                >
                  <font-awesome-icon icon="rotate-right" class="tw-mr-1 tw-h-2.5 tw-w-2.5" />
                  Remix
                </button>
              </div>

              <ResultNextActions
                v-if="actionsActive && isLatest(item)"
                :item="item"
                :image-index="0"
              />

              <!-- Tertiary: quiet meta line -->
              <p class="generation-meta">
                <template v-for="(part, partIndex) in metaParts(item)" :key="partIndex">
                  <span v-if="partIndex > 0" class="generation-meta__sep" aria-hidden="true"
                    >·</span
                  >
                  <span>{{ part }}</span>
                </template>
              </p>
            </div>
          </article>
        </div>
      </section>
    </div>

    <ImageDialog :item="imageDialogItem" />
  </section>
</template>

<style scoped lang="scss">
@use '../../checkerboard';

/* Transparent (remove-bg) results sit on a checkerboard so the cut-out reads as transparent */
.checkerboard {
  @include checkerboard.checkerboard;
}

.generation-tile.checkerboard img {
  object-fit: contain;
}

/* Left-aligned like the tiles it replaces, instead of the viewer's centred slider */
.compare-frame {
  overflow: hidden;

  :deep(.compare) {
    height: 100%;
    justify-content: flex-start;
  }

  :deep(.compare__frame) {
    margin-inline: 0;
  }
}

.compare-toggle {
  display: inline-flex;
  min-height: 1.75rem;
  flex-shrink: 0;
  align-items: center;
  gap: 0.375rem;
  border-radius: 9999px;
  padding: 0.25rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1;
  color: rgb(var(--tw-ink-muted));
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline));
  transition:
    color 150ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 150ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 150ms cubic-bezier(0.16, 1, 0.3, 1);

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  &:hover {
    color: rgb(var(--tw-ink));
    background-color: rgb(var(--tw-surface-2));
  }

  /* On: copper tint, ring and icon; the label stays ink so it keeps AA contrast in light mode */
  &[aria-pressed='true'] {
    color: rgb(var(--tw-ink));
    background-color: rgb(var(--tw-accent) / 0.1);
    box-shadow: inset 0 0 0 1px rgb(var(--tw-accent) / 0.6);
  }

  &[aria-pressed='true']:hover {
    background-color: rgb(var(--tw-accent) / 0.16);
  }

  &[aria-pressed='true'] svg {
    color: rgb(var(--tw-accent));
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

.pending-tile__source {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0.35;
  filter: blur(2px) saturate(0.6);
}
.creations-grid {
  padding: 1.5rem 2.5rem 3rem;
}

/* No header and no rows: only the error banner can show, so keep the gap to the empty state tight. */
.creations-grid--bare {
  padding-block: 0;
}

.creations-stack {
  display: flex;
  flex-direction: column;
  gap: 0;
}

/* Keep the pending skeleton from sitting flush against the date heading */
.creations-stack > .generation-row {
  margin-bottom: 1.75rem;
}

.date-group {
  padding-bottom: 0.5rem;
}

.date-group + .date-group {
  margin-top: 2.75rem;
  padding-top: 2.25rem;
  border-top: 1px solid rgb(var(--tw-hairline) / 0.75);
}

.date-group__title {
  margin: 0 0 1.25rem;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: rgb(var(--tw-ink));
}

.date-group__rows {
  display: flex;
  flex-direction: column;
  gap: 2.5rem;
}

.generation-tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;

  @media (min-width: 1024px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* A lone tool result sizes itself (see toolResultStyle) rather than to a grid column */
.generation-tiles--tool {
  display: block;
}

.generation-tile {
  cursor: pointer;
}

/* Overlay chrome appears on hover, focus, or always on touch */
.tile-overlay {
  opacity: 0;
  transition: opacity 0.2s ease;
}

.generation-tile:hover .tile-overlay,
.generation-tile:focus-within .tile-overlay {
  opacity: 1;
}

@media (hover: none) {
  .tile-overlay {
    opacity: 1;
  }
}

/* Secondary caption sits tight under the images */
.generation-prompt {
  margin: 0;
  min-width: 0;
  flex: 1;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 0.875rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink));
}

/* A short tool label sits beside its Compare toggle instead of filling the row */
.generation-prompt--tool {
  flex: 0 1 auto;
  font-weight: 500;
}

.generation-meta {
  margin: 0.375rem 0 0;
  font-size: 0.75rem;
  line-height: 1.4;
  color: rgb(var(--tw-ink-faint));
}

.generation-meta__sep {
  margin-inline: 0.35rem;
}

/* Generous separation between generations; tight within a row */
.generation-row + .generation-row {
  padding-top: 2rem;
  border-top: 1px solid rgb(var(--tw-hairline) / 0.55);
}

/* Only the row that just finished generating reveals its tiles */
.generation-row--fresh .generation-tile {
  animation: tile-reveal 0.6s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}

@keyframes tile-reveal {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (hover: hover) {
  .remix-btn {
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .generation-row:hover .remix-btn,
  .remix-btn:focus-visible {
    opacity: 1;
  }
}

/* --- Pending tiles --- */
.progress-ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  flex-shrink: 0;
}

.progress-ring__inner {
  display: flex;
  align-items: center;
  justify-content: center;
  width: calc(100% - 3px);
  height: calc(100% - 3px);
  border-radius: 9999px;
  background: rgb(var(--tw-surface-1));
  color: rgb(var(--tw-ink));
  font-size: 0.5rem;
  font-weight: 600;
  line-height: 1;
}

.progress-ring--lg {
  width: 3rem;
  height: 3rem;

  .progress-ring__inner {
    font-size: 0.6875rem;
  }
}

.pending-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: #c98a5a;
  animation: pending-pulse 2.4s ease-in-out infinite;
}

/* Starting: an empty ring that hasn't filled yet; processing fills and pulses. */
.pending-dot--starting {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px #c98a5a;
  animation: none;
}

.pending-tile {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(var(--tw-surface-2));
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline) / 0.5);

  &::before {
    content: '';
    position: absolute;
    top: -20%;
    left: -20%;
    width: 75%;
    aspect-ratio: 1;
    border-radius: 9999px;
    background: radial-gradient(circle, rgba(201, 138, 90, 0.16), transparent 70%);
    filter: blur(28px);
    animation: pending-drift 7s ease-in-out infinite alternate;
    animation-delay: inherit;
  }
}

/* Processing: a slow light sweep says "work under way"; starting tiles stay still. */
.pending-tile--processing::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    105deg,
    transparent 35%,
    rgb(var(--tw-ink) / 0.05) 50%,
    transparent 65%
  );
  transform: translateX(-100%);
  animation: pending-sweep 2.2s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.pending-tile--starting {
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline) / 0.5);
  background-image: repeating-linear-gradient(
    -45deg,
    transparent 0 10px,
    rgb(var(--tw-hairline) / 0.18) 10px 11px
  );
}

.pending-tile__icon--starting {
  color: rgb(var(--tw-ink-faint));
  animation: none;
}

@keyframes pending-sweep {
  to {
    transform: translateX(100%);
  }
}

.pending-tile__icon {
  position: relative;
  width: 1.1rem;
  height: 1.1rem;
  color: rgba(201, 138, 90, 0.5);
  animation: pending-pulse 2.4s ease-in-out infinite;
  animation-delay: inherit;
}

@keyframes pending-drift {
  from {
    transform: translate(0, 0);
    opacity: 0.65;
  }
  to {
    transform: translate(150%, 130%);
    opacity: 1;
  }
}

@keyframes pending-pulse {
  0%,
  100% {
    opacity: 0.9;
  }
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .generation-row--fresh .generation-tile,
  .pending-tile::before,
  .pending-tile--processing::after,
  .pending-tile__icon,
  .pending-dot {
    animation: none;
  }
}
</style>
