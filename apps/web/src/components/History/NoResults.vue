<script setup lang="ts">
import { fasHeart } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { useCollectionsStore } from '@/stores/collections';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

import { APP_SURFACE } from '@/utils/dashboardRoutes';

const props = defineProps<{
  isFavorites?: boolean;
  groupedHistory?: readonly unknown[];
  /** Images plus media; defaults to the image history length. */
  totalCount?: number;
}>();
const router = useRouter();
const { history } = storeToRefs(useUserStore());
const itemCount = computed(() => props.totalCount ?? history.value.length);
// Favorites only ever hold images, so the empty-state choice depends on this count, not on all history.
const favoriteCount = computed(() => history.value.filter((item) => item.isFavorite).length);
const { selectedCollectionId, collections } = storeToRefs(useCollectionsStore());

const selectedCollectionName = computed(
  () =>
    collections.value.find((item) => item.id === selectedCollectionId.value)?.name ??
    'this collection',
);

const { searchQuery } = storeToRefs(useHistoryStore());
const hasSearch = computed(() => searchQuery.value.trim().length > 0);

function clearSearch() {
  searchQuery.value = '';
}

function create() {
  void router.push({ name: APP_SURFACE.CREATE });
}
</script>
<template>
  <div
    v-if="!isFavorites && itemCount === 0"
    class="tw-flex tw-h-full tw-items-center tw-justify-center tw-px-6"
  >
    <div class="tw-text-center">
      <p class="tw-text-sm tw-font-medium tw-text-ink">Nothing here yet</p>
      <p class="tw-mt-1 tw-text-sm tw-text-ink-muted">
        Go ahead and
        <button
          type="button"
          class="tw-font-medium tw-text-accent hover:tw-underline"
          @click="create"
        >
          create
        </button>
        something.
      </p>
    </div>
  </div>

  <div
    v-if="!isFavorites && itemCount !== 0 && groupedHistory?.length === 0"
    class="tw-flex tw-h-full tw-items-center tw-justify-center tw-px-6"
  >
    <div v-if="selectedCollectionId" class="tw-max-w-sm tw-text-center">
      <p class="tw-text-sm tw-font-medium tw-text-ink">{{ selectedCollectionName }} is empty</p>
      <p class="tw-mt-1 tw-text-sm tw-text-ink-muted">
        Switch to All, select images, then use Add to collection.
      </p>
    </div>
    <p v-else class="tw-text-sm tw-text-ink-muted">No results match your filters.</p>
  </div>

  <div v-if="isFavorites && favoriteCount === 0" class="no-favorites" data-testid="favorites-empty">
    <span class="no-favorites__icon" aria-hidden="true">
      <font-awesome-icon :icon="fasHeart" class="tw-h-5 tw-w-5" />
    </span>
    <h3 class="no-favorites__title">No favorites yet</h3>
    <p class="no-favorites__copy">Tap the heart on any image to keep it here.</p>
    <button type="button" class="no-favorites__cta" @click="create">Go to Create</button>
  </div>

  <div
    v-else-if="isFavorites && groupedHistory?.length === 0"
    class="no-favorites"
    data-testid="favorites-no-match"
  >
    <span class="no-favorites__icon" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
    </span>
    <h3 class="no-favorites__title">No favorites match</h3>
    <p class="no-favorites__copy">Nothing in your favorites fits the current search or filters.</p>
    <button
      v-if="hasSearch"
      type="button"
      class="no-favorites__cta"
      data-testid="favorites-clear-search"
      @click="clearSearch"
    >
      Clear search
    </button>
  </div>
</template>
<style scoped lang="scss">
.no-favorites {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  margin-block: 1rem;
  padding: 3rem 1.5rem;
  border: 1px dashed rgb(var(--tw-border));
  border-radius: 0.75rem;
  text-align: center;
  animation: no-favorites-in 300ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.no-favorites__icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-bottom: 0.25rem;
  border-radius: 999px;
  background: rgb(var(--tw-surface-2));
  color: rgb(var(--tw-accent));
}

.no-favorites__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
}

.no-favorites__copy {
  max-width: 26rem;
  margin: 0;
  font-size: 0.9rem;
  color: rgb(var(--tw-ink-secondary));
}

.no-favorites__cta {
  margin-top: 0.75rem;
  min-height: 44px;
  padding: 0 1.25rem;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 999px;
  background: transparent;
  font-size: 0.875rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
  cursor: pointer;
  transition:
    background-color 150ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background: rgb(var(--tw-surface-2));
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

@keyframes no-favorites-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .no-favorites {
    animation: none;
  }

  .no-favorites__cta {
    transition: none;

    &:active {
      transform: none;
    }
  }
}
</style>
