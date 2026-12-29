/** How closely the result keeps to the sketch. No model takes this as a field, so it is worded. */
export const SKETCH_STRENGTHS = [
  { label: 'Loose', guidance: 'Use the reference sketch as loose inspiration for the scene.' },
  { label: 'Balanced', guidance: 'Use the reference sketch as composition guide.' },
  {
    label: 'Close',
    guidance: 'Follow the lines, shapes and placement of the reference sketch closely.',
  },
] as const;

export const DEFAULT_SKETCH_STRENGTH = 1;

export function withSketchGuidance(prompt: string, strength: number): string {
  const { guidance } = SKETCH_STRENGTHS[strength] ?? SKETCH_STRENGTHS[DEFAULT_SKETCH_STRENGTH];
  return `${guidance} ${prompt}`;
}

/** The words the user typed, without the guidance added in front of them. */
export function stripSketchGuidance(prompt: string): string {
  const added = SKETCH_STRENGTHS.find(({ guidance }) => prompt.startsWith(guidance));
  return added ? prompt.slice(added.guidance.length).trimStart() : prompt;
}
