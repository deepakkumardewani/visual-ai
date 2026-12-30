<script setup lang="ts">
/** Heart toggle: the filled shape and aria-pressed carry the state, never colour alone (M10). */
import { ref } from 'vue';

const props = defineProps<{ title: string; favorite: boolean }>();
const emit = defineEmits<{ toggle: [next: boolean] }>();

const isPopping = ref(false);

function onClick() {
  const next = !props.favorite;
  isPopping.value = next;
  emit('toggle', next);
}
</script>

<template>
  <button
    type="button"
    class="focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
    :aria-label="`Favorite ${title}`"
    :aria-pressed="favorite"
    @click.stop="onClick"
  >
    <svg
      viewBox="0 0 24 24"
      class="tw-size-4"
      :class="{ 'heart-pop': isPopping }"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linejoin="round"
      aria-hidden="true"
      @animationend="isPopping = false"
    >
      <path
        d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z"
        :fill="favorite ? 'currentColor' : 'none'"
      />
    </svg>
  </button>
</template>

<style scoped>
.heart-pop {
  animation: heart-pop var(--tw-duration-base) var(--tw-ease-out-expo);
}

@keyframes heart-pop {
  0% {
    transform: scale(0.7);
  }
  55% {
    transform: scale(1.12);
  }
  100% {
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .heart-pop {
    animation: none;
  }
}
</style>
