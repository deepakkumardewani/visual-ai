/**
 * The two phases a pending generation shows. `starting` covers the gap between submit and the
 * first progress event (the job is queued or the provider is booting); `processing` starts once
 * the API reports work under way.
 */
export type PendingPhase = 'starting' | 'processing';

export const JOB_STATUS = {
  PROCESSING: 'processing',
} as const;

/** Display copy for the job statuses the progress stream can report. */
const JOB_STATUS_LABELS: Readonly<Record<string, string>> = {
  queued: 'Queued',
  starting: 'Starting',
  processing: 'Processing',
};

function hasProgress(progress: number | null | undefined): progress is number {
  return typeof progress === 'number' && Number.isFinite(progress);
}

export function pendingPhase(
  status: string | null | undefined,
  progress: number | null | undefined,
): PendingPhase {
  if (status === JOB_STATUS.PROCESSING || hasProgress(progress)) return 'processing';
  return 'starting';
}

/** "processing" → "Processing"; an unknown status is shown capitalised rather than dropped. */
export function jobStatusLabel(status: string | null | undefined): string | null {
  const trimmed = status?.trim();
  if (!trimmed) return null;
  return JOB_STATUS_LABELS[trimmed] ?? `${trimmed[0].toUpperCase()}${trimmed.slice(1)}`;
}
