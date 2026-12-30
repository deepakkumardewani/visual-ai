<script setup lang="ts">
import {
  faCheck,
  faCheckSquare,
  faChevronDown,
  faSearch,
  faSquare,
  faXmark,
} from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';

import { useFlagsStore } from '@/stores/flags';
import { useHistoryStore } from '@/stores/history';

import Popover from '@/components/primitives/Popover.vue';

import { IMAGE_SIZE_OPTIONS } from '@/utils/constants';
import { visibleHistoryTypeOptions } from '@/utils/historyTypeFilter';

const { selectedSize, selectedFeatureTypes, searchQuery } = storeToRefs(useHistoryStore());

const flagsStore = useFlagsStore();
const typeOptions = computed(() => visibleHistoryTypeOptions(flagsStore.isEnabled));

const sizeOpen = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);

function focusSearch() {
  searchInput.value?.focus();
}

/** The clear button unmounts with the text, so focus goes back to the field. */
function clearSearch() {
  searchQuery.value = '';
  focusSearch();
}

defineExpose({ focusSearch });

const sizeLabel = computed(
  () => IMAGE_SIZE_OPTIONS.find((size) => size.value === selectedSize.value)?.title ?? 'Size',
);

const typeLabel = computed(() => {
  const count = selectedFeatureTypes.value.length;
  if (count === 0) return 'All types';
  if (count === 1) {
    return (
      typeOptions.value.find((type) => type.id === selectedFeatureTypes.value[0])?.title ?? '1 type'
    );
  }
  return `${count} types`;
});

function selectSize(value: string) {
  selectedSize.value = value;
  sizeOpen.value = false;
}

function isTypeSelected(id: string) {
  return selectedFeatureTypes.value.includes(id);
}

function toggleFeatureType(id: string) {
  selectedFeatureTypes.value = isTypeSelected(id)
    ? selectedFeatureTypes.value.filter((type) => type !== id)
    : [...selectedFeatureTypes.value, id];
}
</script>

<template>
  <div
    class="filter-bar tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-2 sm:tw-w-auto sm:tw-gap-2.5"
  >
    <div class="search-field tw-rounded-chip" data-testid="history-search">
      <font-awesome-icon
        :icon="faSearch"
        class="tw-h-3.5 tw-w-3.5 tw-shrink-0 tw-text-ink-faint"
        aria-hidden="true"
      />
      <input
        ref="searchInput"
        v-model="searchQuery"
        type="text"
        placeholder="Search prompts"
        aria-label="Search by prompt"
        class="search-field__input"
      />
      <button
        v-if="searchQuery"
        type="button"
        aria-label="Clear search"
        class="tw-shrink-0 tw-rounded-full tw-p-1 tw-text-ink-faint tw-transition-colors tw-duration-fast hover:tw-text-ink focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        @click="clearSearch"
      >
        <font-awesome-icon :icon="faXmark" class="tw-h-3 tw-w-3" aria-hidden="true" />
      </button>
    </div>

    <Popover placement="bottom-end" data-testid="history-type-filter">
      <template #trigger>
        <span class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
          <span class="tw-text-ink-faint">Type</span>
          <span class="tw-font-medium">{{ typeLabel }}</span>
          <font-awesome-icon
            :icon="faChevronDown"
            class="tw-h-2.5 tw-w-2.5 tw-text-ink-faint"
            aria-hidden="true"
          />
        </span>
      </template>
      <div role="group" aria-label="Filter by feature" class="tw-flex tw-flex-col tw-gap-0.5">
        <button
          v-for="type in typeOptions"
          :key="type.id"
          type="button"
          class="menu-item"
          :data-testid="`history-type-option-${type.id}`"
          :aria-pressed="isTypeSelected(type.id)"
          @click="toggleFeatureType(type.id)"
        >
          <font-awesome-icon
            :icon="isTypeSelected(type.id) ? faCheckSquare : faSquare"
            class="tw-h-3.5 tw-w-3.5"
            :class="isTypeSelected(type.id) ? 'tw-text-accent' : 'tw-text-ink-faint'"
            aria-hidden="true"
          />
          {{ type.title }}
        </button>
      </div>
    </Popover>

    <Popover v-model:open="sizeOpen" placement="bottom-end" data-testid="history-size-select">
      <template #trigger>
        <span class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
          <span class="tw-text-ink-faint">Size</span>
          <span class="tw-font-medium">{{ sizeLabel }}</span>
          <font-awesome-icon
            :icon="faChevronDown"
            class="tw-h-2.5 tw-w-2.5 tw-text-ink-faint"
            aria-hidden="true"
          />
        </span>
      </template>
      <div role="listbox" aria-label="Image size" class="tw-flex tw-flex-col tw-gap-0.5">
        <button
          v-for="size in IMAGE_SIZE_OPTIONS"
          :key="size.value"
          type="button"
          role="option"
          :aria-selected="selectedSize === size.value"
          class="menu-item tw-justify-between"
          :class="{
            'tw-hidden sm:tw-flex': size.value === 'mini' || size.value === 'small',
          }"
          @click="selectSize(size.value)"
        >
          {{ size.title }}
          <font-awesome-icon
            v-if="selectedSize === size.value"
            :icon="faCheck"
            class="tw-h-3 tw-w-3 tw-text-accent"
            aria-hidden="true"
          />
        </button>
      </div>
    </Popover>
  </div>
</template>

<style scoped lang="scss">
.search-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  width: 100%;
  padding: 0 0.875rem;
  border: 1px solid rgb(var(--tw-hairline));
  background: rgb(var(--tw-surface-1));
  transition: border-color 0.15s var(--tw-ease-out-expo);

  &:hover {
    border-color: rgb(var(--tw-accent) / 0.4);
  }

  /* Ring is instant (no transition on outline); only the border colour eases. */
  &:focus-within {
    border-color: rgb(var(--tw-accent) / 0.6);
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  @media (min-width: 640px) {
    width: 15rem;
  }
}

/* Press feedback for the Type and Size triggers, which the Popover primitive styles. */
.filter-bar :deep(button[aria-haspopup]) {
  transition:
    transform 150ms var(--tw-ease-out-expo),
    border-color 150ms var(--tw-ease-out-expo),
    background-color 150ms var(--tw-ease-out-expo);

  &:active {
    transform: scale(0.98);
    background-color: rgb(var(--tw-surface-2));
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-field,
  .filter-bar :deep(button[aria-haspopup]) {
    transition: none;

    &:active {
      transform: none;
    }
  }
}

.search-field__input {
  min-width: 0;
  flex: 1;
  background: transparent;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink));

  &::placeholder {
    color: rgb(var(--tw-ink-faint));
  }

  &:focus {
    outline: none;
  }
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.5rem 0.625rem;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink));
  text-align: left;
  transition: background-color 0.15s var(--tw-ease-out-expo);

  &:hover,
  &:focus-visible {
    background: rgb(var(--tw-surface-2));
  }

  /* Inset, so the popover's padding never clips it. */
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: -2px;
  }

  &:active {
    background: rgb(var(--tw-surface-3));
  }
}
</style>
