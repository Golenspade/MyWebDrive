import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { ApiClient } from '../client'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ApiClient 401 refresh replay', () => {
  test('refreshes once and retries the original request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'file-1' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const client = new ApiClient()
    let token = 'stale-token'
    const refreshSession = vi.fn(async () => {
      token = 'fresh-token'
      return token
    })
    client.setAuthHandlers({
      getToken: () => token,
      refreshSession,
      onAuthError: vi.fn(),
    })

    await expect(client.get<{ id: string }>('/files')).resolves.toEqual({ id: 'file-1' })
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ credentials: 'include' })
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer stale-token',
    )
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer fresh-token',
    )
  })

  test('does not refresh the session when a storage grant request returns 401', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'grant expired' } }), {
        status: 401,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const client = new ApiClient()
    const refreshSession = vi.fn(async () => 'fresh-token')
    const onAuthError = vi.fn()
    client.setAuthHandlers({
      getToken: () => 'session-token',
      refreshSession,
      onAuthError,
    })

    await expect(
      client.raw('/storage/objects/obj-1', {
        headers: { Authorization: 'Bearer download-grant' },
      }),
    ).rejects.toMatchObject({ status: 401 })
    expect(refreshSession).not.toHaveBeenCalled()
    expect(onAuthError).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer download-grant',
    )
  })
})
