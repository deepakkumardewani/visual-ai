<script setup lang="ts">
import { MEDIA_SHORTCUTS, SHORTCUT_GROUPS } from '@visual-ai/shared';
import { computed } from 'vue';

import AppModal from '@/components/AppModal.vue';

import { shortcutsHelpOpen } from '@/composables/useGlobalShortcuts';
import { describeKeyParts, formatKeyParts, isApplePlatform } from '@/utils/shortcutKeys';

const TITLE_ID = 'shortcuts-title';

// Resolved once per mount: the platform cannot change while the page is open.
const apple = isApplePlatform();

const sections = computed(() =>
  SHORTCUT_GROUPS.map((group) => ({
    group,
    rows: MEDIA_SHORTCUTS.filter((shortcut) => shortcut.group === group).map((shortcut) => ({
      id: shortcut.id,
      description: shortcut.description,
      parts: formatKeyParts(shortcut.keys, apple),
      spoken: describeKeyParts(shortcut.keys, apple),
    })),
  })).filter((section) => section.rows.length > 0),
);
</script>

<template>
  <AppModal
    :open="shortcutsHelpOpen"
    max-width="28rem"
    :labelled-by="TITLE_ID"
    trap-focus
    @close="shortcutsHelpOpen = false"
  >
    <div data-testid="shortcuts-popover" class="shortcuts tw-p-5 sm:tw-p-6">
      <h2 :id="TITLE_ID" class="tw-m-0 tw-text-lg tw-font-semibold tw-text-ink-primary">
        Keyboard shortcuts
      </h2>
      <p class="tw-m-0 tw-mt-1 tw-text-sm tw-text-ink-muted">
        Move faster in the studio without leaving the keys.
      </p>

      <section
        v-for="section in sections"
        :key="section.group"
        class="shortcuts__group"
        :aria-labelledby="`shortcuts-group-${section.group}`"
      >
        <h3
          :id="`shortcuts-group-${section.group}`"
          class="tw-m-0 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
        >
          {{ section.group }}
        </h3>
        <dl class="shortcuts__list">
          <div v-for="row in section.rows" :key="row.id" class="shortcuts__row">
            <dt>{{ row.description }}</dt>
            <dd :aria-label="row.spoken">
              <kbd v-for="(part, index) in row.parts" :key="index" class="shortcuts__key">{{
                part
              }}</kbd>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  </AppModal>
</template>

<style scoped lang="scss">
.shortcuts__group {
  margin-top: 1.25rem;
}

.shortcuts__list {
  margin: 0.375rem 0 0;
  display: grid;
}

.shortcuts__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.5rem;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink-primary));

  & + & {
    border-top: 1px solid rgb(var(--tw-border) / 0.5);
  }

  dt {
    min-width: 0;
  }

  dd {
    margin: 0;
    display: flex;
    flex-shrink: 0;
    gap: 0.25rem;
  }
}

.shortcuts__key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.75rem;
  height: 1.75rem;
  padding: 0 0.5rem;
  border: 1px solid rgb(var(--tw-border));
  border-bottom-width: 2px;
  border-radius: 0.375rem;
  background: rgb(var(--tw-surface-2));
  font-family: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1;
  color: rgb(var(--tw-ink-primary));
  white-space: nowrap;
}
</style>
