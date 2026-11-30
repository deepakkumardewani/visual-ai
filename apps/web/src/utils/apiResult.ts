import type { ApiResult } from '@/types/feedback';
import type { Logger } from '@/utils/logger';

type FetchRefs<T> = {
  data: { value: T | null };
  error: { value: unknown };
  statusCode: { value: number | null };
};

/** `useFetch` never throws: errors land in refs, so every call funnels through this. */
export async function toResult<T>(
  request: PromiseLike<FetchRefs<T>>,
  { label, log }: { label: string; log: Logger },
): Promise<ApiResult<T>> {
  const { data, error, statusCode } = await request;
  if (error.value || data.value === null) {
    const status = statusCode.value ?? 0;
    log.warn(`${label} failed`, { status });
    return { ok: false, status };
  }
  return { ok: true, data: data.value };
}
