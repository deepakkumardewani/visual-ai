import type { Plan } from '../models/plans.js';

// Shared domain types used by both API and web

// Note: Exported as const enum for JavaScript output; used as both type and value
export enum FeatureType {
  IMAGE = 'image',
  UPSCALE = 'upscale',
  COLORIZE = 'colorize',
  REVIVE = 'revive',
  REMOVE_BG = 'remove_bg',
  SONG = 'song',
  MUSIC = 'music',
  SPEECH = 'speech',
  VIDEO = 'video',
  WATERMARK_IMAGE = 'watermark_image',
  WATERMARK_VIDEO = 'watermark_video',
  AUTOCAPTION = 'autocaption',
  /** Routing, nav and labels only (G11): sketch results are stored as normal image history. */
  SKETCH = 'sketch',
}

export interface IImage {
  /** Mongoose assigns subdocument ids; absent on unsaved results. */
  _id?: string;
  name: string;
  aiImagePublicId?: string;
  originalPublicId?: string;
  enhancedPublicId?: string;
  aiImageUrl?: string;
  originalImageUrl?: string;
  enhancedImageUrl?: string;
  resolution: string;
  aspectRatio: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

export interface IImageObject {
  _id?: string;
  userId: string;
  prompt: string;
  featureType: FeatureType;
  modelName?: string;
  imageType?: string;
  isFavorite?: boolean;
  images: IImage[];
  humanReadableDate?: string;
  createdAt?: Date;
  /** Hidden from the public Explore feed; set for Pro generations. */
  isPrivate?: boolean;
}

/** Lean community/explore feed card — one image per generation. */
export interface ExploreFeedItem {
  id: string;
  imageUrl: string;
  aspectRatio: string;
  prompt: string;
  modelName: string;
  author: string;
  authorUserId: string;
  createdAt: string;
}

export interface ExploreFeedResponse {
  items: ExploreFeedItem[];
  nextCursor: string | null;
}

/** Progress stages a media job reports over SSE. */
export type MediaJobStage = 'queued' | 'composing' | 'mastering' | 'saving';

/** Why a job ended without charging credits. */
export type NoChargeReason =
  | 'FAILED'
  | 'CANCELED'
  | 'MODERATED'
  | 'TIMEOUT'
  | 'CONTENT_SAFETY'
  | 'VOICE_UNAVAILABLE';

export type MediaAssetType = 'audio' | 'video' | 'image';

/** Client-facing media asset; the Replicate output URL is never exposed after the Cloudinary copy. */
export interface MediaAssetDto {
  id: string;
  type: MediaAssetType;
  feature: FeatureType;
  modelKey: string;
  title: string;
  url: string;
  format?: string;
  bytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  posterUrl?: string;
  transcriptUrl?: string;
  prompt?: string;
  lyrics?: string;
  parentId?: string;
  creditsCharged: number;
  /** False when the history cap was reached and the asset was delivered but not stored. */
  saved: boolean;
  /** Absent on older rows; treat as false. */
  favorite?: boolean;
  createdAt?: string;
}

export interface JobStatus {
  status: string;
  image: IImageObject | undefined;
  userCreditsRemaining: number | null;
  progress?: number;
  /** False when the history cap was reached: the image is the provider URL and is not stored. */
  savedToHistory?: boolean;
  /** User-facing explanation, set on 'error' status for known/expected failure reasons (e.g. moderation rejection) */
  message?: string;
  /** Media jobs: current pipeline stage. */
  stage?: MediaJobStage;
  elapsedMs?: number;
  assetId?: string;
  asset?: MediaAssetDto;
  /** Media jobs: credits charged on success. */
  credits?: number;
  /** Set on 'error' status when the failure cost the user nothing. */
  noCharge?: true;
  reason?: NoChargeReason;
}

export type PaymentProviderName = 'razorpay' | 'dodo';

export type PaymentStatus = 'pending' | 'completed' | 'failed';

/** Provider-agnostic payment row for API responses and the user profile store. */
export interface PaymentRecord {
  transactionId: string;
  amount: number;
  description: string;
  status: PaymentStatus;
  paymentMethod: string;
  createdAt: Date | string;
  humanReadableDate: string;
  /** Omitted on legacy Razorpay rows embedded before provider tagging. */
  provider?: PaymentProviderName;
  providerPaymentId?: string;
  providerSessionId?: string;
  packId?: string;
  credits?: number;
  currency?: string;
}

export interface IPayment {
  transactionId: string;
  amount: number;
  description: string;
  status: string;
  paymentMethod: string;
  createdAt: Date;
  humanReadableDate: string;
}

export interface IReferral {
  userId: string;
  userEmail: string;
  userName: string;
  timestamp: Date;
}

export interface IUser {
  userId: string;
  userName: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  credits: number;
  dailyCredits: number;
  referralCode: string;
  /** Last intro version the user dismissed; null until they see one. */
  seenIntroVersion?: string | null;
  plan: Plan;
  /** ISO date the current paid period ends; null for free users. */
  periodEnd: Date | string | null;
  cancelAtPeriodEnd: boolean;
  referrals: IReferral[];
  payments: IPayment[];
  history: IImageObject[];
  favorites: IImageObject[];
  activities: { action: string; timestamp: Date; image: IImageObject }[];
}
