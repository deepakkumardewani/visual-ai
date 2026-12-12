<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import AppModal from '@/components/AppModal.vue';

const PARTICLE_COUNT = 28;
const GOLDEN_ANGLE_DEG = 137.5;
const SPREAD_MIN_PX = 70;
const SPREAD_RANGE_PX = 130;
const SIZE_MIN_PX = 3;
const DELAY_STEP_MS = 14;

/** Short one-line labels so the rows keep an even rhythm; the full list lives in ProPerksDialog (PRO_PERKS). */
const WELCOME_PERKS = [
  'Premium models, unlocked',
  'Private, hidden from Explore',
  'Priority queue, first in line',
] as const;

const dialogStore = useDialogStore();
const { showProWelcomeDialog } = storeToRefs(dialogStore);
const { periodEnd } = storeToRefs(useUserStore());

const renewalLabel = computed(() => {
  if (!periodEnd.value) return '';
  return new Date(periodEnd.value).toLocaleDateString(undefined, { dateStyle: 'medium' });
});

// Deterministic (golden-angle) spread so the burst looks organic yet never differs between renders.
const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
  const angle = ((i * GOLDEN_ANGLE_DEG) % 360) * (Math.PI / 180);
  const distance = SPREAD_MIN_PX + ((i * 37) % 100) * (SPREAD_RANGE_PX / 100);
  return {
    id: i,
    style: {
      '--dx': `${Math.round(Math.cos(angle) * distance)}px`,
      '--dy': `${Math.round(Math.sin(angle) * distance * 0.8 + 24)}px`,
      '--size': `${SIZE_MIN_PX + (i % 3)}px`,
      '--delay': `${i * DELAY_STEP_MS}ms`,
    },
    gold: i % 2 === 0,
  };
});

function seeAllPerks() {
  dialogStore.hideProWelcome();
  dialogStore.showProPerks();
}
</script>

<template>
  <AppModal
    :open="showProWelcomeDialog"
    max-width="30rem"
    labelled-by="pro-welcome-title"
    trap-focus
    @close="dialogStore.hideProWelcome"
  >
    <div class="welcome" data-testid="pro-welcome-dialog">
      <div class="welcome__stage">
        <span class="welcome__burst" aria-hidden="true" data-testid="pro-welcome-particles">
          <i
            v-for="p in particles"
            :key="p.id"
            class="welcome__particle"
            :class="{ 'welcome__particle--gold': p.gold }"
            :style="p.style"
          />
        </span>
        <span class="welcome__medallion" aria-hidden="true">Pro</span>
      </div>

      <p class="welcome__eyebrow">Pro is active</p>
      <h2 id="pro-welcome-title" class="welcome__title">Welcome to Pro</h2>
      <p class="welcome__subline">
        Thank you for backing Visual AI. Your studio just got a bigger canvas.
      </p>

      <ul class="welcome__perks">
        <li v-for="perk in WELCOME_PERKS" :key="perk" class="welcome__perk">
          <span class="welcome__tick" aria-hidden="true" />
          {{ perk }}
        </li>
      </ul>

      <button
        type="button"
        class="welcome__cta"
        data-testid="pro-welcome-cta"
        @click="dialogStore.hideProWelcome()"
      >
        Start creating
      </button>
      <button
        type="button"
        class="welcome__link"
        data-testid="pro-welcome-perks"
        @click="seeAllPerks"
      >
        See all perks
      </button>
      <p v-if="renewalLabel" class="welcome__fine">
        Renews on {{ renewalLabel }}. Manage anytime from your profile.
      </p>
    </div>
  </AppModal>
</template>

<style scoped lang="scss">
$ease: cubic-bezier(0.16, 1, 0.3, 1);
$stagger: 90ms;

.welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2.25rem 1.5rem 1.5rem;
  text-align: center;
}

.welcome__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 5rem;
  height: 5rem;
  margin-bottom: 1.25rem;
}

