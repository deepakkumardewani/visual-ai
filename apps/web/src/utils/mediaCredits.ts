import { getMediaCreditCost, type MediaCostInput, type MediaModelKey } from '@visual-ai/shared';

import { createLogger } from '@/utils/logger';

const log = createLogger('mediaCredits');

/** Credits for one media job, priced by the function the API bills with; null when unpriceable. */
export function mediaCredits(modelKey: MediaModelKey, input: MediaCostInput): number | null {
  try {
    return getMediaCreditCost(modelKey, input);
  } catch (error) {
    // An input that does not fit the model's pricing unit has no price yet; the surface shows no badge.
    log.warn('media cost unavailable', { modelKey, error });
    return null;
  }
}
