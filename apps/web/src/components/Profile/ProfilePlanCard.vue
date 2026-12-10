<script setup lang="ts">
defineProps<{ isPro: boolean }>();
</script>

<template>
  <section class="plan" aria-label="Plan">
    <h3 class="plan__eyebrow">Plan</h3>
    <div class="plan__row" :data-testid="isPro ? 'profile-pro-status' : undefined">
      <span class="plan__badge" :class="{ 'plan__badge--pro': isPro }">
        {{ isPro ? 'Pro' : 'Free' }}
      </span>
      <div class="plan__actions" data-testid="plan-actions">
        <slot />
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.plan {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.plan__eyebrow {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-secondary));
}

.plan__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  font-size: 0.9375rem;
  color: rgb(var(--tw-ink-secondary));
}

.plan__badge {
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgb(var(--tw-border));
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-primary));
}

.plan__badge--pro {
  border-color: transparent;
  background: rgb(var(--tw-accent) / 0.18);
  color: rgb(var(--tw-ink-primary));
}

.plan__actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.9rem;
}
</style>
