import { requestUrl } from '@/lib/request-url'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('auth store session lifetime', () => {
  test('does not revive a session from a refresh that finishes after logout', async () => {
    let resolveRefresh: ((value: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = requestUrl(input)
        if (url.endsWith('/auth/refresh')) {
          return new Promise<Response>((resolve) => {
            resolveRefresh = resolve
          })
        }
        if (url.endsWith('/auth/logout')) {
          return Promise.resolve(new Response(null, { status: 204 }))
        }
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'unexpected' }), { status: 500 }),
        )
      }),
    )

    const { useAuthStore, resetAuthRuntimeForTests } = await import('../auth-store')
    resetAuthRuntimeForTests()
    const bootstrap = useAuthStore.getState().bootstrap()
    await vi.waitFor(() => {
      expect(resolveRefresh).toBeTypeOf('function')
    })
    const logout = useAuthStore.getState().logout()
    resolveRefresh?.(
      new Response(JSON.stringify({ accessToken: 'late-token', expiresInSeconds: 60 }), {
        status: 200,
      }),
    )
    await Promise.allSettled([bootstrap, logout])
    expect(useAuthStore.getState().accessToken).toBeNull()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })
})
