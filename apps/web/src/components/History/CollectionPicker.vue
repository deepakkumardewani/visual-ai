<script setup lang="ts">
/** "Add to album" menu for the selected images. The trigger comes from the host's slot. */
import type { CollectionDto } from '@visual-ai/shared';
import { faPlus } from '@/plugins/icons';
import { onClickOutside } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { computed, nextTick, onMounted, ref } from 'vue';

import { useAppStore } from '@/stores/app';
import { useCollectionsStore } from '@/stores/collections';

import { isFocusLost } from '@/utils/focus';
import { ENABLE_COLLECTION_CREATE } from '@/utils/history-collection-ui';

const props = defineProps<{
  imageIds: readonly string[];
  /** The host is running another action on the same images. */
  isBusy: boolean;
  /** Opens above its trigger, for a bar at the bottom of the screen. */
  dropUp?: boolean;
}>();
const emit = defineEmits<{ added: [] }>();

defineSlots<{
  trigger: (menu: { isOpen: boolean; toggle: () => void }) => unknown;
}>();

const appStore = useAppStore();
const collectionsStore = useCollectionsStore();
const { collections, isLoading, isMutating } = storeToRefs(collectionsStore);

const isLocked = computed(() => props.isBusy || isMutating.value);
const pickerOpen = ref(false);
const createMode = ref(false);
const newName = ref('');
const pickerRoot = ref<HTMLElement | null>(null);

// Pages without the collections strip (Profile) never load the list themselves.
onMounted(() => {
  if (collections.value.length === 0 && !isLoading.value) void collectionsStore.fetchCollections();
});

function closePicker() {
  pickerOpen.value = false;
  createMode.value = false;
  newName.value = '';
}

onClickOutside(pickerRoot, closePicker);

function togglePicker() {
  if (isLocked.value) return;
  if (pickerOpen.value) closePicker();
  else pickerOpen.value = true;
}

function focusTrigger() {
  pickerRoot.value?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus();
}

function toast(text: string) {
  appStore.snackbarText = text;
  appStore.snackbarDetail = null;
  appStore.snackbar = true;
}

/** The controls are disabled during a request, which drops focus; a retry starts where it was. */
async function reportFailure(text: string, control: Element | null) {
  toast(`${text} Please try again.`);
  await nextTick();
  if (!isFocusLost()) return;
  if (control instanceof HTMLElement && control.isConnected) control.focus();
  if (isFocusLost()) focusTrigger();
}

/** Only this menu closes: Esc must not also end the select mode behind it. */
function onEscape(event: KeyboardEvent) {
  if (!pickerOpen.value) return;
  event.preventDefault();
  event.stopPropagation();
  closePicker();
  focusTrigger();
}

async function addToCollection({ id, name }: Pick<CollectionDto, 'id' | 'name'>) {
  const count = props.imageIds.length;
  if (!count || isLocked.value) return;
  const control = document.activeElement;
  const result = await collectionsStore.addImages(id, [...props.imageIds]);
  if (!result) {
    await reportFailure(`Could not add to “${name}”.`, control);
    return;
  }
  toast(`Added ${count} ${count === 1 ? 'image' : 'images'} to “${name}”`);
  closePicker();
  emit('added');
}

async function createAndAdd() {
  const name = newName.value.trim();
  if (!name || isLocked.value) return;
  const control = document.activeElement;
  const created = await collectionsStore.createCollection(name);
  if (!created) {
    await reportFailure(`Could not create “${name}”.`, control);
    return;
  }
  await addToCollection(created);
}
</script>

<template>
  <div ref="pickerRoot" :class="dropUp ? 'picker-root--up' : 'tw-relative'" @keydown.esc="onEscape">
    <slot name="trigger" :is-open="pickerOpen" :toggle="togglePicker" />

    <div
      v-if="pickerOpen"
      class="picker"
      :class="{ 'picker--up': dropUp }"
      role="menu"
      aria-label="Add to album"
    >
      <button
        v-for="collection in collections"
        :key="collection.id"
        type="button"
        class="picker__item"
        role="menuitem"
        :disabled="isLocked"
        @click="addToCollection(collection)"
      >
        <span class="picker__name">{{ collection.name }}</span>
        <span class="picker__count">{{ collection.count }}</span>
      </button>

      <p v-if="collections.length === 0 && !createMode" class="picker__empty">
        {{ isLoading ? 'Loading albums' : 'No albums yet' }}
      </p>

      <template v-if="ENABLE_COLLECTION_CREATE">
        <div class="picker__divider" />

        <button
          v-if="!createMode"
          type="button"
          class="picker__item picker__item--muted"
          role="menuitem"
          @click="createMode = true"
        >
          <font-awesome-icon :icon="faPlus" class="tw-h-3 tw-w-3" aria-hidden="true" />
          New album
        </button>

        <form v-else class="picker__create" @submit.prevent="createAndAdd">
          <input
            v-model="newName"
            type="text"
            maxlength="60"
            placeholder="Album name"
            aria-label="Album name"
            class="picker__input"
            autocomplete="off"
          />
          <button type="submit" class="picker__create-btn" :disabled="!newName.trim() || isLocked">
            Create & add
          </button>
        </form>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
.picker {
  position: absolute;
  right: 0;
  top: calc(100% + 0.35rem);
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 12.5rem;
  max-width: 16rem;
  max-height: 16rem;
  overflow-y: auto;
  padding: 0.4rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.65rem;
  background: rgb(var(--tw-surface-1));
  box-shadow: 0 12px 32px rgb(var(--tw-scrim) / 0.35);
}

.picker--up {
  top: auto;
  bottom: calc(100% + 0.75rem);
}

/* On a phone the trigger sits mid-bar, so a menu hung from it would leave the screen: it centres
   over the bar's full-width rail instead. */
@media (max-width: 47.99rem) {
  .picker--up {
    left: 0;
    width: max-content;
    margin-inline: auto;
  }
}

@media (min-width: 48rem) {
  .picker-root--up {
    position: relative;
  }
}

.picker__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 2.25rem;
  padding: 0.35rem 0.5rem;
  border-radius: 0.5rem;
  color: rgb(var(--tw-ink));
  font-size: 0.8125rem;
  text-align: left;

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: -2px;
  }

  &:hover:not(:disabled) {
    background: rgb(var(--tw-surface-2));
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.picker__item--muted {
  color: rgb(var(--tw-ink-muted));
  justify-content: flex-start;
}

.picker__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker__count,
.picker__empty {
  color: rgb(var(--tw-ink-faint));
  font-size: 0.75rem;
}

.picker__empty {
  margin: 0;
  padding: 0.5rem;
}

.picker__divider {
  height: 1px;
  margin: 0.25rem 0;
  background: rgb(var(--tw-hairline));
}

.picker__create {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.25rem;
}

.picker__input {
  min-height: 2.1rem;
  padding: 0 0.6rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.45rem;
  background: rgb(var(--tw-surface-1));
  color: rgb(var(--tw-ink));
  font-size: 0.8125rem;

  &:focus {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 1px;
    border-color: rgb(var(--tw-accent) / 0.55);
  }
}

.picker__create-btn {
  min-height: 2.1rem;
  border-radius: 9999px;
  border: 1px solid rgb(var(--tw-accent) / 0.4);
  background: rgb(var(--tw-surface-3));
  color: rgb(var(--tw-ink));
  font-size: 0.75rem;
  font-weight: 500;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>
