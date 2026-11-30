<script setup lang="ts">
import { ADMIN_FEEDBACK_ROUTE, ADMIN_FLAGS_ROUTE } from '@/router/adminGuard';

defineProps<{ title: string }>();

const ADMIN_SECTIONS = [
  { name: ADMIN_FEEDBACK_ROUTE, label: 'Feedback' },
  { name: ADMIN_FLAGS_ROUTE, label: 'Flags' },
] as const;
</script>

<template>
  <header class="tw-flex tw-flex-col tw-gap-4">
    <nav aria-label="Admin sections">
      <ul class="tw-m-0 tw-flex tw-list-none tw-gap-1 tw-p-0">
        <li v-for="section in ADMIN_SECTIONS" :key="section.name">
          <router-link :to="{ name: section.name }" class="admin-nav-link" active-class="is-active">
            {{ section.label }}
          </router-link>
        </li>
      </ul>
    </nav>
    <div class="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-x-6 tw-gap-y-2">
      <h1 class="tw-m-0 tw-font-display tw-text-3xl tw-text-ink-primary">{{ title }}</h1>
      <slot />
    </div>
  </header>
</template>

<style scoped lang="scss">
.admin-nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 0.75rem;
  border-radius: 9999px;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  transition: color 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  &.is-active {
    color: rgb(var(--tw-ink-primary));
    background: rgb(var(--tw-surface-2));
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
