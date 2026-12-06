import { DAILY_CREDITS, SIGNUP_CREDITS } from '@visual-ai/shared';

import { MODELS as CATALOG_MODELS, getFeaturedModels } from '@/utils/models';
import { transformCreditsLabel } from '@/utils/creditCopy';
import galleryData from '@/utils/gallery.json';
import {
  COLORIZE_SAMPLES,
  REMOVE_BG_PAIRS,
  REVIVE_SAMPLES,
  UPSCALE_SAMPLES,
  type CutoutPair,
  type GalleryItem,
} from '@/utils/featureSamples';

export { REMOVE_BG_PAIRS };
export type { CutoutFraming, CutoutPair, GalleryItem } from '@/utils/featureSamples';

/** Single source for the free-credits promise so the hero and final CTA cannot drift. */
export const FREE_CREDITS_COPY = `${SIGNUP_CREDITS} free credits to keep, plus ${DAILY_CREDITS.free} more each day that reset daily. No card needed.`;

export interface ToolChapter {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
  ctaLabel: string;
  ctaTo: string;
  /**
   * 'gallery' chapters render a generated-image cluster, 'compare' a before/after slider,
   * 'cutout' a set of transparent cutouts paired with their originals.
   */
  media: ToolMedia;
}

export type ToolMedia =
  | { kind: 'gallery'; images: string[] }
  | { kind: 'compare'; before: string; after: string }
  | { kind: 'cutout'; pairs: CutoutPair[] };

export interface Stat {
  value: string;
  label: string;
}

export interface Faq {
  question: string;
  answer: string;
}

const STILL_IMAGE_MODEL_COUNT = CATALOG_MODELS.filter(
  (model) => !model.id.startsWith('UPSCALE_'),
).length;

export function getLandingStats(): Stat[] {
  return [
    { value: '500+', label: 'Creators on board' },
    { value: 'Thousands', label: 'Images rendered' },
    { value: String(STILL_IMAGE_MODEL_COUNT), label: 'Still-image models' },
  ];
}

export const STATS: Stat[] = getLandingStats();

const galleryItems = galleryData as GalleryItem[];

/** A curated slice of real generated images for the showcase wall. */
export const SHOWCASE: GalleryItem[] = galleryItems.slice(0, 12);

export const TOOLS: ToolChapter[] = [
  {
    id: 'generate',
    eyebrow: 'Text to image',
    title: 'Words in. Images out.',
    body: 'Type a prompt and pick a model for drafts or fidelity — Google, OpenAI, xAI, ByteDance, and Black Forest Labs. Prompt adherence tight enough that your first try is usually your last.',
    points: [
      'Fast drafts through studio-quality models, across labs',
      'Seven aspect ratios — square to cinematic 21:9',
      'Up to four variations per prompt',
    ],
    ctaLabel: 'Start generating',
    ctaTo: '/text-to-image',
    media: {
      kind: 'gallery',
      images: galleryItems.slice(0, 3).map((item) => item.url),
    },
  },
  {
    id: 'upscale',
    eyebrow: 'Upscale',
    title: 'More pixels. No blur.',
    body: 'Take a low-res image to 4K — edges rebuilt, texture recovered, the detail that bicubic scaling smears back where it belongs.',
    points: [
      'Output up to 4K resolution',
      'Preserves texture and clean edges',
      'Export as JPG, PNG, or WebP',
    ],
    ctaLabel: 'Try the upscaler',
    ctaTo: '/image-upscaler',
    media: { kind: 'compare', before: UPSCALE_SAMPLES[0].before, after: UPSCALE_SAMPLES[0].after },
  },
  {
    id: 'colorize',
    eyebrow: 'Colorize',
    title: 'Color that fits the era.',
    body: 'Give monochrome photos natural, period-appropriate color — skin tones, fabric, and skies that look like they were always there.',
    points: [
      'Natural, era-appropriate tones',
      'Made for archival and family photos',
      'Basic and advanced modes',
    ],
    ctaLabel: 'Colorize a photo',
    ctaTo: '/colorize-photo',
    media: {
      kind: 'compare',
      before: COLORIZE_SAMPLES[0].before,
      after: COLORIZE_SAMPLES[0].after,
    },
  },
  {
    id: 'revive',
    eyebrow: 'Restore',
    title: 'Rescue the ones that matter.',
    body: 'Scratches, fading, torn edges — the damage that makes old prints heartbreaking. Revive removes it and brings back what age took.',
    points: [
      'Removes scratches, creases, and noise',
      'Recovers faded faces and detail',
      'Built for irreplaceable originals',
    ],
    ctaLabel: 'Revive a photo',
    ctaTo: '/photo-restorer',
    media: { kind: 'compare', before: REVIVE_SAMPLES[0].before, after: REVIVE_SAMPLES[0].after },
  },
  {
    id: 'remove-bg',
    eyebrow: 'Background',
    title: 'Subject in. Backdrop out.',
    body: 'Isolate a person or product for listings and composites. Download a transparent PNG without a desktop cutout tool.',
    points: [
      'Transparent PNG export',
      `${transformCreditsLabel('remove_bg')} per image`,
      'Same studio as generate and restore',
    ],
    ctaLabel: 'Remove a background',
    ctaTo: '/remove-background',
    media: { kind: 'cutout', pairs: REMOVE_BG_PAIRS },
  },
];

export function toolBySeoPath(path: string): ToolChapter | undefined {
  return TOOLS.find((tool) => tool.ctaTo === path);
}

/** Featured still-image models for marketing — not the full catalog. */
export const MODELS = getFeaturedModels();
export { getFeaturedModels };

export const FAQS: Faq[] = [
  {
    question: 'Is there really a free plan?',
    answer: `Yes. Every new account gets ${SIGNUP_CREDITS} persistent credits plus ${DAILY_CREDITS.free} daily credits (unused daily credits reset). Generate, upscale, colorize, restore, and remove backgrounds — no card and no subscription required to start.`,
  },
  {
    question: 'How do credits work?',
    answer: `Each generation or edit spends credits. You get ${SIGNUP_CREDITS} persistent credits that stay on the account, plus ${DAILY_CREDITS.free} daily credits that reset unused at the end of the day. Purchased credits never expire.`,
  },
  {
    question: 'Which models can I use?',
    answer:
      'Still-image models from Google, OpenAI, xAI, ByteDance, and Black Forest Labs, plus upscalers and utilities like colorize, restore, and background removal. See per-model costs on /pricing#model-costs.',
  },
  {
    question: 'What formats can I download?',
    answer:
      'All accounts can download in JPG, PNG, and WebP. Choose the format that works best for your needs.',
  },
  {
    question: 'Can I restore old or black-and-white photos?',
    answer:
      'Yes. Colorize adds believable color to monochrome images, and Revive repairs scratches, fading, and creases on damaged prints.',
  },
  {
    question: 'Do I need a subscription?',
    answer:
      'No. You can use Visual AI on the free tier, add an optional Pro monthly subscription, or buy one-off credit packs whose credits never expire.',
  },
];

export interface NavLink {
  label: string;
  href: string;
}

export const NAV_LINKS: NavLink[] = [
  { label: 'Tools', href: '#tools' },
  { label: 'Showcase', href: '#showcase' },
  { label: 'Models', href: '#models' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

/** Product pages carry only anchors that exist there: the steps section and the FAQ. */
export function featureNavLinks(feature: string): NavLink[] {
  return [
    { label: 'How it works', href: `#how-${feature}` },
    { label: 'FAQ', href: '#faq' },
  ];
}

export const HERO_IMAGE = '/landing/hero.0053f405.webp';
