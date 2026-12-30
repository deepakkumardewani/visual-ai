<script setup lang="ts">
/**
 * Inline title editor: Enter or blur saves, Esc cancels. An empty or too long title is refused
 * here with a message, so nothing invalid is ever sent. The host owns saving and the rollback.
 */
import { MEDIA_TITLE_MAX } from '@visual-ai/shared';
import { computed, onMounted, ref, useId } from 'vue';

const props = defineProps<{ title: string }>();
const emit = defineEmits<{ save: [title: string]; cancel: [] }>();

const input = ref<HTMLInputElement | null>(null);
const draft = ref(props.title);
const wasRejected = ref(false);
const helpId = useId();
/** Leaving the field removes it, which blurs it: without this Enter saves twice and Esc saves. */
let isSettled = false;

const trimmed = computed(() => draft.value.trim());
const problem = computed(() => {
  if (!trimmed.value) return "Title can't be empty";
  if (trimmed.value.length > MEDIA_TITLE_MAX) return `Keep it to ${MEDIA_TITLE_MAX} characters`;
  return '';
});
/** Too long shows while typing; empty only once a save was tried, as clearing first is normal. */
const isErrorShown = computed(
  () => problem.value !== '' && (wasRejected.value || trimmed.value.length > MEDIA_TITLE_MAX),
);

function submit() {
  if (isSettled) return;
  if (problem.value) {
    wasRejected.value = true;
    return;
  }
  isSettled = true;
  if (trimmed.value === props.title) emit('cancel');
  else emit('save', trimmed.value);
}

function cancel() {
  isSettled = true;
  emit('cancel');
}

function onEnter(event: KeyboardEvent) {
  // Enter that confirms an IME candidate is not a save.
  if (!event.isComposing) submit();
}

onMounted(() => {
  input.value?.focus();
  input.value?.select();
});
</script>

<template>
  <div
    class="rename tw-relative tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5"
    data-testid="inline-rename"
    @click.stop
    @dblclick.stop
    @pointerdown.stop
  >
    <input
      ref="input"
      v-model="draft"
      type="text"
      autocomplete="off"
      enterkeyhint="done"
      :aria-label="`Rename ${title}`"
      :aria-invalid="isErrorShown"
      :aria-describedby="helpId"
      data-testid="inline-rename-input"
      class="tw-h-[2.125rem] tw-w-full tw-min-w-0 tw-rounded-[0.5625rem] tw-border-0 tw-bg-canvas tw-px-2.5 tw-text-base tw-font-semibold tw-text-ink-primary tw-ring-2 tw-ring-inset tw-ring-accent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-1 focus-visible:tw-outline-accent/40 md:tw-text-[0.9375rem]"
      @keydown.enter.prevent.stop="onEnter"
      @keydown.esc.prevent.stop="cancel"
      @blur="submit"
    />
    <p
      v-if="isErrorShown"
      :id="helpId"
      role="alert"
      class="rename-error tw-m-0 tw-flex tw-items-center tw-gap-1.5 tw-text-xs md:tw-truncate tw-text-accent-text"
      data-testid="inline-rename-error"
    >
      <svg
        class="tw-size-3.5 tw-flex-none"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4.5M12 15.8v.1" />
      </svg>
      <span class="tw-min-w-0">
        {{ problem }}
        <span v-if="trimmed" class="tw-whitespace-nowrap tw-tabular-nums"
          >· {{ trimmed.length }}</span
        >
      </span>
    </p>
    <p v-else :id="helpId" class="tw-m-0 tw-text-xs tw-text-ink-muted md:tw-truncate">
      <b class="tw-font-semibold tw-text-ink-primary">Enter</b> to save ·
      <b class="tw-font-semibold tw-text-ink-primary">Esc</b> to cancel ·
      <span class="tw-tabular-nums">{{ trimmed.length }} / {{ MEDIA_TITLE_MAX }}</span>
    </p>
  </div>
</template>

<style scoped>
.rename {
  animation: rename-in var(--tw-duration-fast) var(--tw-ease-out-expo) both;
}

.rename-error {
  animation: rename-error-in var(--tw-duration-fast) var(--tw-ease-out-expo) both;
}

@keyframes rename-in {
  from {
    opacity: 0;
  }
}

@keyframes rename-error-in {
  from {
    opacity: 0;
    transform: translateY(-0.25rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rename {
    animation: none;
  }

  .rename-error {
    animation: rename-in 150ms linear both;
  }
}
</style>
