import type { MediaModelKey, MediaPricing, ModelDefinition, ModelKey } from './types.js';
import { getModelKind } from './types.js';
import { TTS_BILLING_UNIT_CHARS } from './media-limits.js';
import { MODEL_REGISTRY } from './registry.js';

/** Signup credits for new users */
export const SIGNUP_CREDITS = 30;

/** Daily credits granted per plan; resets unused at DAILY_RESET_UTC_HOUR. */
export const DAILY_CREDITS = { free: 30, pro: 50 } as const;

/** Hour (UTC) at which daily credits reset. */
export const DAILY_RESET_UTC_HOUR = 0;

export function getDailyCredits(isPro: boolean): number {
  return isPro ? DAILY_CREDITS.pro : DAILY_CREDITS.free;
}

/** Bonus credits for successful referral (both referrer and referee) */
export const REFERRAL_BONUS = 30;

/** One credit covers roughly this much Replicate cost (USD). */
export const USD_PER_CREDIT = 0.005;

/** Lowest charge for any run, so cheap models are never free. */
export const MIN_CREDIT_COST = 1;

const MICRO_USD_PER_USD = 1_000_000;

/** Integer micro-USD avoids float error: 0.07 / 0.005 is 14.000000000000002 in JS. */
function toMicroUsd(usd: number): number {
  return Math.round(usd * MICRO_USD_PER_USD);
}

/** Credits for a Replicate price: ceil(price / USD_PER_CREDIT), at least MIN_CREDIT_COST. */
export function creditsForPrice(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) {
    throw new Error(`Invalid model price: ${usd}`);
  }
  const credits = Math.ceil(toMicroUsd(usd) / toMicroUsd(USD_PER_CREDIT));
  return Math.max(MIN_CREDIT_COST, credits);
}

/** Integer credit cost for an image model, derived from its registry `pricePerImage`. */
export function getCreditCost(modelKey: ModelKey): number {
  const model = MODEL_REGISTRY[modelKey];
  if (!model) {
    throw new Error(`Unknown model key: ${modelKey}`);
  }
  if (model.pricePerImage === undefined) {
    // Media models have no flat cost; callers must use getMediaCreditCost.
    throw new Error(`No credit cost defined for model: ${modelKey}`);
  }
  return creditsForPrice(model.pricePerImage);
}

/** Pricing groups shown to users: text-to-image, studio tools, upscalers. */
export type CreditCategory = 'generation' | 'utility' | 'upscale';

export function getCreditCategory(model: ModelDefinition): CreditCategory {
  if (!model.utility) return 'generation';
  return model.key.startsWith('UPSCALE') ? 'upscale' : 'utility';
}

export type CreditCostRange = { min: number; max: number };

/** Cheapest and most expensive credit cost across the given models. */
export function getCreditCostRange(keys: readonly ModelKey[]): CreditCostRange {
  if (keys.length === 0) {
    throw new Error('Cannot compute a credit range for zero models');
  }
  const costs = keys.map(getCreditCost);
  return { min: Math.min(...costs), max: Math.max(...costs) };
}

/** Image model keys in a pricing category, in registry order; media models are priced per job. */
export function getModelKeysByCategory(category: CreditCategory): ModelKey[] {
  return Object.values(MODEL_REGISTRY)
    .filter((model) => getModelKind(model) === 'image' && getCreditCategory(model) === category)
    .map((model) => model.key);
}

/** Credit range for a pricing category, e.g. generation → { min: 1, max: 30 }. */
export function getCategoryCreditRange(category: CreditCategory): CreditCostRange {
  return getCreditCostRange(getModelKeysByCategory(category));
}

/** Range label such as "1–30", or "2" when every model costs the same. */
export function formatCreditRange({ min, max }: CreditCostRange): string {
  return min === max ? String(min) : `${min}–${max}`;
}

/** Credits charged per USD of Replicate cost on every media model (single source, D2). */
export const MEDIA_CREDITS_PER_USD = 200;

/** Every paid job costs at least this many credits. */
export const MIN_JOB_CREDITS = 1;

/** USD x rate is rounded to this many decimals before ceil to drop float noise. */
const CREDIT_ROUND_DECIMALS = 6;
/** Subtracted before ceil so 5.0000000001 never becomes 6. */
const CEIL_EPSILON = 1e-9;

/** The billable quantity of one media job; the variant must match the model's pricing unit. */
export type MediaCostInput =
  | { kind: 'file' }
  | { kind: 'chars'; chars: number }
  | { kind: 'seconds'; durationSec: number; resolution: string; draft?: boolean }
  | { kind: 'run' }
  | { kind: 'blocks'; videoSec: number };

function round6(value: number): number {
  const factor = 10 ** CREDIT_ROUND_DECIMALS;
  return Math.round(value * factor) / factor;
}

function assertNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
}

function secondRate(pricing: MediaPricing, input: { resolution: string; draft?: boolean }): number {
  const table = input.draft ? pricing.draftByResolution : pricing.byResolution;
  const rate = table?.[input.resolution];
  if (rate === undefined) {
    throw new Error(`No ${input.draft ? 'draft ' : ''}price for resolution: ${input.resolution}`);
  }
  return rate;
}

/** Replicate cost in USD for one job; throws when `input` does not fit the pricing unit. */
function getMediaUsd(
  modelKey: MediaModelKey,
  pricing: MediaPricing,
  input: MediaCostInput,
): number {
  const mismatch = () =>
    new Error(
      `Cost input "${input.kind}" does not match ${modelKey} pricing unit "${pricing.unit}"`,
    );
  switch (input.kind) {
    case 'file':
      if (pricing.unit !== 'file') throw mismatch();
      return pricing.usd;
    case 'run':
      if (pricing.unit !== 'run' || pricing.blockSec !== undefined) throw mismatch();
      return pricing.usd;
    case 'chars':
      if (pricing.unit !== 'kChars' && pricing.unit !== 'kTokens') throw mismatch();
      assertNonNegative(input.chars, 'chars');
      return (pricing.usd * input.chars) / TTS_BILLING_UNIT_CHARS;
    case 'seconds':
      if (pricing.unit !== 'second') throw mismatch();
      assertNonNegative(input.durationSec, 'durationSec');
      return secondRate(pricing, input) * input.durationSec;
    case 'blocks':
      if (pricing.unit !== 'run' || pricing.blockSec === undefined) throw mismatch();
      assertNonNegative(input.videoSec, 'videoSec');
      return pricing.usd * Math.ceil(input.videoSec / pricing.blockSec);
  }
}

/**
 * Integer credits for one media job: max(MIN_JOB_CREDITS, ceil(usd x MEDIA_CREDITS_PER_USD)).
 * Pure and shared by the web (before Generate) and the API (pre-check and deduction).
 */
export function getMediaCreditCost(modelKey: MediaModelKey, input: MediaCostInput): number {
  const pricing = MODEL_REGISTRY[modelKey]?.media?.pricing;
  if (!pricing) {
    throw new Error(`Not a priced media model: ${modelKey}`);
  }
  const usd = getMediaUsd(modelKey, pricing, input);
  const credits = Math.ceil(round6(usd * MEDIA_CREDITS_PER_USD) - CEIL_EPSILON);
  return Math.max(MIN_JOB_CREDITS, credits);
}