.welcome__medallion {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border: 1px solid rgb(var(--tw-accent) / 0.7);
  border-radius: 999px;
  background: rgb(var(--tw-accent) / 0.08);
  box-shadow: 0 0 0 6px rgb(var(--tw-accent) / 0.06);
  color: rgb(var(--tw-accent));
  font-family: 'Young Serif', Georgia, serif;
  font-size: 1.5rem;
  animation: welcome-medallion 400ms $ease both;
}

.welcome__burst {
  position: absolute;
  inset: 50% auto auto 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}

.welcome__particle {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--size);
  height: var(--size);
  margin: calc(var(--size) / -2);
  border-radius: 999px;
  background: rgb(var(--tw-accent));
  opacity: 0;
  animation: welcome-particle 1600ms $ease var(--delay) both;
}

.welcome__particle--gold {
  background: #c9a84c;
}

.welcome__eyebrow,
.welcome__title,
.welcome__subline,
.welcome__perks,
.welcome__cta,
.welcome__link,
.welcome__fine {
  animation: welcome-rise 400ms $ease both;
}

.welcome__eyebrow {
  margin: 0 0 0.35rem;
  color: rgb(var(--tw-accent));
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  animation-delay: $stagger;
}

.welcome__title {
  margin: 0;
  font-family: 'Young Serif', Georgia, serif;
  font-size: 1.85rem;
  font-weight: 400;
  line-height: 1.15;
  animation-delay: $stagger * 2;
}

.welcome__subline {
  max-width: 24rem;
  margin: 0.6rem 0 0;
  color: rgb(var(--tw-ink-secondary));
  font-size: 0.95rem;
  line-height: 1.5;
  animation-delay: $stagger * 3;
}

.welcome__perks {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  width: 100%;
  margin: 1.5rem 0;
  padding: 1rem 1.1rem;
  border: 1px solid rgb(var(--tw-border) / 0.75);
  border-radius: 12px;
  background: rgb(var(--tw-surface-2) / 0.5);
  list-style: none;
  text-align: left;
  animation-delay: $stagger * 4;
}

.welcome__perk {
  display: flex;
  align-items: baseline;
  gap: 0.7rem;
  color: rgb(var(--tw-ink-primary));
  font-size: 0.9rem;
  line-height: 1.4;
}

.welcome__tick {
  flex: none;
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 999px;
  background: rgb(var(--tw-accent));
  transform: translateY(-0.1rem);
}

.welcome__cta {
  min-height: 44px;
  width: 100%;
  border: 0;
  border-radius: 999px;
  background: rgb(var(--tw-accent));
  /* dark canvas ink: white on copper misses AA contrast in both themes */
  color: rgb(9 7 5);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 150ms $ease,
    filter 150ms $ease;
  animation-delay: $stagger * 5;

  &:hover {
    filter: brightness(1.08);
  }

  &:active {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 2px solid #c9a84c;
    outline-offset: 2px;
  }
}

.welcome__link {
  min-height: 44px;
  margin-top: 0.25rem;
  padding: 0 1rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.85rem;
  cursor: pointer;
  transition:
    color 150ms ease,
    transform 150ms $ease;
  animation-delay: $stagger * 5;

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid #c9a84c;
    outline-offset: 2px;
  }
}

.welcome__fine {
  margin: 0.5rem 0 0;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.75rem;
  animation-delay: $stagger * 6;
}

@keyframes welcome-medallion {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes welcome-rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes welcome-particle {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.4);
  }
  15% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: translate(var(--dx), var(--dy)) scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .welcome__burst {
    display: none;
  }

  .welcome__medallion,
  .welcome__eyebrow,
  .welcome__title,
  .welcome__subline,
  .welcome__perks,
  .welcome__cta,
  .welcome__link,
  .welcome__fine {
    animation: welcome-fade 250ms ease both;
    animation-delay: 0ms;
  }

  .welcome__cta,
  .welcome__link {
    transition: none;
  }
}

@keyframes welcome-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
