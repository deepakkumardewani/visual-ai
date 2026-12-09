<script setup lang="ts">
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { computed } from 'vue';

import { getAuthorAvatarColor, getAuthorInitials } from '@/utils/authorAvatarColor';

const props = withDefaults(
  defineProps<{
    name: string | null | undefined;
    /** Stable id for the swatch; falls back to the name so one author keeps one colour. */
    seed?: string | null;
    size?: 'sm' | 'md';
  }>(),
  { seed: null, size: 'md' },
);

const initials = computed(() => getAuthorInitials(props.name));
const color = computed(() => getAuthorAvatarColor(props.seed || props.name || ''));
</script>

<template>
  <!-- Decorative: the author's name always sits beside it as text. -->
  <span
    data-testid="author-avatar"
    class="author-avatar"
    :class="`author-avatar--${size}`"
    :style="{ backgroundColor: color }"
    aria-hidden="true"
  >
    <template v-if="initials">{{ initials }}</template>
    <font-awesome-icon v-else :icon="faUser" class="author-avatar__icon" />
  </span>
</template>

<style scoped lang="scss">
.author-avatar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  font-weight: 600;
  line-height: 1;
  color: rgb(var(--tw-canvas));
  box-shadow: 0 0 0 1px rgb(var(--tw-hairline) / 0.4);
}

.author-avatar--sm {
  width: 1.5rem;
  height: 1.5rem;
  font-size: 0.6875rem;
}

.author-avatar--md {
  width: 2.25rem;
  height: 2.25rem;
  font-size: 0.75rem;
}

.author-avatar__icon {
  width: 45%;
  height: 45%;
}
</style>
