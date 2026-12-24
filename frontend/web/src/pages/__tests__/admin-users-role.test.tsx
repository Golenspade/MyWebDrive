import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { adminApi } from '@/lib/api/admin'
import { useAuthStore } from '@/stores/auth-store'
import { AdminUsersPage } from '../admin-users-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
HTMLElement.prototype.scrollIntoView = () => undefined
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.releasePointerCapture = () => undefined
HTMLElement.prototype.setPointerCapture = () => undefined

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

describe('AdminUsersPage role', () => {
  test('shows a visible error when changing a role fails', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.listUsers).mockResolvedValue({
      items: [
        {
          id: 'user-1',
          name: 'Ada',
          email: 'ada@example.com',
          role: 'user',
          status: 'active',
          createdAt: '',
          quota: {
            limitBytes: '1024',
            reservedBytes: '0',
            committedBytes: '0',
            availableBytes: '1024',
          },
        },
      ],
      page: 1,
      pageSize: 10,
      total: 1,
    })
    vi.mocked(adminApi.previewQuotaPool).mockResolvedValue({
      overcommitted: false,
      poolBytes: '1024',
      platformReserveBytes: '0',
      occupiedBytes: '0',
      allocableBytes: '1024',
      allocations: [],
    })
    vi.mocked(adminApi.setRole).mockRejectedValue(new Error('角色更新失败'))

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

    const trigger = document.querySelector('[aria-label="修改 ada@example.com 的角色"]')
    expect(trigger).toBeTruthy()
    await act(async () => {
      trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    const option = Array.from(document.querySelectorAll('[role="option"]')).find(
      (item) => item.textContent === 'admin',
    )
    expect(option).toBeTruthy()
    await act(async () => {
      option?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      option?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(container.textContent).toContain('角色更新失败')
  })
})
