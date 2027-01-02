<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import ChevronCaret from '@/components/primitives/ChevronCaret.vue';

import { useEscapeToClose } from '@/composables/useEscapeToClose';
import { useFlagsStore } from '@/stores/flags';

import {
  tabFromRouteName,
  navGroupsWithSoon,
  type NavMenuGroupDef,
  type NavMenuItem,
} from '@/utils/dashboardRoutes';
import { PRESS_CONTROL, PRESS_ROW } from '@/utils/pressFeedback';

const flagsStore = useFlagsStore();
const route = useRoute();
const router = useRouter();

/** One group open at a time keeps the sticky mobile header short. */
const openGroupId = ref<NavMenuGroupDef['id'] | null>(null);

const activeTab = computed(() => tabFromRouteName(route.name, route.params));
const navGroups = computed(() => navGroupsWithSoon(flagsStore.isEnabled));
const openGroup = computed(() => navGroups.value.find((group) => group.id === openGroupId.value));

const triggerId = (id: NavMenuGroupDef['id']) => `nav-accordion-trigger-${id}`;
const panelId = (group: NavMenuGroupDef) => `nav-accordion-panel-${group.id}`;

function toggle(group: NavMenuGroupDef) {
  openGroupId.value = openGroupId.value === group.id ? null : group.id;
}

function closeAndRestoreFocus() {
  const id = openGroupId.value;
  openGroupId.value = null;
  if (id) document.getElementById(triggerId(id))?.focus();
}

useEscapeToClose(
  computed(() => openGroupId.value !== null),
  closeAndRestoreFocus,
);

function navigate(item: NavMenuItem) {
  openGroupId.value = null;
  void router.push({ name: item.routeName });
}
</script>

<template>
  <div v-if="navGroups.length > 0" data-testid="nav-mobile-accordion" class="tw-mt-2">
    <div class="tw-flex tw-gap-2">
      <button
        v-for="group in navGroups"
        :id="triggerId(group.id)"
        :key="group.id"
        type="button"
        :data-testid="`nav-accordion-${group.id}`"
        :aria-expanded="openGroupId === group.id"
        :aria-controls="panelId(group)"
        class="tw-inline-flex tw-min-h-11 tw-min-w-0 tw-flex-1 tw-items-center tw-justify-between tw-gap-2 tw-rounded-chip tw-border tw-border-border tw-bg-surface-2/60 tw-px-3 tw-text-sm tw-font-medium tw-text-ink-muted hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="[
          PRESS_CONTROL,
          { 'tw-font-semibold tw-text-ink-primary': activeTab === group.tab },
        ]"
        @click="toggle(group)"
      >
        {{ group.label }}
        <ChevronCaret :open="openGroupId === group.id" :boxed="false" />
      </button>
    </div>

    <ul
      v-if="openGroup"
      :id="panelId(openGroup)"
      :data-testid="`nav-accordion-panel-${openGroup.id}`"
      :aria-labelledby="triggerId(openGroup.id)"
      class="tw-mt-1 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0"
    >
      <li v-for="item in openGroup.items" :key="item.routeName">
        <button
          type="button"
          :data-testid="`nav-accordion-item-${item.routeName}`"
          :aria-current="route.name === item.routeName ? 'page' : undefined"
          :aria-disabled="item.soon ? 'true' : undefined"
          :aria-label="item.soon ? `${item.label}, coming soon` : undefined"
          :data-soon="item.soon ? 'true' : undefined"
          :class="[PRESS_ROW, item.soon ? 'tw-text-ink-muted' : 'tw-text-ink-primary']"
          class="tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-3 tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-2 tw-text-left tw-text-sm hover:tw-bg-surface-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
          @click="navigate(item)"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            class="tw-shrink-0 tw-text-ink-muted"
          >
            <path :d="item.iconPath" />
          </svg>
          <span class="tw-min-w-0 tw-flex-1 tw-truncate">
            {{ item.label }}
            <span class="tw-text-xs tw-text-ink-muted">{{ item.description }}</span>
          </span>
          <span
            v-if="item.soon"
            aria-hidden="true"
            class="tw-shrink-0 tw-rounded-full tw-border tw-border-border tw-bg-surface-2 tw-px-2 tw-py-0.5 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-ink-muted"
          >
            Soon
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
