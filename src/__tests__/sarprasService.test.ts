import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { sarprasService, SarprasApiError } from '../services/sarprasService';

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      ...(extraHeaders || {}),
    },
  });
}

describe('sarprasService', () => {
  beforeEach(() => {
    sarprasService.clearCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_SARPRAS_PROXY_URL', '');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('calls /api/sarpras/ping without sending API key from browser', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 'ok',
        api_version: 'v1',
        key_name: 'Aplikasi Checklist',
        server_time: '2026-12-11T13:00:00+07:00',
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await sarprasService.ping();

    expect(res.status).toBe('ok');
    expect(res.key_name).toBe('Aplikasi Checklist');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/sarpras/ping');
    expect(init.method).toBe('GET');
    expect(init.headers).not.toHaveProperty('Authorization');
    expect(init.headers).not.toHaveProperty('X-API-Key');
  });

  it('paginates getAllLocations across multiple pages', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: 1, name: 'Ruang A', full_name: 'Kampus 1 - Ruang A', parent_id: null, is_room: true, unit_id: 1, length_m: 4, width_m: 5 }],
          meta: { current_page: 1, per_page: 200, total: 2, last_page: 2 },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: 2, name: 'Ruang B', full_name: 'Kampus 1 - Ruang B', parent_id: null, is_room: true, unit_id: 1, length_m: 4, width_m: 5 }],
          meta: { current_page: 2, per_page: 200, total: 2, last_page: 2 },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const locations = await sarprasService.getAllLocations({ rooms_only: true });

    expect(locations).toHaveLength(2);
    expect(locations.map(l => l.id)).toEqual([1, 2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/sarpras/locations?');
    expect(fetchMock.mock.calls[0][0]).toContain('rooms_only=1');
    expect(fetchMock.mock.calls[0][0]).toContain('page=1');
    expect(fetchMock.mock.calls[1][0]).toContain('page=2');
  });

  it('throws clear SarprasApiError on 401 and 429', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(jsonResponse({ message: 'Unauthenticated' }, 401))
    );

    await expect(sarprasService.ping()).rejects.toMatchObject({
      name: 'SarprasApiError',
      status: 401,
    });

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({ message: 'Too Many Requests' }, 429, { 'retry-after': '30' })
        )
    );

    try {
      await sarprasService.getLocationDetail(17);
      expect.fail('Expected SarprasApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(SarprasApiError);
      const apiErr = err as SarprasApiError;
      expect(apiErr.status).toBe(429);
      expect(apiErr.retryAfter).toBe(30);
    }
  });
});
