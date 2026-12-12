<script setup lang="ts">
import type { Model } from '@/types/model';
import { computed, ref, useId } from 'vue';

import { filterModelsBySearch, groupModelsByCompany } from '@/utils/models';

import ModelCompanyHeader from '@/components/Dashboard/ModelPicker/ModelCompanyHeader.vue';
import ModelOption from '@/components/Dashboard/ModelPicker/ModelOption.vue';
import ModelPickerSearch from '@/components/Dashboard/ModelPicker/ModelPickerSearch.vue';

// Rings and focus outlines paint outside their boxes, so the scroller needs inline room for them.
const PICKER_INLINE_PADDING = 'tw-px-3';

const props = defineProps<{
  models: Model[];
  selectedModel: Model;
  /** Fill a bottom sheet (full width, flexible height) instead of the fixed-size popover. */
  sheet?: boolean;
}>();

defineEmits<{
  selectModel: [model: Model];
}>();

// Featured models repeat in their tier section on purpose: Featured is a shortcut, not a bucket.
// The panel is unmounted on close, so the query resets with it.
const query = ref('');
const searchRef = ref<InstanceType<typeof ModelPickerSearch> | null>(null);
const sections = computed(() =>
  groupModelsByCompany(filterModelsBySearch(props.models, query.value)),
);

function clearQuery() {
  query.value = '';
  searchRef.value?.focus();
}

// Prefix for company header ids; a section+company pair is unique within the panel.
const headerIdPrefix = useId();
const companyHeaderId = (section: string, company: string) =>
  `${headerIdPrefix}-${section}-${company}`.replace(/\s+/g, '-');

const isSelected = (model: Model) =>
  props.selectedModel.id === model.id && props.selectedModel.title === model.title;
</script>

<template>
  <!--
    Sticky stack: search, then tier header, then company header. ModelCompanyHeader pins to
    --picker-tier-header-h, so that variable is the search + tier height to clear both bars.
    --picker-company-h is the company header's fixed height; scroll-padding keeps an option
    focused by arrow keys from landing under the stuck bars.
  -->
  <div
    :class="[
      PICKER_INLINE_PADDING,
      sheet
        ? 'tw-min-h-0 tw-w-full tw-flex-1'
        : 'tw-max-h-[min(24rem,60vh,calc(var(--popover-available-h,100vh)-1.625rem))] tw-w-[min(27.5rem,calc(100vw-2rem))]',
    ]"
    class="tw-relative tw-overflow-y-auto tw-overscroll-contain no-scrollbar [--picker-search-h:2.75rem] [--picker-tier-h:1.75rem] [--picker-tier-header-h:calc(var(--picker-search-h)+var(--picker-tier-h))] [--picker-company-h:2.25rem] [scroll-padding-top:calc(var(--picker-tier-header-h)+var(--picker-company-h))]"
  >
    <ModelPickerSearch ref="searchRef" v-model="query" />

    <div
      v-if="sections.length === 0"
      data-testid="model-search-empty"
      role="status"
      class="tw-flex tw-flex-col tw-items-center tw-gap-2 tw-px-2 tw-py-8 tw-text-center tw-text-sm tw-text-ink-muted"
    >
      <p>
        No models match
        <span class="tw-break-all tw-font-semibold tw-text-ink"
          >&ldquo;{{ query.trim() }}&rdquo;</span
        >
      </p>
      <button
        type="button"
        data-testid="model-search-empty-clear"
        class="tw-min-h-[44px] tw-rounded-chip tw-px-3 tw-text-sm tw-font-medium tw-text-accent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
        @click="clearQuery"
      >
        Clear search
      </button>
    </div>

    <div v-else role="listbox" aria-label="Select a model">
      <section
        v-for="group in sections"
        :key="group.section"
        :data-testid="`model-section-${group.section.toLowerCase()}`"
        class="tw-mb-3 last:tw-mb-0"
      >
        <h3
          class="tw-sticky tw-top-[var(--picker-search-h)] tw-z-[2] tw-flex tw-h-[var(--picker-tier-h)] tw-items-center tw-border-b tw-border-hairline tw-bg-surface-1 tw-px-2 tw-text-eyebrow tw-font-semibold tw-uppercase tw-tracking-widest tw-text-ink-muted"
        >
          {{ group.section }}
        </h3>

        <div v-if="'models' in group" class="tw-flex tw-flex-col tw-gap-0.5">
          <ModelOption
            v-for="model in group.models"
            :key="`${group.section}-${model.id}-${model.title}`"
            :model="model"
            :selected="isSelected(model)"
            @select="$emit('selectModel', model)"
          />
        </div>

        <template v-else>
          <div
            v-for="companyGroup in group.companies"
            :key="`${group.section}-${companyGroup.company}`"
            role="group"
            :aria-labelledby="companyHeaderId(group.section, companyGroup.company)"
            data-testid="model-company-group"
            class="tw-pb-1 [&+&]:tw-mt-2 [&+&]:tw-border-t [&+&]:tw-border-hairline [&+&]:tw-pt-2"
          >
            <ModelCompanyHeader
              :id="companyHeaderId(group.section, companyGroup.company)"
              :company="companyGroup.company"
              :models="companyGroup.models"
            />
            <div class="tw-flex tw-flex-col tw-gap-0.5">
              <ModelOption
                v-for="model in companyGroup.models"
                :key="`${group.section}-${model.id}-${model.title}`"
                :model="model"
                :show-logo="false"
                :selected="isSelected(model)"
                @select="$emit('selectModel', model)"
              />
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>
