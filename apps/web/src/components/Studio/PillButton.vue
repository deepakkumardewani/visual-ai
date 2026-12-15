<script setup lang="ts">
import { computed, useAttrs } from 'vue';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    /** What the pill sets ("Duration"); prefixes the accessible name so the value has context. */
    name: string;
    /** Current value shown on the pill ("2:00"), or the thing being automated when `auto` ("length"). */
    label: string;
    /** Automatic value: reads "Auto <label>" with "Auto" de-emphasised. */
    auto?: boolean;
    expanded?: boolean;
    /**
     * Blocks opening but keeps the pill focusable so its reason stays reachable (title + aria).
     * Native `disabled` would hide the reason from keyboard and pointer users alike.
     */
    disabledReason?: string;
  }>(),
  { auto: false, expanded: false, disabledReason: undefined },
);

const attrs = useAttrs();

const isDisabled = computed(() => Boolean(props.disabledReason));

/**
 * While disabled, the opener's click/keydown handlers (passed as attrs by Popover) are dropped.
 * A plain function, not a computed: attrs are not reactive, so it must run on every render.
 */
function boundAttrs() {
  if (!isDisabled.value) return attrs;
  const { onClick: _onClick, onKeydown: _onKeydown, ...rest } = attrs;
  return rest;
}

const visibleValue = computed(() => (props.auto ? `Auto ${props.label}` : props.label));
const accessibleLabel = computed(() => `${props.name}: ${visibleValue.value}`);
</script>

<template>
  <button
    type="button"
    v-bind="boundAttrs()"
    data-testid="pill-button"
    aria-haspopup="dialog"
    :aria-expanded="expanded"
    :aria-disabled="isDisabled || undefined"
    :title="disabledReason"
    class="tw-group/pill tw-relative tw-isolate tw-inline-flex tw-h-[2.125rem] tw-min-w-max tw-shrink-0 tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-pl-2.5 tw-pr-3 tw-text-[0.84375rem] tw-font-medium tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-x-0 after:-tw-inset-y-1.5 after:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-expanded:tw-text-ink-primary aria-expanded:tw-ring-accent/50 aria-expanded:before:tw-bg-accent-subtle aria-expanded:before:tw-opacity-100 aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-40 aria-disabled:hover:tw-text-ink aria-disabled:hover:before:tw-opacity-0 aria-disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
    :aria-label="accessibleLabel"
  >
    <span
      v-if="$slots.icon"
      class="tw-inline-grid tw-size-4 tw-shrink-0 tw-place-items-center tw-text-ink-muted"
      aria-hidden="true"
    >
      <slot name="icon" />
    </span>
    <span v-if="auto" class="tw-font-normal tw-text-ink-faint">Auto</span>
    <span class="tw-tabular-nums">{{ label }}</span>
    <svg
      class="tw-size-3.5 tw-shrink-0 tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-aria-expanded/pill:tw-rotate-180 motion-reduce:tw-transition-none"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  </button>
</template>
