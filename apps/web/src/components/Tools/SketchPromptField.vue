<script setup lang="ts">
/** One line for what the sketch should become. Enter generates. */
const prompt = defineModel<string>({ required: true });
defineProps<{ describedBy?: string }>();
defineEmits<{ submit: [] }>();
</script>

<template>
  <div class="tw-relative tw-min-w-0 tw-flex-1">
    <svg
      viewBox="0 0 24 24"
      class="tw-pointer-events-none tw-absolute tw-left-4 tw-top-1/2 tw-size-[1.125rem] -tw-translate-y-1/2 tw-text-ink-primary"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M10 4l1.7 4.8L16.5 10.5l-4.8 1.7L10 17l-1.7-4.8L3.5 10.5l4.8-1.7z" />
      <path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" />
    </svg>
    <input
      v-model="prompt"
      type="text"
      autocomplete="off"
      enterkeyhint="go"
      placeholder="Describe what it should become…"
      aria-label="Describe the picture"
      :aria-describedby="describedBy"
      data-testid="sketch-prompt"
      class="tw-h-11 tw-w-full tw-rounded-full tw-border-0 tw-bg-transparent tw-pl-11 tw-pr-3 tw-text-base tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
      @keydown.enter.prevent="!$event.isComposing && $emit('submit')"
    />
  </div>
</template>
