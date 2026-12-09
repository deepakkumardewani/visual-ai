<script setup lang="ts">
import type { Model } from '@/types/model';
import { computed } from 'vue';

import { getModelLogoUrl } from '@/utils/models';
import { pluralize } from '@/utils/pluralize';

import ProviderIcon from '@/components/primitives/ProviderIcon.vue';

const props = defineProps<{
  company: string;
  models: Model[];
  /** Lets the wrapping `role="group"` take its accessible name from this header. */
  id?: string;
}>();

const logoUrl = computed(() => getModelLogoUrl(props.models[0]?.iconUrl));
const provider = computed(() => props.models[0]?.provider);
const countLabel = computed(() => pluralize(props.models.length, 'model'));
</script>

<template>
  <!--
    Pins under the tier header. Opaque surface and a fixed height so scrolled rows never
    show between the two bars. The divider between groups lives on the group wrapper.
  -->
  <div
    :id="id"
    data-testid="model-company-header"
    class="tw-sticky tw-top-[var(--picker-tier-header-h)] tw-z-[1] tw-flex tw-h-[var(--picker-company-h)] tw-items-center tw-gap-2 tw-bg-surface-1 tw-px-2"
  >
    <img
      v-if="logoUrl"
      :src="logoUrl"
      alt=""
      class="tw-h-5 tw-w-5 tw-shrink-0 tw-rounded tw-object-contain"
    />
    <ProviderIcon v-else-if="provider" :provider="provider" size="sm" />
    <span
      data-testid="model-company-name"
      class="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm tw-font-semibold tw-text-ink"
      :title="company"
    >
      {{ company }}
    </span>
    <span
      data-testid="model-company-count"
      class="tw-shrink-0 tw-tabular-nums tw-text-xs tw-text-ink-muted"
    >
      {{ countLabel }}
    </span>
  </div>
</template>
