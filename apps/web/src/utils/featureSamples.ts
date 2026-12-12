import { FeatureType } from '@/types';
import galleryData from '@/utils/gallery.json';

/**
 * How a cutout is framed inside its card. Small subjects (a product on a wide
 * frame) are scaled up around their own centre so they read at card size.
 */
export interface CutoutFraming {
  /** 1 leaves the frame as is; above 1 zooms in on the subject. */
  zoom: number;
  /** Subject centre in percent of the frame; the card recentres on it. */
  focusX: number;
  focusY: number;
}

/** CSS transform that zooms into a framing's focus point (cards, and the compare stage's detail crop). */
export function framingTransform({ zoom, focusX, focusY }: CutoutFraming): string {
  return `scale(${zoom}) translate(${FRAMING_CENTER - focusX}%, ${FRAMING_CENTER - focusY}%)`;
}

export interface CutoutPair {
  /** The source photo, shown as a small inset. */
  original: string;
  /** Transparent webp of the subject alone. */
  cutout: string;
  /** Describes the subject; the component adds "background removed" / "original photo". */
  alt: string;
  framing: CutoutFraming;
}

export interface GalleryItem {
  url: string;
  aspectRatio: string;
  prompt: string;
}

export interface CompareSample {
  before: string;
  after: string;
  alt: string;
  /**
   * Optional detail crop applied to both halves. Low-res inputs are shown below their
   * native size in a small stage, so zooming on a detail makes the difference visible.
   */
  framing?: CutoutFraming;
}

export interface PromptSample {
  url: string;
  prompt: string;
  aspectRatio: string;
}

export type FeatureSamples =
  | { kind: 'compare'; samples: CompareSample[] }
  | { kind: 'cutout'; samples: CutoutPair[] }
  | { kind: 'prompt'; samples: PromptSample[] };

const PROMPT_SAMPLE_COUNT = 4;
const FRAMING_CENTER = 50;

const CUTOUT_FULL_FRAME: CutoutFraming = { zoom: 1, focusX: 50, focusY: 50 };

/** Measured from the cutout's alpha: the sneakers span ~68% of the frame, centred at 52% / 63%. */
const CUTOUT_SNEAKERS_FRAMING: CutoutFraming = { zoom: 1.4, focusX: 52, focusY: 56 };

export const REMOVE_BG_PAIRS: CutoutPair[] = [
  {
    original: '/landing/remove-bg-person.360ed339.webp',
    cutout: '/landing/remove-bg-person-cutout.eff56965.webp',
    alt: 'Woman in a mustard wool coat',
    framing: CUTOUT_FULL_FRAME,
  },
  {
    original: '/landing/remove-bg-product.54a6f505.webp',
    cutout: '/landing/remove-bg-product-cutout.9943c670.webp',
    alt: 'Pair of white leather sneakers',
    framing: CUTOUT_SNEAKERS_FRAMING,
  },
  {
    original: '/landing/remove-bg-pet.1b314262.webp',
    cutout: '/landing/remove-bg-pet-cutout.bd1d723c.webp',
    alt: 'Golden retriever sitting',
    framing: CUTOUT_FULL_FRAME,
  },
];

export const UPSCALE_SAMPLES: CompareSample[] = [
  {
    before: '/landing/upscale-1.769d2c02.webp',
    after: '/landing/upscale-1.1.d76f06d3.webp',
    alt: 'Hummingbird feeding at a pink flower, soft low-resolution photo and the sharp 4K upscale',
    framing: { zoom: 2.3, focusX: 44, focusY: 40 },
  },
  {
    before: '/landing/upscale-2.a6eedddb.webp',
    after: '/landing/upscale-2.2.e31a8791.webp',
    alt: 'Ladybird on a white yarrow flower, soft low-resolution photo and the sharp 4K upscale',
  },
  {
    before: '/landing/upscale-3.e4b5dc76.webp',
    after: '/landing/upscale-3.3.93ea4137.webp',
    alt: 'Robin on a blossom branch, soft low-resolution photo and the sharp 4K upscale',
  },
  {
    before: '/landing/upscale-4.20a58e01.webp',
    after: '/landing/upscale-4.4.c8dcd976.webp',
    alt: 'Puppy sniffing a daisy in a meadow, soft low-resolution photo and the sharp 4K upscale',
  },
  {
    before: '/landing/upscale-5.2e238568.webp',
    after: '/landing/upscale-5.5.47525fe6.webp',
    alt: 'Rabbit among orange garden flowers, soft low-resolution photo and the sharp 4K upscale',
  },
];

