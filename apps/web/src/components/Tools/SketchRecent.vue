<script setup lang="ts">
/** Recent images beside the stage: what was sketched in this session first, then the rest. */
import type { MediaAssetDto } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import LibraryView from '@/components/Library/LibraryView.vue';

import { toSketchAsset } from '@/composables/useSketchRun';
import { useHistoryStore } from '@/stores/history';

import { stripSketchGuidance } from './sketchStrength';
import ToolOutputGrid from './ToolOutputGrid.vue';

defineProps<{ selectedId?: string; newId?: string }>();
const emit = defineEmits<{
  open: [asset: MediaAssetDto];
  reuse: [asset: MediaAssetDto];
  deleted: [asset: MediaAssetDto];
}>();

const { sketchSessionResults } = storeToRefs(useHistoryStore());
const sessionIds = computed(
  () => new Set(sketchSessionResults.value.map((item) => toSketchAsset(item).id)),
);

/** Split from the live list, so a deleted sketch leaves both groups. */
function groupsOf(assets: MediaAssetDto[]) {
  const named = assets.map((asset) => {
    const prompt = stripSketchGuidance(asset.prompt ?? '');
    return prompt === asset.prompt ? asset : { ...asset, prompt, title: prompt };
  });
  const session = named.filter(({ id }) => sessionIds.value.has(id));
  const earlier = named.filter(({ id }) => !sessionIds.value.has(id));
  return [
    { id: 'session', heading: 'This session', assets: session },
    // With nothing sketched yet, one list needs no heading.
    { id: 'earlier', heading: session.length ? 'Earlier' : '', assets: earlier },
  ].filter((group) => group.assets.length > 0);
}

function reuse(asset: MediaAssetDto) {
  emit('reuse', { ...asset, prompt: stripSketchGuidance(asset.prompt ?? '') });
}
</script>

<template>
  <LibraryView
    preset="image"
    title="Recent images"
    compact
    hide-type-tabs
    hide-controls
    reuse-studio="Sketch"
    data-testid="sketch-recent"
    @open="emit('open', $event)"
    @reuse="reuse"
    @deleted="emit('deleted', $event)"
  >
    <template #empty>
      <p class="tw-m-0 tw-max-w-[34ch] tw-text-sm tw-text-ink-muted">
        Your finished sketches will show up here.
      </p>
    </template>
    <template #visuals="{ assets, openMenu }">
      <section v-for="group in groupsOf(assets)" :key="group.id" class="tw-mb-5">
        <h3
          v-if="group.heading"
          class="tw-m-0 tw-mb-2 tw-text-[0.71875rem] tw-font-semibold tw-uppercase tw-tracking-[0.14em] tw-text-ink-muted"
        >
          {{ group.heading }}
        </h3>
        <ToolOutputGrid
          :assets="group.assets"
          :selected-id="selectedId"
          :new-id="newId"
          @open="emit('open', $event)"
          @more="openMenu"
        />
      </section>
    </template>
  </LibraryView>
</template>
