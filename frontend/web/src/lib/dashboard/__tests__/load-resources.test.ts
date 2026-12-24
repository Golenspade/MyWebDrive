import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { apiClient } from '@/lib/api/client'
import { requestUrl } from '@/lib/request-url'
import { loadDashboardResources } from '../load-resources'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('dashboard resources', () => {
  test('keeps business analytics when system health fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input)
        if (url.includes('/admin/dashboard/business')) {
          return new Response(
            JSON.stringify({
              range: { kind: '7d', timezone: 'Asia/Shanghai', start: '', end: '' },
              generatedAt: '2026-12-23T00:00:00.000Z',
              coverage: { uploadsFrom: null, downloadsFrom: null, complete: true },
              totals: { totalUsers: '1', liveFiles: '2', committedStorageBytes: '3' },
              activity: {
                uploads: { count: '0', bytes: '0', series: [] },
                downloads: { count: '0', bytes: '0', series: [] },
                activeUsers: { count: '0', series: [] },
              },
              freshness: { readModelUpdatedAt: null, lagSeconds: null },
            }),
            { status: 200 },
          )
        }
        return new Response(
          JSON.stringify({ error: { code: 'PROM', message: 'prometheus down' } }),
          { status: 503, statusText: 'Unavailable' },
        )
      }),
    )
    apiClient.setAuthHandlers({
      getToken: () => 'admin',
      refreshSession: async () => 'admin',
      onAuthError: () => undefined,
    })

    const result = await loadDashboardResources('7d')
    expect(result.business.status).toBe('ready')
    expect(result.business.data?.totals.totalUsers).toBe('1')
    expect(result.system.status).toBe('unavailable')
    expect(result.system.error).toContain('prometheus down')
  })
})
