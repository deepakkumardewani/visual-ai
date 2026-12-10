import { defineStore } from 'pinia';
import { ref } from 'vue';

import { useUserStore } from '@/stores/user';

import { CHAIN_CONFIRM_SKIP_UNDER, readChainConfirmSkip } from '@/utils/chainConfirmSkip';

export type ChainConfirmAction = 'upscale' | 'remove-bg' | 'colorize' | 'more-like-this';

export const CHAIN_ACTION_LABELS: Record<ChainConfirmAction, string> = {
  upscale: 'Upscale',
  'remove-bg': 'Remove background',
  colorize: 'Colorize',
  'more-like-this': 'More like this',
};

export type ConfirmChainActionOptions = {
  action: ChainConfirmAction;
  creditCost: number;
  extraCopy?: string;
  /** Image the action runs on, shown as a thumbnail. */
  sourceUrl?: string;
  /** Short per-action line, e.g. "Sharpens and enlarges the image 2×." */
  description?: string;
};

export type LowCreditsShortfall = { required: number; available: number };

let settleChainConfirm: ((confirmed: boolean) => void) | null = null;
let copyReferralReturnFocus: HTMLElement | null = null;

export const useDialogStore = defineStore('dialog', () => {
  const showPricingDialog = ref(false);
  const showProPerksDialog = ref(false);
  const showProWelcomeDialog = ref(false);
  const showLowCreditsDialog = ref(false);
  const showImageDialog = ref(false);
  const activeImageId = ref<string | null>(null);
  const showReferralDialog = ref(false);
  const showCopyReferralDialog = ref(false);
  const showDeleteDialog = ref(false);
  const showCancelSubscriptionDialog = ref(false);
  const showBuyCreditsDialog = ref(false);
  const showFeedbackDialog = ref(false);
  const imageUrl = ref('');
  const prompt = ref('');
  const originalImage = ref('');
  const enhancedImage = ref('');
  const lowCreditsDialog = ref(false);
  /** Set by media jobs whose 402 reports the exact amounts; null keeps the per-feature copy. */
  const lowCreditsShortfall = ref<LowCreditsShortfall | null>(null);
  const signupDialog = ref(false);
  const referralOfferDialog = ref(false);
  const showChainActionDialog = ref(false);
  const chainAction = ref<ChainConfirmAction>('upscale');
  const chainActionCreditCost = ref(2);
  const chainActionExtraCopy = ref('');
  const chainActionSourceUrl = ref('');
  const chainActionDescription = ref('');

  /** Skips the dialog when the user opted out for cheap actions they can afford. */
  function canSkipChainConfirm(creditCost: number): boolean {
    const userStore = useUserStore();
    if (userStore.credits < creditCost) return false;
    return creditCost < CHAIN_CONFIRM_SKIP_UNDER && readChainConfirmSkip(userStore.userId);
  }

  function confirmChainAction(options: ConfirmChainActionOptions): Promise<boolean> {
    settleChainConfirm?.(false);
    if (canSkipChainConfirm(options.creditCost)) return Promise.resolve(true);
    chainAction.value = options.action;
    chainActionCreditCost.value = options.creditCost;
    chainActionExtraCopy.value = options.extraCopy ?? '';
    chainActionSourceUrl.value = options.sourceUrl ?? '';
    chainActionDescription.value = options.description ?? '';
    showChainActionDialog.value = true;
    return new Promise((resolve) => {
      settleChainConfirm = resolve;
    });
  }

  function resolveChainAction(confirmed: boolean) {
    showChainActionDialog.value = false;
    const settle = settleChainConfirm;
    settleChainConfirm = null;
    settle?.(confirmed);
  }

  /** "Get credits" from the confirm dialog: cancel the action, open the buy-credits flow. */
  function getCreditsForChainAction() {
    resolveChainAction(false);
    showBuyCredits();
  }
  function showLowCredits(shortfall?: LowCreditsShortfall) {
    lowCreditsShortfall.value = shortfall ?? null;
    showLowCreditsDialog.value = true;
  }
  function hideLowCredits() {
    showLowCreditsDialog.value = false;
  }
  function showImage(imageId?: string) {
    activeImageId.value = imageId ?? null;
    showImageDialog.value = true;
  }
  function hideImage() {
    showImageDialog.value = false;
    activeImageId.value = null;
  }
  function showReferral() {
    showReferralDialog.value = true;
  }
  function showCopyReferral(returnFocus?: HTMLElement | null) {
    copyReferralReturnFocus = returnFocus ?? null;
    showCopyReferralDialog.value = true;
  }
  function showBuyCredits() {
    showBuyCreditsDialog.value = true;
  }
  function hideBuyCredits() {
    showBuyCreditsDialog.value = false;
  }
  function showFeedback() {
    showFeedbackDialog.value = true;
  }
  function hideFeedback() {
    showFeedbackDialog.value = false;
  }
  function hideReferral() {
    showReferralDialog.value = false;
  }
  function hideCopyReferral() {
    showCopyReferralDialog.value = false;
    const restoreTarget = copyReferralReturnFocus;
    copyReferralReturnFocus = null;
    if (restoreTarget?.isConnected) {
      requestAnimationFrame(() => restoreTarget.focus());
    }
  }
  function showCancelSubscription() {
    showCancelSubscriptionDialog.value = true;
  }
  function hideCancelSubscription() {
    showCancelSubscriptionDialog.value = false;
  }
  function showDelete() {
    showDeleteDialog.value = true;
  }
  function hideDelete() {
    showDeleteDialog.value = false;
  }
  function showPricing() {
    showPricingDialog.value = true;
  }
  function hidePricing() {
    showPricingDialog.value = false;
  }
  function showProPerks() {
    showProPerksDialog.value = true;
  }
  function showProWelcome() {
    showProWelcomeDialog.value = true;
  }
  function hideProWelcome() {
    showProWelcomeDialog.value = false;
  }
  function hideProPerks() {
    showProPerksDialog.value = false;
  }
  function showSignup() {
    signupDialog.value = true;
  }
  function hideSignup() {
    signupDialog.value = false;
  }
  function showReferralOffer() {
    referralOfferDialog.value = true;
  }
  function hideReferralOffer() {
    referralOfferDialog.value = false;
  }

  return {
    showPricingDialog,
    showProPerksDialog,
    showProWelcomeDialog,
    showImageDialog,
    activeImageId,
    showReferralDialog,
    showCopyReferralDialog,
    showLowCreditsDialog,
    lowCreditsShortfall,
    showBuyCreditsDialog,
    showFeedbackDialog,
    showDeleteDialog,
    showCancelSubscriptionDialog,
    imageUrl,
    originalImage,
    enhancedImage,
    prompt,
    signupDialog,
    lowCreditsDialog,
    referralOfferDialog,
    showPricing,
    hidePricing,
    showProPerks,
    showProWelcome,
    hideProWelcome,
    hideProPerks,
    showLowCredits,
    hideLowCredits,
    showImage,
    hideImage,
    showReferral,
    hideReferral,
    showCancelSubscription,
    hideCancelSubscription,
    showDelete,
    hideDelete,
    showBuyCredits,
    hideBuyCredits,
    showFeedback,
    hideFeedback,
    showCopyReferral,
    hideCopyReferral,
    showSignup,
    hideSignup,
    showReferralOffer,
    hideReferralOffer,
    showChainActionDialog,
    chainAction,
    chainActionCreditCost,
    chainActionExtraCopy,
    chainActionSourceUrl,
    chainActionDescription,
    confirmChainAction,
    resolveChainAction,
    getCreditsForChainAction,
  };
});
