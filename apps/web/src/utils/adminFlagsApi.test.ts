import { beforeEach, describe, expect, it, vi } from 'vitest';

const { useFetchMock } = vi.hoisted(() => ({ useFetchMock: vi.fn() }));
vi.mock('@/composables/useFetch', () => ({ useFetch: useFetchMock }));

import { fetchAdminFlags, updateAdminFlag } from '@/utils/adminFlagsApi';

function respond(data: unknown, { status = 200, error = null as unknown } = {}) {
  return {
    json: () =>
      Promise.resolve({
        data: { value: data },
        error: { value: error },
        statusCode: { value: status },
      }),
  };
}

describe('adminFlagsApi', () => {
  beforeEach(() => {
    useFetchMock.mockReset();
  });

  it('unwraps the flags list', async () => {
    useFetchMock.mockReturnValue(respond({ flags: [{ key: 'song' }] }));
    await expect(fetchAdminFlags()).resolves.toEqual({ ok: true, data: [{ key: 'song' }] });
    expect(useFetchMock).toHaveBeenCalledWith('/admin/flags');
  });

  it('PATCHes the enabled state and unwraps the flag', async () => {
    useFetchMock.mockReturnValue(respond({ flag: { key: 'image-watermark', enabled: true } }));
    const result = await updateAdminFlag('image-watermark', true);
    expect(result).toEqual({ ok: true, data: { key: 'image-watermark', enabled: true } });
    const [url, init] = useFetchMock.mock.calls[0]!;
    expect(url).toBe('/admin/flags/image-watermark');
    expect(init).toMatchObject({ method: 'PATCH', body: JSON.stringify({ enabled: true }) });
  });

  it('returns the HTTP status on failure', async () => {
    useFetchMock.mockReturnValue(respond(null, { status: 403, error: new Error('Forbidden') }));
    await expect(updateAdminFlag('song', false)).resolves.toEqual({ ok: false, status: 403 });
  });

  it('turns a thrown request into a network failure', async () => {
    useFetchMock.mockImplementation(() => {
      throw new Error('boom');
    });
    await expect(fetchAdminFlags()).resolves.toEqual({ ok: false, status: 0 });
  });
});
