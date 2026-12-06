import { FeatureType } from '@/types';

import { REMOVE_BG_PAIRS, TOOLS } from '@/utils/landing';
import type { TransformFeature } from '@/utils/transformFeatures';

export interface ToolEmptyExample {
  before: string;
  after: string;
  beforeLabel: string;
  afterLabel: string;
  /** Alt text for the pair, describing what the tool did to the photo. */
  caption: string;
  steps: [string, string, string];
}

const SHARED_RESULT_STEP = 'Download or keep refining';

/** Landing chapter ids differ from FeatureType values only for background removal. */
const COMPARE_CHAPTER_IDS = {
  [FeatureType.UPSCALE]: 'upscale',
  [FeatureType.COLORIZE]: 'colorize',
  [FeatureType.REVIVE]: 'revive',
} as const;

function compareAssets(feature: keyof typeof COMPARE_CHAPTER_IDS): {
  before: string;
  after: string;
} {
  const chapter = TOOLS.find((tool) => tool.id === COMPARE_CHAPTER_IDS[feature]);
  if (chapter?.media.kind !== 'compare') {
    throw new Error(`Landing chapter "${COMPARE_CHAPTER_IDS[feature]}" has no before/after media`);
  }
  return { before: chapter.media.before, after: chapter.media.after };
}

const [REMOVE_BG_EXAMPLE_PAIR] = REMOVE_BG_PAIRS;

/** Real before/after pairs from the landing assets, shown when a tool has no creations yet. */
export const TOOL_EMPTY_EXAMPLES: Record<TransformFeature, ToolEmptyExample> = {
  [FeatureType.UPSCALE]: {
    ...compareAssets(FeatureType.UPSCALE),
    beforeLabel: 'Original',
    afterLabel: 'Upscaled',
    caption: 'A low-resolution photo next to its sharper, enlarged result',
    steps: ['Upload a photo', 'Run the upscaler', SHARED_RESULT_STEP],
  },
  [FeatureType.COLORIZE]: {
    ...compareAssets(FeatureType.COLORIZE),
    beforeLabel: 'Black and white',
    afterLabel: 'Colorized',
    caption: 'A black-and-white photo next to its colorized result',
    steps: ['Upload a black-and-white photo', 'Run colorize', SHARED_RESULT_STEP],
  },
  [FeatureType.REVIVE]: {
    ...compareAssets(FeatureType.REVIVE),
    beforeLabel: 'Damaged',
    afterLabel: 'Restored',
    caption: 'A scratched, faded print next to its restored result',
    steps: ['Upload an old photo', 'Run restore', SHARED_RESULT_STEP],
  },
  [FeatureType.REMOVE_BG]: {
    before: REMOVE_BG_EXAMPLE_PAIR.original,
    after: REMOVE_BG_EXAMPLE_PAIR.cutout,
    beforeLabel: 'Original',
    afterLabel: 'Cutout',
    caption: `${REMOVE_BG_EXAMPLE_PAIR.alt}, original photo next to its transparent cutout`,
    steps: ['Upload a photo', 'Remove the background', SHARED_RESULT_STEP],
  },
};
