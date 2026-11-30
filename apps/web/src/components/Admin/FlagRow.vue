<script setup lang="ts">
import type { AdminFlagDto } from '@visual-ai/shared';
import { computed } from 'vue';

import FlagSwitch from '@/components/Admin/FlagSwitch.vue';
import { STALE_FLAG_HINT, formatAbsoluteTime, formatRelativeTime } from '@/utils/adminFlagsUi';
import { FEEDBACK_ERROR_TEXT_CLASS } from '@/utils/feedbackUi';

const props = defineProps<{
  flag: AdminFlagDto;
  pending: boolean;
  error: string;
  /** The signed-in admin, so their own changes read "you" instead of an id. */
  currentUserId: string | null;
  /** Epoch ms the relative times are measured against. */
  now: number;
}>();

const emit = defineEmits<{ toggle: [key: string] }>();

const ids = computed(() => {
  const base = `flag-${props.flag.key}`;
  return { label: `${base}-label`, description: `${base}-description`, error: `${base}-error` };
});

const relative = computed(() => formatRelativeTime(props.flag.updatedAt, props.now));

/** The row shows only the relative time; who and exactly when live in the tooltip. */
const metaTitle = computed(() => {
  const { updatedAt, updatedBy } = props.flag;
  if (!updatedAt) return '';
  const absolute = formatAbsoluteTime(updatedAt);
  if (!updatedBy) return `Seeded ${absolute} · default value`;
  const who = updatedBy === props.currentUserId ? `you (${updatedBy})` : updatedBy;
  return `Changed ${absolute} by ${who}`;
});

const describedBy = computed(() =>
  [ids.value.description, props.error ? ids.value.error : ''].filter(Boolean).join(' '),
);
</script>

<template>
  <li
    class="tw-flex tw-items-center tw-gap-3 tw-px-4 tw-py-2.5 tw-transition-colors tw-duration-fast hover:tw-bg-surface-2/50 motion-reduce:tw-transition-none sm:tw-gap-4 sm:tw-px-5"
    :data-testid="`flag-row-${flag.key}`"
  >
    <div class="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-0.5">
      <div
        class="tw-flex tw-min-w-0 tw-flex-col tw-gap-x-3 tw-gap-y-0.5 sm:tw-flex-row sm:tw-items-baseline"
      >
        <span
          :id="ids.label"
          class="tw-truncate tw-text-sm tw-font-medium"
          :class="flag.stale ? 'tw-text-ink-muted' : 'tw-text-ink-primary'"
        >
          {{ flag.label }}
        </span>
        <router-link
          v-if="flag.path"
          :to="flag.path"
          :title="flag.path"
          class="flag-path tw-truncate tw-font-mono tw-text-xs tw-text-ink-muted"
        >
          {{ flag.path }}
        </router-link>
        <code v-else class="tw-truncate tw-text-xs tw-text-ink-faint">{{ flag.key }}</code>
      </div>
      <p
        :id="ids.description"
        :class="flag.stale ? 'tw-m-0 tw-text-xs tw-text-ink-faint' : 'tw-sr-only'"
      >
        {{ flag.stale ? STALE_FLAG_HINT : flag.description }}
      </p>
      <!-- The toast announces the failure; this copy stays for whoever looks back at the row. -->
      <p
        v-if="error"
        :id="ids.error"
        data-testid="flag-error"
        class="tw-m-0 tw-text-xs"
        :class="FEEDBACK_ERROR_TEXT_CLASS"
      >
        {{ error }}
      </p>
    </div>

    <p
      class="tw-m-0 tw-shrink-0 tw-whitespace-nowrap tw-text-xs tw-tabular-nums tw-text-ink-faint"
      data-testid="flag-meta"
    >
      <time v-if="flag.updatedAt" :datetime="flag.updatedAt" :title="metaTitle">
        {{ relative }}
      </time>
      <template v-else>Never changed</template>
    </p>

    <FlagSwitch
      :checked="flag.enabled"
      :pending="pending"
      :disabled="flag.stale"
      :labelled-by="ids.label"
      :described-by="describedBy"
      :testid="`flag-switch-${flag.key}`"
      @toggle="emit('toggle', flag.key)"
    />
  </li>
</template>

<style scoped lang="scss">
.flag-path {
  text-decoration: none;
  text-underline-offset: 2px;
  transition: color 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    color: rgb(var(--tw-ink-primary));
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
    border-radius: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
