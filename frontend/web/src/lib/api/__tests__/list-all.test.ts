import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { requestUrl } from '@/lib/request-url'
import { adminApi } from '../admin'
import { apiClient } from '../client'
import { filesApi, publicationsApi } from '../files'
import { notificationsApi } from '../notifications'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('full list collection', () => {
  test('filesApi.listAll follows nextCursor for a folder', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(requestUrl(input), 'http://local.test')
      expect(url.pathname).toBe('/api/v1/files')
      expect(url.searchParams.get('parentId')).toBe('null')
      if (url.searchParams.get('cursor') === 'files-2') {
        return json({
          items: [{ id: 'file-2', name: 'b.txt', type: 'file', currentVersion: null }],
          nextCursor: null,
        })
      }
      return json({
        items: [{ id: 'file-1', name: 'a.txt', type: 'file', currentVersion: null }],
        nextCursor: 'files-2',
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    apiClient.setAuthHandlers({
      getToken: () => 'session',
      refreshSession: async () => 'session',
      onAuthError: () => undefined,
    })

    const items = await filesApi.listAll({ parentId: null })
    expect(items.map((item) => item.id)).toEqual(['file-1', 'file-2'])
  })

  test('publicationsApi.listAll follows nextCursor', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(requestUrl(input), 'http://local.test')
      expect(url.pathname).toBe('/api/v1/publications')
      if (url.searchParams.get('cursor') === 'pub-2') {
        return json({
          items: [{ id: 'pub-2', slug: 'tool-b', status: 'published' }],
          nextCursor: null,
        })
      }
      return json({
        items: [{ id: 'pub-1', slug: 'tool-a', status: 'published' }],
        nextCursor: 'pub-2',
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const items = await publicationsApi.listAll()
    expect(items.map((item) => item.id)).toEqual(['pub-1', 'pub-2'])
  })

  test('adminApi.listAllUsers follows page numbers until total is collected', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(requestUrl(input), 'http://local.test')
      expect(url.pathname).toBe('/api/v1/admin/users')
      const page = url.searchParams.get('page')
      if (page === '2') {
        return json({
          items: [{ id: 'user-2', email: 'b@example.com', role: 'user', quota: null }],
          page: 2,
          pageSize: 100,
          total: 2,
        })
      }
      return json({
        items: [{ id: 'user-1', email: 'a@example.com', role: 'user', quota: null }],
        page: 1,
        pageSize: 100,
        total: 2,
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    apiClient.setAuthHandlers({
      getToken: () => 'session',
      refreshSession: async () => 'session',
      onAuthError: () => undefined,
    })

    const items = await adminApi.listAllUsers()
    expect(items.map((item) => item.id)).toEqual(['user-1', 'user-2'])
  })

  test('notificationsApi.listAll follows page numbers until total is collected', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(requestUrl(input), 'http://local.test')
      expect(url.pathname).toBe('/api/v1/admin/notifications')
      const page = url.searchParams.get('page')
      if (page === '2') {
        return json({
          items: [
            { id: 'n-2', title: '第二页通知', severity: 'info', unread: true, createdAt: '' },
          ],
          page: 2,
          pageSize: 100,
          total: 2,
        })
      }
      return json({
        items: [{ id: 'n-1', title: '第一页通知', severity: 'info', unread: true, createdAt: '' }],
        page: 1,
        pageSize: 100,
        total: 2,
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    apiClient.setAuthHandlers({
      getToken: () => 'session',
      refreshSession: async () => 'session',
      onAuthError: () => undefined,
    })

    const items = await notificationsApi.listAll()
    expect(items.map((item) => item.id)).toEqual(['n-1', 'n-2'])
  })
})
