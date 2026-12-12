<script setup lang="ts">
import { faCopy, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';
import { computed } from 'vue';

import type { ExploreFeedItem } from '@/types';

import AuthorAvatar from '@/components/primitives/AuthorAvatar.vue';
import SafeImage from '@/components/primitives/SafeImage.vue';
import { useDashboardMotion } from '@/composables/useDashboardMotion';
import { useShareActions } from '@/composables/useShareActions';
import { getAuthorDisplayName } from '@/utils/authorAvatarColor';
import { clampAspectBox } from '@/utils/clampAspectRatio';

const props = defineProps<{
  item: ExploreFeedItem;
}>();

const emit = defineEmits<{
  remix: [prompt: string];
  open: [id: string];
}>();

const {
  imageCard,
  imageCardZoom,
  imageCardOverlay,
  imageCardActions,
  interactiveTransition,
  pressable,
} = useDashboardMotion();
const { copyPrompt } = useShareActions();

const aspectRatioStyle = computed(() => {
  const [width = 0, height = 0] = (props.item.aspectRatio ?? '').split(':').map(Number);
  const card = clampAspectBox(width, height);
  return `${card.width} / ${card.height}`;
});

const authorName = computed(() => getAuthorDisplayName(props.item.author));

const imageAlt = computed(
  () => `Community generation by ${authorName.value}: ${(props.item.prompt ?? '').slice(0, 80)}`,
);

const hasPrompt = computed(() => Boolean(props.item.prompt?.trim()));

function handleRemix(event: MouseEvent) {
  event.stopPropagation();
  emit('remix', props.item.prompt);
}

async function handleCopyPrompt(event: MouseEvent) {
  event.stopPropagation();
  await copyPrompt(props.item.prompt);
}

function handleOpen() {
  emit('open', props.item.id);
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    handleOpen();
  }
}
</script>

<template>
  <article
    data-testid="community-card"
    class="community-card tw-group tw-relative tw-mb-2 tw-cursor-pointer tw-break-inside-avoid tw-overflow-hidden tw-rounded-card focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-2 focus-within:tw-ring-2 focus-within:tw-ring-accent/50"
    :class="imageCard"
    tabindex="0"
    :aria-label="`Open creation by ${authorName}`"
    @click="handleOpen"
    @keydown="handleKeydown"
  >
    <div
      class="community-card__media tw-relative tw-overflow-hidden"
      :style="{ aspectRatio: aspectRatioStyle }"
    >
      <SafeImage :src="item.imageUrl" :alt="imageAlt" :img-class="imageCardZoom" />

      <!-- Full-card dim + bottom gradient for text contrast -->
      <div
        class="community-card__veil tw-pointer-events-none tw-absolute tw-inset-0"
        :class="imageCardOverlay"
        aria-hidden="true"
      />
      <div
        class="community-card__scrim tw-pointer-events-none tw-absolute tw-inset-x-0 tw-bottom-0 tw-h-28"
        :class="imageCardOverlay"
        aria-hidden="true"
      />

      <div
        class="tw-absolute tw-inset-x-0 tw-top-0 tw-flex tw-items-center tw-gap-1.5 tw-p-2"
        :class="imageCardOverlay"
      >
        <AuthorAvatar :name="item.author" :seed="item.authorUserId" size="sm" />
        <p
          data-testid="community-card-author"
          class="tw-min-w-0 tw-truncate tw-text-xs tw-font-medium tw-text-ink"
          :title="authorName"
        >
          {{ authorName }}
        </p>
      </div>

      <div
        class="tw-absolute tw-inset-x-0 tw-bottom-0 tw-flex tw-flex-col tw-items-center tw-gap-1.5 tw-px-2.5 tw-pb-2.5 tw-pt-6"
        :class="imageCardOverlay"
      >
        <p
          class="community-card__prompt tw-line-clamp-2 tw-w-full tw-text-center tw-text-eyebrow tw-leading-snug tw-text-ink"
          :title="item.prompt"
        >
          {{ item.prompt }}
        </p>

        <div
          class="tw-flex tw-w-full tw-shrink-0 tw-items-center tw-justify-center tw-gap-1.5"
          :class="imageCardActions"
        >
          <button
            v-if="hasPrompt"
            type="button"
            data-testid="community-copy-prompt-button"
            class="tw-inline-flex tw-h-8 tw-shrink-0 tw-items-center tw-justify-center tw-gap-1 tw-rounded-full tw-border tw-border-hairline/50 tw-bg-surface-1/80 tw-px-3 tw-text-eyebrow tw-font-semibold tw-text-ink hover:tw-bg-surface-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-[3px]"
            :class="[interactiveTransition, pressable]"
            :aria-label="`Copy prompt by ${authorName}`"
            title="Copy prompt"
            @click="handleCopyPrompt"
          >
            <font-awesome-icon :icon="faCopy" class="tw-text-eyebrow" aria-hidden="true" />
            Copy
          </button>
          <button
            type="button"
            data-testid="community-remix-button"
            class="tw-inline-flex tw-h-8 tw-shrink-0 tw-items-center tw-justify-center tw-gap-1 tw-rounded-full tw-bg-accent tw-px-3 tw-text-eyebrow tw-font-semibold tw-text-canvas hover:tw-brightness-110 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent focus-visible:tw-outline-offset-[3px]"
            :class="[interactiveTransition, pressable]"
            :aria-label="`Remix prompt by ${authorName}`"
            :title="item.modelName || undefined"
            @click="handleRemix"
          >
            <font-awesome-icon
              :icon="faWandMagicSparkles"
              class="tw-text-eyebrow"
              aria-hidden="true"
            />
            Remix
          </button>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped lang="scss">
/* Size container so a short (very wide) card can drop its prompt line before the overlays collide. */
.community-card__media {
  container-type: size;
}

/* Below this height the author row and the action buttons fill the card; the prompt stays in the viewer. */
@container (max-height: 8.5rem) {
  .community-card__prompt {
    display: none;
  }
}

.community-card__veil {
  background: rgb(var(--tw-canvas) / 0.45);
}

.community-card__scrim {
  background: linear-gradient(
    to top,
    rgb(var(--tw-canvas) / 0.85),
    rgb(var(--tw-canvas) / 0.35),
    transparent
  );
}
</style>
