import type {
  AdminFlagDto,
  AdminFlagResponse,
  AdminFlagsResponse,
  SetFlagRequest,
} from '@visual-ai/shared';

import { useFetch } from '@/composables/useFetch';
import type { ApiResult } from '@/types/feedback';
import { toResult } from '@/utils/apiResult';
import { createLogger } from '@/utils/logger';

const log = createLogger('admin-flags');

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const NETWORK_FAILURE: ApiResult<never> = { ok: false, status: 0 };

export async function fetchAdminFlags(): Promise<ApiResult<AdminFlagDto[]>> {
  try {
    const result = await toResult(useFetch('/admin/flags').json<AdminFlagsResponse>(), {
      label: 'admin flags list',
      log,
    });
    return result.ok ? { ok: true, data: result.data.flags } : result;
  } catch (error) {
    log.warn('admin flags list threw', { error });
    return NETWORK_FAILURE;
  }
}

export async function updateAdminFlag(
  key: string,
  enabled: boolean,
): Promise<ApiResult<AdminFlagDto>> {
  const body: SetFlagRequest = { enabled };
  try {
    const result = await toResult(
      useFetch(`/admin/flags/${encodeURIComponent(key)}`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      }).json<AdminFlagResponse>(),
      { label: 'admin flag update', log },
    );
    return result.ok ? { ok: true, data: result.data.flag } : result;
  } catch (error) {
    log.warn('admin flag update threw', { error, key });
    return NETWORK_FAILURE;
  }
}
