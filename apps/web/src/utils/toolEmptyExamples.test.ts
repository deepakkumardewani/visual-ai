import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { TOOL_EMPTY_EXAMPLES } from '@/utils/toolEmptyExamples';
import { TRANSFORM_FEATURES } from '@/utils/transformFeatures';

const PUBLIC_DIR = resolve(__dirname, '../../public');

describe('TOOL_EMPTY_EXAMPLES', () => {
  it.each(TRANSFORM_FEATURES)('%s has a complete example whose files exist', (feature) => {
    const example = TOOL_EMPTY_EXAMPLES[feature];
    expect(example.steps).toHaveLength(3);
    expect(example.caption).toBeTruthy();
    for (const url of [example.before, example.after]) {
      expect(existsSync(resolve(PUBLIC_DIR, url.slice(1)))).toBe(true);
    }
  });
});
