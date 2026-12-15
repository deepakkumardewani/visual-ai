/** Time-code formatting shared by TimeCode.vue and non-SFC modules (specs cannot import named exports from a .vue file under type-aware lint). */
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

const pad = (value: number) => String(value).padStart(2, '0');

/** Whole, non-negative seconds; non-finite or negative input reads as 0. */
export function wholeSeconds(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
}

/** m:ss, or h:mm:ss once past an hour; non-finite or negative input reads as 0:00. */
export function formatTimeCode(seconds: number): string {
  const total = wholeSeconds(seconds);
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const secs = total % SECONDS_PER_MINUTE;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/** Spoken position for a seek slider's aria-valuetext, e.g. "1:02 of 3:10". */
export function formatTimeCodeOf(elapsed: number, total: number): string {
  return `${formatTimeCode(elapsed)} of ${formatTimeCode(total)}`;
}
