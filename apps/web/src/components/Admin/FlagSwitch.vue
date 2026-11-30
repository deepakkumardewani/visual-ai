<script setup lang="ts">
const props = defineProps<{
  checked: boolean;
  /** A save is in flight: stays focusable (aria-disabled) so focus is not lost mid-toggle. */
  pending: boolean;
  disabled: boolean;
  labelledBy: string;
  describedBy: string;
  testid: string;
}>();

const emit = defineEmits<{ toggle: [] }>();

function onClick() {
  if (props.pending || props.disabled) return;
  emit('toggle');
}
</script>

<template>
  <button
    type="button"
    role="switch"
    class="flag-switch"
    :aria-checked="checked"
    :aria-labelledby="labelledBy"
    :aria-describedby="describedBy || undefined"
    :aria-disabled="pending || undefined"
    :aria-busy="pending || undefined"
    :disabled="disabled"
    :data-testid="testid"
    @click="onClick"
  >
    <span class="flag-switch__state" aria-hidden="true">{{ checked ? 'On' : 'Off' }}</span>
    <span class="flag-switch__track" :class="{ 'is-on': checked, 'is-pending': pending }">
      <span class="flag-switch__thumb" />
    </span>
  </button>
</template>

<style scoped lang="scss">
$ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);

.flag-switch {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.625rem;
  min-width: 44px;
  min-height: 44px;
  padding: 0 0.25rem;
  border-radius: 9999px;
  background: transparent;
  color: rgb(var(--tw-ink-muted));
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  &[aria-disabled='true'] {
    cursor: progress;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  &[aria-checked='true'] {
    color: rgb(var(--tw-ink-primary));
  }

  &:active:not(:disabled) .flag-switch__thumb {
    transform: translateX(var(--thumb-x, 0)) scale(0.92);
  }
}

.flag-switch__state {
  min-width: 1.75rem;
  font-size: 0.8125rem;
  font-weight: 600;
  text-align: right;
}

.flag-switch__track {
  position: relative;
  display: inline-block;
  width: 2.75rem;
  height: 1.5rem;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 9999px;
  background: rgb(var(--tw-surface-3));
  transition:
    background-color 300ms $ease-out-expo,
    border-color 300ms $ease-out-expo,
    opacity 300ms $ease-out-expo;

  &.is-on {
    --thumb-x: 1.25rem;

    border-color: rgb(var(--tw-accent));
    background: rgb(var(--tw-accent));
  }

  &.is-pending {
    opacity: 0.7;
  }
}

.flag-switch__thumb {
  position: absolute;
  top: 0.125rem;
  left: 0.125rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  background: rgb(var(--tw-ink-primary));
  transform: translateX(var(--thumb-x, 0));
  transition:
    transform 300ms $ease-out-expo,
    background-color 300ms $ease-out-expo;

  .is-on & {
    background: rgb(var(--tw-canvas));
  }
}

@media (prefers-reduced-motion: reduce) {
  .flag-switch__track,
  .flag-switch__thumb {
    transition: none;
  }

  .flag-switch:active:not(:disabled) .flag-switch__thumb {
    transform: translateX(var(--thumb-x, 0));
  }
}
</style>
