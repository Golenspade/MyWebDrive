import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { notificationsApi } from '@/lib/api/notifications'
import { useAuthStore } from '@/stores/auth-store'
import { AdminNotificationsPage } from '../admin-notifications-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/notifications', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/api/notifications')>('@/lib/api/notifications')
  return {
    ...actual,
    notificationsApi: {
      list: vi.fn(),
      listAll: vi.fn(),
      markRead: vi.fn(),
    },
  }
})

let root: Root | null = null
let container: HTMLDivElement | null = null

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  container?.remove()
  root = null
  container = null
  useAuthStore.setState({ accessToken: null })
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function renderPage() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(<AdminNotificationsPage />)
  })
}

function notification(id: string, title: string, unread = false) {
  return {
    id,
    title,
    severity: 'info' as const,
    unread,
    createdAt: '',
  }
}

describe('AdminNotificationsPage', () => {
  test('shows notifications from later pages', async () => {
    vi.mocked(notificationsApi.list).mockImplementation(async (query = {}) => {
      if (query.page === 2) {
        return {
          items: [notification('n-21', '第二页通知')],
          page: 2,
          pageSize: 20,
          total: 21,
        }
      }
      return {
        items: Array.from({ length: 20 }, (_, index) =>
          notification(`n-${index + 1}`, `通知 ${index + 1}`),
        ),
        page: 1,
        pageSize: 20,
        total: 21,
      }
    })
    vi.mocked(notificationsApi.listAll).mockResolvedValue([
      ...Array.from({ length: 20 }, (_, index) =>
        notification(`n-${index + 1}`, `通知 ${index + 1}`),
      ),
      notification('n-21', '第二页通知'),
    ])

    await renderPage()

    expect(container?.textContent).toContain('共 21 条')
    expect(container?.textContent).toContain('第二页通知')
  })

  test('shows a visible error when marking a notification read fails', async () => {
    vi.mocked(notificationsApi.list).mockResolvedValue({
      items: [notification('n-1', '未读通知', true)],
      page: 1,
      pageSize: 20,
      total: 1,
    })
    vi.mocked(notificationsApi.listAll).mockResolvedValue([notification('n-1', '未读通知', true)])
    vi.mocked(notificationsApi.markRead).mockRejectedValue(new Error('标记失败'))

    await renderPage()
    const button = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '标为已读',
    )
    expect(button).toBeTruthy()

    await act(async () => {
      button?.click()
    })

    expect(container?.textContent).toContain('标记失败')
  })

  test('shows a visible error and stops live updates when the notification stream fails', async () => {
    useAuthStore.setState({ accessToken: 'token-1' })
    vi.mocked(notificationsApi.listAll).mockResolvedValue([notification('n-1', '未读通知', true)])
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: 'stream unavailable' }), { status: 503 }),
        ),
    )

    await renderPage()
    const live = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '开启实时更新',
    )
    expect(live).toBeTruthy()

    await act(async () => {
      live?.click()
    })

    expect(container?.textContent).toContain('stream unavailable')
    expect(container?.textContent).toContain('开启实时更新')
    expect(container?.textContent).not.toContain('停止实时更新')
  })

  test('ignores a slower previous notification list after a newer refresh returns', async () => {
    let resolveSlow: ((items: ReturnType<typeof notification>[]) => void) | null = null
    let calls = 0
    vi.mocked(notificationsApi.listAll).mockImplementation(async () => {
      calls += 1
      if (calls === 1) {
        return new Promise((resolve) => {
          resolveSlow = resolve
        })
      }
      return [notification('n-new', '最新通知')]
    })

    await renderPage()
    const refresh = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '刷新',
    )
    expect(refresh).toBeTruthy()
    await act(async () => {
      refresh?.click()
    })
    expect(container?.textContent).toContain('最新通知')

    await act(async () => {
      resolveSlow?.([notification('n-old', '过期通知')])
    })

    expect(container?.textContent).toContain('最新通知')
    expect(container?.textContent).not.toContain('过期通知')
  })
})
