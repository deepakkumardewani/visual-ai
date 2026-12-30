<script setup lang="ts">
/** Audio rows of one library group, with the detail panel that opens under its row. */
import type { MediaAssetDto } from '@visual-ai/shared';
import { computed, ref } from 'vue';

import type { RowMenuAction } from './rowMenu';
import TrackDetailPanel from './TrackDetailPanel.vue';
import TrackListColumns from './TrackListColumns.vue';
import TrackRow from './TrackRow.vue';
import { LEAVING_CLASS } from './trackRow';

const props = withDefaults(
  defineProps<{
    assets: readonly MediaAssetDto[];
    /** Every audio item of the library in order: the player's previous / next. */
    queue: readonly MediaAssetDto[];
    label: string;
    compact?: boolean;
    /** Column names above the rows (the full page, where the columns are wide enough). */
    showColumns?: boolean;
    openId?: string | null;
    renamingId?: string | null;
    selecting?: boolean;
    selectedIds?: ReadonlySet<string>;
    leavingIds?: ReadonlySet<string>;
  }>(),
  {
    compact: false,
    showColumns: false,
    openId: null,
    renamingId: null,
    selecting: false,
    selectedIds: () => new Set<string>(),
    leavingIds: () => new Set<string>(),
  },
);

const emit = defineEmits<{
  open: [asset: MediaAssetDto, opener: HTMLElement];
  'close-panel': [];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  favorite: [asset: MediaAssetDto, next: boolean];
  action: [action: RowMenuAction, asset: MediaAssetDto];
  'rename-start': [asset: MediaAssetDto];
  rename: [asset: MediaAssetDto, title: string];
  'rename-cancel': [asset: MediaAssetDto];
}>();

const detailPanel = ref<InstanceType<typeof TrackDetailPanel>[] | null>(null);
const isSongPanel = computed(
  () => props.assets.find((asset) => asset.id === props.openId)?.feature === 'song',
);

defineExpose({ openEditor: () => detailPanel.value?.[0]?.openEditor() });
</script>

<template>
  <div class="tw-min-w-0">
    <TrackListColumns v-if="showColumns" />
    <ul class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0" :aria-label="label">
      <template v-for="asset in assets" :key="asset.id">
        <TrackRow
          :asset="asset"
          :queue="queue"
          :compact="compact"
          :expanded="openId === asset.id"
          :selecting="selecting"
          :selected="selectedIds.has(asset.id)"
          :renaming="renamingId === asset.id"
          :class="leavingIds.has(asset.id) && LEAVING_CLASS"
          @open="(item, opener) => emit('open', item, opener)"
          @more="(item, anchor) => emit('more', item, anchor)"
          @favorite="(item, next) => emit('favorite', item, next)"
          @rename-start="emit('rename-start', $event)"
          @rename="(item, title) => emit('rename', item, title)"
          @rename-cancel="emit('rename-cancel', $event)"
        />
        <Transition
          enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
          leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
          :enter-from-class="
            isSongPanel
              ? 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0'
              : '-tw-translate-y-1.5 tw-scale-y-[0.96] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-y-100'
          "
          :leave-to-class="
            isSongPanel
              ? 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0'
              : '-tw-translate-y-1.5 tw-scale-y-[0.96] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-y-100'
          "
        >
          <li v-if="openId === asset.id" class="tw-origin-top tw-py-2">
            <TrackDetailPanel
              ref="detailPanel"
              :asset="asset"
              :queue="queue"
              @close="emit('close-panel')"
              @more="(item, anchor) => emit('more', item, anchor)"
              @action="(action, item) => emit('action', action, item)"
            />
          </li>
        </Transition>
      </template>
    </ul>
  </div>
</template>
