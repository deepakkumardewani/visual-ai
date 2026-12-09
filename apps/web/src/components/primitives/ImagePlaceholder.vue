<script setup lang="ts">
import { faImage } from '@fortawesome/free-solid-svg-icons';

withDefaults(defineProps<{ label?: string }>(), {
  label: 'Image unavailable',
});
</script>

<template>
  <div data-testid="image-placeholder" class="image-placeholder" role="img" :aria-label="label">
    <!-- An empty mat in a frame: keeps the tile's footprint so the grid never reflows. -->
    <div class="image-placeholder__mat" aria-hidden="true">
      <font-awesome-icon :icon="faImage" class="image-placeholder__icon" />
      <span class="image-placeholder__label">{{ label }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.image-placeholder {
  position: absolute;
  inset: 0;
  container-type: size;
  background:
    radial-gradient(ellipse at 50% 40%, rgb(var(--tw-surface-3) / 0.55), transparent 70%),
    rgb(var(--tw-surface-2));
}

.image-placeholder__mat {
  position: absolute;
  inset: 0.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border: 1px solid rgb(var(--tw-hairline) / 0.7);
  border-radius: 0.375rem;
  padding: 0.5rem;
  text-align: center;
  color: rgb(var(--tw-ink-faint));
}

.image-placeholder__icon {
  width: 1.25rem;
  height: 1.25rem;
  opacity: 0.8;
}

.image-placeholder__label {
  font-size: 0.75rem;
  line-height: 1.4;
  letter-spacing: 0.02em;
  color: rgb(var(--tw-ink-muted));
}

/* Thumbnails (filmstrip, collection covers): the icon alone reads better than cramped text. */
@container (max-width: 7rem) or (max-height: 5rem) {
  .image-placeholder__mat {
    inset: 0.25rem;
    border-radius: 0.25rem;
  }

  .image-placeholder__icon {
    width: 1rem;
    height: 1rem;
  }

  .image-placeholder__label {
    display: none;
  }
}
</style>
