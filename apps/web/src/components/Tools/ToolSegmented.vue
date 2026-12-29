<script setup lang="ts" generic="T extends string">
/**
 * A two or three way switch; the thumb slides to the choice. One tab stop, arrow keys move it.
 * `floating` is the version that sits on a picture: canvas surface, and the chosen side fades in.
 */
import { computed, nextTick, ref } from 'vue';

const props = defineProps<{
  label: string;
  options: readonly { value: T; label: string }[];
  disabled?: boolean;
  floating?: boolean;
}>();

defineSlots<{ icon?: (props: { value: T }) => unknown }>();

const value = defineModel<T>({ required: true });
const root = ref<HTMLElement | null>(null);
const index = computed(() => props.options.findIndex((option) => option.value === value.value));

const KEY_STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

async function onKeydown(event: KeyboardEvent) {
  const step = KEY_STEP[event.key];
  if (!step || props.disabled) return;
  event.preventDefault();
  const { length } = props.options;
  value.value = props.options[(index.value + step + length) % length].value;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
}
</script>

<template>
  <div
    ref="root"
    role="radiogroup"
    :aria-label="label"
    class="tw-relative tw-isolate tw-inline-grid tw-auto-cols-fr tw-grid-flow-col tw-rounded-full tw-p-1"
    :class="
      floating
        ? 'tw-bg-canvas tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline'
        : 'tw-bg-surface-2'
    "
    @keydown="onKeydown"
  >
    <span
      v-if="!floating"
      class="tw-absolute tw-inset-y-1 tw-left-1 -tw-z-10 tw-rounded-full tw-bg-canvas tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :style="{
        width: `calc((100% - 0.5rem) / ${options.length})`,
        transform: `translateX(${Math.max(0, index) * 100}%)`,
      }"
      aria-hidden="true"
    />
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="value === option.value"
      :tabindex="value === option.value ? 0 : -1"
      :disabled="disabled"
      :data-testid="`tool-view-${option.value}`"
      class="tw-relative tw-inline-flex tw-h-9 tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3.5 tw-text-[0.84375rem] tw-font-medium tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:hover:tw-text-ink-primary enabled:active:tw-scale-[0.96] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-checked:tw-text-ink-primary max-lg:tw-h-11 motion-reduce:tw-transition-none motion-reduce:enabled:active:tw-scale-100"
      @click="value = option.value"
    >
      <span
        v-if="floating"
        class="tw-absolute tw-inset-0 -tw-z-10 tw-rounded-full tw-bg-surface-2 tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-150"
        :class="value === option.value ? 'tw-opacity-100' : 'tw-opacity-0'"
        aria-hidden="true"
      />
      <slot name="icon" :value="option.value" />
      {{ option.label }}
    </button>
  </div>
</template>
