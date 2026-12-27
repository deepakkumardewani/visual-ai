import type { ModelProvider } from '@/types/primitives';

import prunaLogo from '@/assets/models/prunaai.png';
import bflLogo from '@/assets/providers/bfl.svg';
import bytedanceLogo from '@/assets/providers/bytedance.svg';
import googleLogo from '@/assets/providers/google.svg';
import minimaxLogo from '@/assets/providers/minimax.svg';
import openaiLogo from '@/assets/providers/openai.svg';
import stabilityLogo from '@/assets/providers/stability.svg';
import xaiLogo from '@/assets/providers/xai.svg';

export const KNOWN_PROVIDERS: readonly ModelProvider[] = [
  'openai',
  'google',
  'bfl',
  'bytedance',
  'xai',
  'pruna',
  'zimage',
  'community',
  'recraft',
  'topaz',
  'minimax',
  'inworld',
  'stability',
  'resemble',
  'alibaba',
] as const;

/**
 * Brand marks sourced from Simple Icons (OpenAI, Google) and LobeHub icons
 * (BFL, ByteDance, xAI, Stability AI, MiniMax); Pruna's is the mark the image models already use.
 * Providers without one (Z-Image, Inworld, Alibaba, Resemble and the rest) fall back to the glyph
 * the caller passes, or a lettermark.
 */
const PROVIDER_LOGOS: Partial<Record<ModelProvider, string>> = {
  openai: openaiLogo,
  google: googleLogo,
  bfl: bflLogo,
  bytedance: bytedanceLogo,
  xai: xaiLogo,
  stability: stabilityLogo,
  minimax: minimaxLogo,
  pruna: prunaLogo,
};

const PROVIDER_LABELS: Record<ModelProvider, string> = {
  openai: 'OpenAI',
  google: 'Google',
  bfl: 'BFL',
  bytedance: 'ByteDance',
  xai: 'xAI',
  pruna: 'Pruna',
  zimage: 'Z-Image',
  community: 'Community',
  recraft: 'Recraft',
  topaz: 'Topaz',
  minimax: 'Minimax',
  inworld: 'Inworld',
  stability: 'Stability',
  resemble: 'Resemble',
  alibaba: 'Alibaba',
};

export function isKnownProvider(provider: string): provider is ModelProvider {
  return (KNOWN_PROVIDERS as readonly string[]).includes(provider);
}

export function getProviderLogo(provider: ModelProvider): string | undefined {
  return PROVIDER_LOGOS[provider];
}

export function getProviderLettermark(provider: string): string {
  if (isKnownProvider(provider)) {
    return PROVIDER_LABELS[provider].charAt(0).toUpperCase();
  }
  return provider.charAt(0).toUpperCase() || '?';
}
