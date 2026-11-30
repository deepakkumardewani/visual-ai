<script setup lang="ts">
import { useNow } from '@vueuse/core';
import { computed, onMounted } from 'vue';
import { useAuth } from 'vue-clerk';

import AdminHeader from '@/components/Admin/AdminHeader.vue';
import FlagRow from '@/components/Admin/FlagRow.vue';
import { useAdminFlags } from '@/composables/useAdminFlags';
import { usePageSeo } from '@/composables/usePageSeo';
import { groupFlagsForDisplay } from '@/utils/adminFlagsUi';

const SKELETON_ROW_COUNT = 6;
/** Relative "5 minutes ago" labels refresh at this pace; finer would be noise. */
const RELATIVE_TIME_TICK_MS = 60_000;

usePageSeo({
  title: 'Feature flags – Visual AI',
  description: 'Admin switches for unreleased surfaces.',
  path: '/admin/flags',
  robots: 'noindex,nofollow',
});

const { userId } = useAuth();
const now = useNow({ interval: RELATIVE_TIME_TICK_MS });
const admin = useAdminFlags();
const { flags, state, pendingKeys, rowErrors, changedSinceLoad } = admin;

const sections = computed(() => groupFlagsForDisplay(flags.value));

/** Stale rows cannot be toggled, so only registry flags count toward "live". */
const registryFlags = computed(() => flags.value.filter((flag) => !flag.stale));
const liveCount = computed(() => registryFlags.value.filter((flag) => flag.enabled).length);

const summary = computed(() =>
  state.value === 'ready' && registryFlags.value.length
    ? `${liveCount.value} of ${registryFlags.value.length} live`
    : '',
);

function reloadPage() {
  window.location.reload();
}

onMounted(admin.load);
</script>

<template>
  <main
    class="tw-mx-auto tw-flex tw-w-full tw-max-w-3xl tw-flex-col tw-gap-6 tw-px-4 tw-py-8 sm:tw-px-6"
  >
    <div class="tw-flex tw-flex-col tw-gap-2">
      <AdminHeader title="Feature flags">
        <p
          v-if="summary"
          class="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-text-sm tw-tabular-nums tw-text-ink-primary"
        >
          <span
            class="tw-h-2 tw-w-2 tw-rounded-full"
            :class="liveCount ? 'tw-bg-accent' : 'tw-bg-ink-faint'"
            aria-hidden="true"
          />
          <span data-testid="flags-summary">{{ summary }}</span>
        </p>
      </AdminHeader>
      <p class="tw-m-0 tw-text-sm tw-text-ink-muted">
        Surfaces stay hidden for everyone, you included, until switched on here.
      </p>
    </div>

    <div aria-live="polite">
      <div
        v-if="changedSinceLoad"
        class="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-card tw-border tw-border-accent/40 tw-bg-accent-subtle tw-px-4 tw-py-2"
        data-testid="flags-reload-hint"
      >
        <p class="tw-m-0 tw-text-sm tw-text-ink-primary">
          Saved. Changes take effect on the next page load.
        </p>
        <button type="button" class="admin-btn" @click="reloadPage">Reload now</button>
      </div>
    </div>

    <div
      v-if="state === 'error' || state === 'rate-limited'"
      role="alert"
      class="tw-flex tw-flex-col tw-items-start tw-gap-3 tw-rounded-card tw-border tw-border-border tw-bg-surface-1 tw-p-5"
    >
      <p class="tw-m-0 tw-text-sm tw-text-ink-primary">
        {{
          state === 'rate-limited'
            ? 'Too many requests. Wait a few minutes, then reload the list.'
            : 'Could not load feature flags.'
        }}
      </p>
      <button type="button" class="admin-btn" @click="admin.load">Try again</button>
    </div>

    <div
      v-else-if="state === 'loading'"
      class="tw-flex tw-flex-col tw-gap-2"
      aria-busy="true"
      aria-label="Loading feature flags"
      data-testid="flags-loading"
    >
      <div
        v-for="n in SKELETON_ROW_COUNT"
        :key="n"
        class="tw-h-12 tw-animate-pulse tw-rounded-card tw-bg-surface-2 motion-reduce:tw-animate-none"
      />
    </div>

    <div
      v-else-if="!flags.length"
      class="tw-flex tw-flex-col tw-items-start tw-gap-2 tw-rounded-card tw-border tw-border-dashed tw-border-border tw-p-8"
      data-testid="flags-empty"
    >
      <p class="tw-m-0 tw-text-base tw-text-ink-primary">No flags yet.</p>
      <p class="tw-m-0 tw-max-w-prose tw-text-sm tw-text-ink-muted">
        The API seeds every registry flag as off when it boots. Add entries to
        <code class="tw-text-xs">FEATURE_FLAGS</code> in the shared package, then restart the API.
      </p>
    </div>

    <div v-else class="tw-flex tw-flex-col tw-gap-6">
      <section
        v-for="section in sections"
        :key="section.id"
        class="tw-flex tw-flex-col tw-gap-2"
        :aria-labelledby="`flag-section-${section.id}`"
        :data-testid="`flag-section-${section.id}`"
      >
        <h2
          :id="`flag-section-${section.id}`"
          class="tw-m-0 tw-flex tw-items-baseline tw-gap-2 tw-px-1 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-ink-muted"
        >
          {{ section.title }}
          <span class="tw-font-normal tw-tabular-nums tw-text-ink-faint">
            {{ section.flags.length }}
          </span>
        </h2>
        <ul
          class="tw-m-0 tw-list-none tw-divide-y tw-divide-border tw-overflow-hidden tw-rounded-card tw-border tw-border-border tw-bg-surface-1 tw-p-0"
        >
          <FlagRow
            v-for="flag in section.flags"
            :key="flag.key"
            :flag="flag"
            :pending="pendingKeys.has(flag.key)"
            :error="rowErrors[flag.key] ?? ''"
            :current-user-id="userId ?? null"
            :now="now.getTime()"
            @toggle="admin.toggle"
          />
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '../components/Admin/admin-button' as admin;

.admin-btn {
  @include admin.admin-btn;
}
</style>
