<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import AppModal from '@/components/AppModal.vue';

import { formatCredits, totalCredits } from '@/utils/creditCopy';

import { useFetch } from '@/composables/useFetch';

const userStore = useUserStore();
const { userId, isPro, credits, dailyCredits } = storeToRefs(userStore);
const router = useRouter();
const dialogStore = useDialogStore();
const { showDeleteDialog } = storeToRefs(dialogStore);

const agree = ref(false);
const loading = ref(false);
const errorMessage = ref('');

const DELETE_FAILED_MESSAGE = "We couldn't delete your account. Please try again.";

const consequences = computed(() => {
  const items = [
    'All your images and creation history',
    'Saved prompts and favorites',
    'Receipts and payment history',
  ];
  const total = totalCredits(dailyCredits.value, credits.value);
  if (total > 0) {
    const purchased = credits.value || 0;
    const breakdown = purchased > 0 ? `, including ${purchased} you bought` : '';
    items.push(`${formatCredits(total)} available now${breakdown}`);
  }
  items.push('Your sign-in access to Visual AI');
  return items;
});

async function deleteAccount() {
  if (!agree.value) return;
  loading.value = true;
  errorMessage.value = '';
  try {
    const { error } = await useFetch(`/users/${userId.value}`, {
      method: 'DELETE',
      headers: {
        mode: 'cors',
      },
    });
    // useFetch returns refs, so truthiness of `error` itself would always be true.
    if (error.value) {
      console.error('Failed to delete account:', error.value);
      errorMessage.value = DELETE_FAILED_MESSAGE;
      return;
    }
    dialogStore.hideDelete();
    router.push('/');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AppModal
    :open="showDeleteDialog"
    max-width="34rem"
    labelled-by="delete-account-title"
    described-by="delete-account-desc"
    @close="dialogStore.hideDelete"
  >
    <template #title>
      <span id="delete-account-title" class="delete__warn">Delete your account?</span>
    </template>

    <div class="delete__body">
      <p id="delete-account-desc" class="delete__lead">
        This permanently deletes your account and everything in it. It can't be undone.
      </p>

      <ul class="delete__list" data-testid="delete-consequences">
        <li v-for="item in consequences" :key="item" class="delete__item">{{ item }}</li>
      </ul>

      <p v-if="isPro" class="delete__pro" data-testid="delete-pro-note">
        Your Pro subscription will be cancelled and you won't be charged again.
      </p>

      <label class="delete__check">
        <input v-model="agree" type="checkbox" class="delete__checkbox" />
        <span>I understand this is permanent and my data can't be recovered.</span>
      </label>

      <p v-if="errorMessage" class="delete__error" role="alert" data-testid="delete-error">
        {{ errorMessage }}
      </p>
    </div>

    <template #actions>
      <button type="button" class="modal-btn modal-btn--ghost" @click="dialogStore.hideDelete">
        Keep my account
      </button>
      <button
        type="button"
        class="modal-btn modal-btn--danger"
        :disabled="!agree || loading"
        @click="deleteAccount"
      >
        {{ loading ? 'Deleting...' : 'Delete account permanently' }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped lang="scss">
.delete__warn {
  color: rgb(var(--tw-danger));
}

.delete__body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.delete__lead {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
}

.delete__list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0.85rem 1rem;
  list-style: none;
  border: 1px solid rgb(var(--tw-border) / 0.85);
  border-radius: 12px;
  background: rgb(var(--tw-surface-2));
}

.delete__item {
  position: relative;
  padding-left: 1.1rem;
  font-size: 0.9rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink-muted));

  &::before {
    content: '';
    position: absolute;
    top: 0.55em;
    left: 0;
    width: 0.4rem;
    height: 0.4rem;
    border-radius: 999px;
    background: rgb(var(--tw-danger));
  }
}

.delete__pro {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.45;
  color: rgb(var(--tw-ink-primary));
}

.delete__error {
  margin: 0;
  padding: 0.6rem 0.85rem;
  border: 1px solid rgb(var(--tw-danger) / 0.45);
  border-radius: 10px;
  font-size: 0.875rem;
  line-height: 1.4;
  background: rgb(var(--tw-danger) / 0.12);
  color: rgb(var(--tw-danger));
  animation: delete-error-in 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes delete-error-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}

.delete__check {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  margin-top: 0.35rem;
  font-size: 0.9rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink-primary));
  cursor: pointer;
}

.delete__checkbox {
  margin-top: 0.2rem;
  width: 1.05rem;
  height: 1.05rem;
  accent-color: rgb(var(--tw-accent));
  flex-shrink: 0;
}

.modal-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0.55rem 1.15rem;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    opacity 150ms ease,
    transform 150ms ease;

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

.modal-btn--ghost {
  border-color: rgb(var(--tw-border));
  background: transparent;
  color: rgb(var(--tw-ink-primary));

  &:hover:not(:disabled) {
    background: rgb(var(--tw-surface-2));
  }
}

.modal-btn--danger {
  border-color: rgb(var(--tw-danger) / 0.45);
  background: rgb(var(--tw-danger) / 0.12);
  color: rgb(var(--tw-danger));

  &:hover:not(:disabled) {
    background: rgb(var(--tw-danger) / 0.2);
  }
}

@media (max-width: 639px) {
  .modal-btn {
    flex: 1 1 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .modal-btn {
    transition: none;

    &:active:not(:disabled) {
      transform: none;
    }
  }

  .delete__error {
    animation: none;
  }
}
</style>
