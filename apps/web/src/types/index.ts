import type { GenerationSource, IImageObject } from '@visual-ai/shared';

// Re-export shared types
export { FeatureType } from '@visual-ai/shared';

export type {
  IImage,
  ExploreFeedItem,
  ExploreFeedResponse,
  JobStatus,
  IPayment,
  IReferral,
  IUser,
} from '@visual-ai/shared';

export type { IImageObject };

export interface Feature {
  title: string;
  available: boolean;
  tooltip?: string;
}

export interface Plan {
  title: string;
  price: string;
  description: string;
  features: Feature[];
  isFree: boolean;
}

export type { Model } from './model';

export type ImageBody = {
  jobId: string;
  modelId: string;
  /** Omitted when the caller has no display name; the store falls back to the registry label. */
  modelName?: string;
  prompt: string;
  /** The four optional fields are present only when the model supports them. */
  noOfOutputs?: number;
  outputQuality?: number;
  aspectRatio?: string;
  outputFormat?: string;
  imageType: string;
  /** Set only by flagged surfaces that reuse image generation, so the API can gate them. */
  source?: GenerationSource;
};

// export interface VideoFeature {
//   title: string
//   description: string
//   url: string
//   ref: string
//   videoRef: Ref<HTMLVideoElement | undefined>
//   icon: string
// }

export interface IGenerateResponse {
  image: IImageObject;
  userCreditsRemaining: number;
}

export interface GalleryImage {
  url: string;
  prompt: string;
  aspectRatio: string;
}

export interface FeatureSelect {
  id: string;
  name: string;
  title: string;
  icon: string;
}

export interface GroupedObject {
  title: string;
  data: IImageObject[];
  isDeleting: boolean;
}
