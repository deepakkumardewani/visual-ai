/** `1 model`, `3 models`: count plus the noun, with a regular `s` plural. */
export function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
