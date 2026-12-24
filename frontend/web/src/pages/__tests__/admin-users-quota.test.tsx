import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { adminApi } from '@/lib/api/admin'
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

describe('AdminUsersPage quota', () => {
  test('does not submit a zero quota when the input is empty', async () => {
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
    vi.mocked(adminApi.setQuota).mockResolvedValue({
      limitBytes: '0',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '0',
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

    const open = Array.from(document.querySelectorAll('button')).find(
      (item) => item.textContent === '调整配额',
    )
    expect(open).toBeTruthy()
    await act(async () => {
      open?.click()
    })

    const save = Array.from(document.querySelectorAll('button')).find(
      (item) => item.textContent === '保存配额',
    )
    expect(save).toBeTruthy()
    await act(async () => {
      save?.click()
    })

    expect(adminApi.setQuota).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('请输入有效的配额')
  })

  test('does not submit a zero quota when the input is invalid', async () => {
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

    const open = Array.from(document.querySelectorAll('button')).find(
      (item) => item.textContent === '调整配额',
    )
    await act(async () => {
      open?.click()
    })

    const input = document.querySelector('#quota-input')
    expect(input).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      const field = input as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        field,
        'not-a-size',
      )
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect((document.querySelector('#quota-input') as HTMLInputElement).value).toBe('not-a-size')

    const save = Array.from(document.querySelectorAll('button')).find(
      (item) => item.textContent === '保存配额',
    )
    await act(async () => {
      save?.click()
    })

    expect(adminApi.setQuota).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('请输入有效的配额')
  })
})
