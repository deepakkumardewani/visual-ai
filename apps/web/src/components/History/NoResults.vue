<script setup lang="ts">
/** The Library's two plain messages for a selected collection: nothing left at all, or just this one is empty. */
import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { useCollectionsStore } from '@/stores/collections';

import { APP_SURFACE } from '@/utils/dashboardRoutes';

defineProps<{
  /** Images plus media, before any collection or filter narrows the list. */
  totalCount: number;
}>();

const router = useRouter();
const { selectedCollectionId, collections } = storeToRefs(useCollectionsStore());

const selectedCollectionName = computed(
  () =>
    collections.value.find((item) => item.id === selectedCollectionId.value)?.name ?? 'this album',
);

function create() {
  void router.push({ name: APP_SURFACE.CREATE });
}
</script>

<template>
  <div class="tw-flex tw-h-full tw-items-center tw-justify-center tw-px-6">
    <div v-if="totalCount === 0" class="tw-text-center">
      <p class="tw-text-sm tw-font-medium tw-text-ink">Nothing here yet</p>
      <p class="tw-mt-1 tw-text-sm tw-text-ink-muted">
        Go ahead and
        <button
          type="button"
          class="tw-rounded tw-font-medium tw-text-accent tw-border-0 tw-bg-transparent tw-p-0 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-opacity-70"
          @click="create"
        >
          create
        </button>
        something.
      </p>
    </div>
    <div v-else class="tw-max-w-sm tw-text-center">
      <p class="tw-text-sm tw-font-medium tw-text-ink">{{ selectedCollectionName }} is empty</p>
      <p class="tw-mt-1 tw-text-sm tw-text-ink-muted">
        Select images in your library, then add them to this album.
      </p>
    </div>
  </div>
</template>
