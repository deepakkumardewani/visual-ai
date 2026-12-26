<script setup lang="ts">
/**
 * Play and seek for the track open in the editor. The slider is also how the keyboard places the
 * playhead that `[` and `]` read; the bottom player's own is out of reach behind the dialog.
 */
import { computed } from 'vue';

import { usePlayerStore } from '@/stores/player';

import AudioPlayer from '@/components/Audio/AudioPlayer.vue';
import PlayButton from '@/components/Audio/PlayButton.vue';

defineProps<{ title: string }>();

const player = usePlayerStore();
const isPlaying = computed(() => player.status === 'playing');
</script>

<template>
  <div class="tw-flex tw-items-center tw-gap-3" data-testid="editor-transport">
    <PlayButton :playing="isPlaying" :label="`Play ${title}`" @toggle="player.toggle()" />
    <AudioPlayer class="tw-min-w-0 tw-flex-1" :title="title" />
  </div>
</template>
