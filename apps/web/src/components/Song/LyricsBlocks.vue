<script setup lang="ts">
/** The song as an ordered list of blocks: write, reorder by drag or arrow keys, delete, add. */
import { computed, nextTick, ref, useTemplateRef } from 'vue';

import LyricsBlock from '@/components/Song/LyricsBlock.vue';

import { useBlockDrag } from '@/composables/useBlockDrag';
import { useBlockMotion } from '@/composables/useBlockMotion';
import type { LyricsSectionsEditor, LyricsSectionType } from '@/composables/useLyricsSections';

const props = withDefaults(
  defineProps<{
    editor: LyricsSectionsEditor;
    activeId?: string;
    page?: boolean;
  }>(),
  { activeId: undefined, page: false },
);

const emit = defineEmits<{ caret: [id: string, offset: number] }>();

const list = useTemplateRef<HTMLElement>('list');
const announcement = ref('');
const { animateChange } = useBlockMotion(list);

const sections = computed(() => props.editor.sections.value);
/** Only the opening block can be untagged, and it always stays first. */
const isUntagged = (index: number) => index === 0 && !props.editor.isTagged(sections.value[0].id);
const firstMovable = computed(() => (isUntagged(0) ? 1 : 0));

const repeatedLabels = computed(() => {
  const labels = sections.value.map(({ label }) => label);
  return new Set(labels.filter((label, index) => labels.indexOf(label) !== index));
});

function blockElement(id: string) {
  const blocks = list.value?.querySelectorAll<HTMLElement>('[data-block-id]') ?? [];
  return Array.from(blocks).find((el) => el.dataset.blockId === id);
}

/** Puts the caret in a part, at its end unless told otherwise, ready to keep writing. */
function focusSection(id: string, caret = Infinity) {
  const input = blockElement(id)?.querySelector('textarea');
  if (!input) return;
  input.focus({ preventScroll: true });
  const offset = Math.min(caret, input.value.length);
  input.setSelectionRange(offset, offset);
  input.scrollIntoView({ block: 'nearest' });
  emit('caret', id, offset);
}

async function move(id: string, offset: number, release?: () => void) {
  await animateChange(() => {
    release?.();
    props.editor.move(id, offset);
  });
  // Moving the node drops its focus; keyboard users keep hold of the block.
  blockElement(id)?.querySelector<HTMLElement>('[data-lyrics-grip]')?.focus();
  const index = sections.value.findIndex((section) => section.id === id);
  if (index === -1) return;
  announcement.value = `${sections.value[index].label} is now part ${index + 1} of ${sections.value.length}`;
}

const { draggingId, dropIndex, start } = useBlockDrag({
  list,
  firstMovable: () => firstMovable.value,
  onDrop: (id, offset, release) => void move(id, offset, release),
});

async function remove(id: string) {
  const index = sections.value.findIndex((section) => section.id === id);
  announcement.value = `${sections.value[index]?.label ?? 'Part'} deleted`;
  await animateChange(() => props.editor.remove(id));
  const neighbour = sections.value[Math.min(index, sections.value.length - 1)];
  if (neighbour) focusSection(neighbour.id);
}

async function add(type: LyricsSectionType) {
  let id = '';
  await animateChange(() => {
    id = props.editor.add(type);
  });
  focusSection(id);
}

/** Pasted tag lines become parts at once; the caret stays where the pasted text ended. */
async function onPasted(id: string, caret: number) {
  const { offsetOf, resplit } = props.editor;
  const position = offsetOf(id) + caret;
  if (!resplit()) return;
  await nextTick();
  const target = sections.value.findLast((section) => offsetOf(section.id) <= position);
  if (target) focusSection(target.id, position - offsetOf(target.id));
}

/** Where the dragged part would land, as a line above or below the block there. */
function dropEdgeClass(index: number): string {
  if (dropIndex.value !== index) return '';
  const from = sections.value.findIndex(({ id }) => id === draggingId.value);
  return from < index ? 'tw-bottom-0' : 'tw-top-0';
}

defineExpose({ add, focusSection });
</script>

<template>
  <!-- Positioned, so the off-screen status line below stays inside the scroll area. -->
  <div class="tw-relative">
    <ol ref="list" class="tw-m-0 tw-list-none tw-p-0" data-testid="lyrics-blocks">
      <li v-for="(section, index) in sections" :key="section.id" class="tw-relative">
        <span
          v-if="dropEdgeClass(index)"
          class="tw-absolute tw-inset-x-0 tw-h-0.5 tw-rounded-full tw-bg-accent"
          :class="dropEdgeClass(index)"
          aria-hidden="true"
        />
        <LyricsBlock
          :section="section"
          :position="index + 1"
          :total="sections.length"
          :is-repeated="repeatedLabels.has(section.label)"
          :active="section.id === activeId && sections.length > 1"
          :movable="!isUntagged(index)"
          :dragging="section.id === draggingId"
          :page="page"
          @update="editor.setBody(section.id, $event)"
          @caret="emit('caret', section.id, $event)"
          @move="move(section.id, $event)"
          @grab="start($event, section.id)"
          @remove="remove(section.id)"
          @leave="editor.resplit()"
          @pasted="onPasted(section.id, $event)"
        />
      </li>
    </ol>
    <p class="tw-sr-only" role="status">{{ announcement }}</p>
  </div>
</template>
