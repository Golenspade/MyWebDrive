import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { adminApi, type UsersResp } from '@/lib/api/admin'
import { useAuthStore } from '@/stores/auth-store'
import { AdminUsersPage } from '../admin-users-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/admin', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/admin')>('@/lib/api/admin')
  return {
    ...actual,
    adminApi: {
      listUsers: vi.fn(),
      previewQuotaPool: vi.fn(),
      setQuota: vi.fn(),
      setRole: vi.fn(),
      rebalanceQuotaPool: vi.fn(),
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
  useAuthStore.setState({ role: null })
  vi.clearAllMocks()
})

function user(id: string, email: string): UsersResp['items'][number] {
  return {
    id,
    name: email,
    email,
    role: 'user',
    status: 'active',
    createdAt: '',
    quota: {
      limitBytes: '1024',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '1024',
    },
  }
}

describe('AdminUsersPage search', () => {
  test('keeps user links available while the pool is pending and after it fails', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.listUsers).mockResolvedValue({
      items: [user('user-ada', 'ada@example.com')],
      page: 1,
      pageSize: 10,
      total: 1,
    })
    let rejectPool!: (error: Error) => void
    vi.mocked(adminApi.previewQuotaPool).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectPool = reject
        }),
    )
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      )
    })

    const link = 'a[href="/admin/users/user-ada"]'
    expect(container.textContent).toContain('正在读取存储池')
    expect(container.querySelector(link)?.textContent).toBe('ada@example.com')
    await act(async () => {
      rejectPool(new Error('pool unavailable'))
    })
    expect(container.textContent).toContain('存储池预览加载失败')
    expect(container.querySelector(link)?.textContent).toBe('ada@example.com')
  })

  test('searches from page 1 after paging forward', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.previewQuotaPool).mockResolvedValue({
      overcommitted: false,
      poolBytes: '1024',
      platformReserveBytes: '0',
      occupiedBytes: '0',
      allocableBytes: '1024',
      allocations: [],
    })
    vi.mocked(adminApi.listUsers).mockImplementation(async ({ q, page } = {}) => {
      if (q === 'ada') {
        return {
          items: page === 1 ? [user('user-ada', 'ada@example.com')] : [],
          page: page ?? 1,
          pageSize: 10,
          total: 1,
        }
      }
      return {
        items: [user(`user-${page ?? 1}`, `page-${page ?? 1}@example.com`)],
        page: page ?? 1,
        pageSize: 10,
        total: 15,
      }
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      )
    })

    expect(container.textContent).toContain('page-1@example.com')

    const next = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '下一页',
    )
    expect(next).toBeTruthy()
    await act(async () => {
      next?.click()
    })
    expect(container.textContent).toContain('page-2@example.com')

    const input = container.querySelector('input[placeholder="搜索邮箱/姓名"]')
    expect(input).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'ada')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(adminApi.listUsers).toHaveBeenLastCalledWith({ q: 'ada', page: 1, pageSize: 10 })
    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).not.toContain('page-2@example.com')
  })

  test('ignores a slower previous search after a newer query returns', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.previewQuotaPool).mockResolvedValue({
      overcommitted: false,
      poolBytes: '1024',
      platformReserveBytes: '0',
      occupiedBytes: '0',
      allocableBytes: '1024',
      allocations: [],
    })
    let resolveSlow: ((value: UsersResp) => void) | null = null
    vi.mocked(adminApi.listUsers).mockImplementation(async ({ q } = {}) => {
      if (q === 'a') {
        return new Promise((resolve) => {
          resolveSlow = resolve
        })
      }
      if (q === 'ada') {
        return {
          items: [user('user-ada', 'ada@example.com')],
          page: 1,
          pageSize: 10,
          total: 1,
        }
      }
      return {
        items: [user('user-1', 'page-1@example.com')],
        page: 1,
        pageSize: 10,
        total: 1,
      }
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      )
    })

    const input = container.querySelector('input[placeholder="搜索邮箱/姓名"]')
    expect(input).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'a')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'ada')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(container.textContent).toContain('ada@example.com')

    await act(async () => {
      resolveSlow?.({
        items: [user('user-a', 'slow@example.com')],
        page: 1,
        pageSize: 10,
        total: 1,
      })
    })

    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).not.toContain('slow@example.com')
  })

  test('clears previous user rows while a new search is still loading', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.previewQuotaPool).mockResolvedValue({
      overcommitted: false,
      poolBytes: '1024',
      platformReserveBytes: '0',
      occupiedBytes: '0',
      allocableBytes: '1024',
      allocations: [],
    })
    let resolveSearch: ((value: UsersResp) => void) | null = null
    vi.mocked(adminApi.listUsers).mockImplementation(async ({ q } = {}) => {
      if (q === 'ada') {
        return new Promise((resolve) => {
          resolveSearch = resolve
        })
      }
      return {
        items: [user('user-1', 'page-1@example.com')],
        page: 1,
        pageSize: 10,
        total: 1,
      }
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      )
    })
    expect(container.textContent).toContain('page-1@example.com')
    expect(container.textContent).toContain('调整配额')

    const input = container.querySelector('input[placeholder="搜索邮箱/姓名"]')
    expect(input).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'ada')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(container.textContent).not.toContain('page-1@example.com')
    expect(container.textContent).not.toContain('调整配额')

    await act(async () => {
      resolveSearch?.({
        items: [user('user-ada', 'ada@example.com')],
        page: 1,
        pageSize: 10,
        total: 1,
      })
    })
    expect(container.textContent).toContain('ada@example.com')
  })

  test('does not let a finished quota rebalance reload the previous search', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.previewQuotaPool).mockResolvedValue({
      overcommitted: false,
      poolBytes: '1024',
      platformReserveBytes: '0',
      occupiedBytes: '0',
      allocableBytes: '1024',
      allocations: [],
    })
    let finishRebalance: (() => void) | null = null
    vi.mocked(adminApi.rebalanceQuotaPool).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishRebalance = () =>
            resolve({
              overcommitted: false,
              poolBytes: '1024',
              platformReserveBytes: '0',
              occupiedBytes: '0',
              allocableBytes: '1024',
              allocations: [],
            })
        }),
    )
    vi.mocked(adminApi.listUsers).mockImplementation(async ({ q } = {}) => {
      if (q === 'ada') {
        return {
          items: [user('user-ada', 'ada@example.com')],
          page: 1,
          pageSize: 10,
          total: 1,
        }
      }
      return {
        items: [user('user-1', 'page-1@example.com')],
        page: 1,
        pageSize: 10,
        total: 1,
      }
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      )
    })
    expect(container.textContent).toContain('page-1@example.com')

    const rebalance = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '按池自动分配',
    )
    expect(rebalance).toBeTruthy()
    await act(async () => {
      rebalance?.click()
    })

    const input = container.querySelector('input[placeholder="搜索邮箱/姓名"]')
    expect(input).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'ada')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).not.toContain('page-1@example.com')

    await act(async () => {
      finishRebalance?.()
    })

    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).not.toContain('page-1@example.com')
  })
})
