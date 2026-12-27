<script setup lang="ts">
/** Draft first, full render later. The whole card is the switch's label, so it is one big target. */
import { useId } from 'vue';

withDefaults(
  defineProps<{
    /** Credits a draft saves against the full render; hidden state is the parent's `v-if`. */
    saving: number;
    /** Resolution the draft renders at. */
    resolution?: string;
  }>(),
  { resolution: '' },
);

const draft = defineModel<boolean>({ required: true });

const hintId = useId();
</script>

<template>
  <label
    class="draft-toggle tw-group/draft tw-relative tw-isolate tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-rounded-2xl tw-bg-surface-1 tw-px-3 tw-py-2.5 tw-ring-1 tw-ring-inset tw-ring-hairline before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 motion-reduce:before:tw-duration-fast"
    data-testid="draft-toggle"
  >
    <input
      v-model="draft"
      type="checkbox"
      role="switch"
      class="tw-peer tw-absolute tw-inset-0 tw-z-10 tw-m-0 tw-size-full tw-cursor-pointer tw-opacity-0"
      aria-label="Try cheap first"
      :aria-describedby="hintId"
    />
    <span
      class="tw-relative tw-h-6 tw-w-10 tw-shrink-0 tw-overflow-hidden tw-rounded-full tw-bg-surface-3 tw-ring-1 tw-ring-inset tw-ring-border tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-active/draft:tw-scale-[0.94] peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-offset-2 peer-focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:group-active/draft:tw-scale-100"
      aria-hidden="true"
    >
      <span
        class="tw-absolute tw-inset-0 tw-bg-accent tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        :class="draft ? 'tw-opacity-100' : 'tw-opacity-0'"
      />
      <span
        data-testid="draft-thumb"
        class="tw-absolute tw-left-[0.1875rem] tw-top-[0.1875rem] tw-size-[1.125rem] tw-rounded-full tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
        :class="draft ? 'tw-translate-x-4 tw-bg-canvas' : 'tw-bg-ink-muted'"
      />
    </span>
    <span :id="hintId" class="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-3">
      <span class="tw-min-w-0 tw-flex-1">
        <span class="tw-block tw-text-sm tw-font-semibold tw-text-ink-primary">
          Try cheap first
        </span>
        <span class="tw-block tw-text-[0.8125rem] tw-leading-normal tw-text-ink-muted">
          A quick {{ resolution }} draft to check motion before the full render
        </span>
      </span>
      <span
        v-if="saving > 0"
        class="tw-shrink-0 tw-whitespace-nowrap tw-text-[0.8125rem] tw-font-semibold tw-tabular-nums tw-text-accent-text"
        data-testid="draft-saving"
      >
        Saves {{ saving }} {{ saving === 1 ? 'credit' : 'credits' }}
      </span>
    </span>
  </label>
</template>