export const COLORIZE_SAMPLES: CompareSample[] = [
  {
    before: '/landing/colorize-1.144e6229.webp',
    after: '/landing/colorize-1.1.382dd645.webp',
    alt: 'Elderly man in a white vest with a striped towel, black and white scan and the colorized result',
    framing: { zoom: 1.4, focusX: 62, focusY: 46 },
  },
  {
    before: '/landing/colorize-2.bc3a2bd1.webp',
    after: '/landing/colorize-2.2.17d411f3.webp',
    alt: 'Portrait of a woman against a pink and violet backdrop, black and white scan and the colorized result',
  },
  {
    before: '/landing/colorize-3.c7fc4ac1.webp',
    after: '/landing/colorize-3.3.fae5eb85.webp',
    alt: 'Waterfall under a deep blue sky, black and white scan and the colorized result',
  },
  {
    before: '/landing/colorize-4.9a458295.webp',
    after: '/landing/colorize-4.4.496da185.webp',
    alt: 'Close-up of a green lizard, black and white scan and the colorized result',
  },
  {
    before: '/landing/colorize-5.703a3231.webp',
    after: '/landing/colorize-5.5.6ab9b64d.webp',
    alt: 'Woman with a red curled hairstyle in a black jacket, black and white scan and the colorized result',
  },
];

export const REVIVE_SAMPLES: CompareSample[] = [
  {
    before: '/landing/revive-4.5d76e8db.webp',
    after: '/landing/revive-4.4.86f5e93c.webp',
    alt: 'A man and woman with a girl in a white dress on a staircase, faded colour print and the restored result',
    framing: { zoom: 1.8, focusX: 50, focusY: 32 },
  },
  {
    before: '/landing/revive-1.001ae842.webp',
    after: '/landing/revive-1.1.fe6b12b1.webp',
    alt: 'Woman with a lace parasol, grainy sepia print and the restored result',
  },
  {
    before: '/landing/revive-2.6db90260.webp',
    after: '/landing/revive-2.2.f2d26347.webp',
    alt: 'Young woman in a flower wreath, blurred sepia print and the restored result',
  },
  {
    before: '/landing/revive-3.008eb7fc.webp',
    after: '/landing/revive-3.3.5bec0e6b.webp',
    alt: 'Portrait of a man with a moustache and wing collar, soft old print and the restored result',
  },
];

/** The first generated stills in the gallery, shown with their real prompts. */
export const PROMPT_SAMPLES: PromptSample[] = (galleryData as GalleryItem[])
  .slice(0, PROMPT_SAMPLE_COUNT)
  .map(({ url, prompt, aspectRatio }) => ({ url, prompt, aspectRatio }));

/** Single source of real proof samples per tool; landing pages, tool chapters and Examples read it. */
export type SampledFeature =
  | FeatureType.IMAGE
  | FeatureType.UPSCALE
  | FeatureType.COLORIZE
  | FeatureType.REVIVE
  | FeatureType.REMOVE_BG;

export const FEATURE_SAMPLES: Record<SampledFeature, FeatureSamples> = {
  [FeatureType.IMAGE]: { kind: 'prompt', samples: PROMPT_SAMPLES },
  [FeatureType.UPSCALE]: { kind: 'compare', samples: UPSCALE_SAMPLES },
  [FeatureType.COLORIZE]: { kind: 'compare', samples: COLORIZE_SAMPLES },
  [FeatureType.REVIVE]: { kind: 'compare', samples: REVIVE_SAMPLES },
  [FeatureType.REMOVE_BG]: { kind: 'cutout', samples: REMOVE_BG_PAIRS },
};

export interface SamplePreview {
  src: string;
  alt: string;
}

const PROMPT_ALT_MAX = 90;

/** The single "result" image of a sample, for strips, tiles and crops; one rule for every surface. */
export function samplePreview(set: FeatureSamples, index: number): SamplePreview {
  if (set.kind === 'compare') {
    const sample = set.samples[index];
    return { src: sample.after, alt: sample.alt };
  }
  if (set.kind === 'cutout') {
    const pair = set.samples[index];
    return { src: pair.cutout, alt: `${pair.alt}, background removed` };
  }
  const sample = set.samples[index];
  const prompt =
    sample.prompt.length > PROMPT_ALT_MAX
      ? `${sample.prompt.slice(0, PROMPT_ALT_MAX).trimEnd()}…`
      : sample.prompt;
  return { src: sample.url, alt: `Generated image: ${prompt}` };
}

/** One-click source photo offered on an empty tool page. */
export interface SourceSample {
  src: string;
  /** Short subject, e.g. "Hummingbird feeding at a pink flower". */
  label: string;
}

export const SOURCE_SAMPLE_COUNT = 3;

type SourceSampledFeature =
  | FeatureType.UPSCALE
  | FeatureType.COLORIZE
  | FeatureType.REVIVE
  | FeatureType.REMOVE_BG;

/** The "before" photos of a tool's landing samples: real inputs a user could have uploaded. */
export function sourceSamples(feature: SourceSampledFeature): SourceSample[] {
  const set = FEATURE_SAMPLES[feature];
  if (set.kind === 'cutout') {
    return set.samples.slice(0, SOURCE_SAMPLE_COUNT).map((pair) => ({
      src: pair.original,
      label: pair.alt,
    }));
  }
  if (set.kind === 'compare') {
    return set.samples.slice(0, SOURCE_SAMPLE_COUNT).map((sample) => ({
      src: sample.before,
      label: sample.alt.split(',')[0],
    }));
  }
  return [];
}
