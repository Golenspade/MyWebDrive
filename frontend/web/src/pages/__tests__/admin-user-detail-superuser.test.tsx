import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { adminApi, type AdminUser } from '@/lib/api/admin'
import { filesApi } from '@/lib/api/files'
import { useAuthStore } from '@/stores/auth-store'
import { AdminUserDetailPage } from '../admin-user-detail-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/admin', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/admin')>('@/lib/api/admin')
  return {
    ...actual,
    adminApi: {
      getUser: vi.fn(),
    },
  }
})

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    filesApi: {
      listAllByUserAdmin: vi.fn(),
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

const profile: AdminUser = {
  id: 'user-1',
  name: 'Ada',
  email: 'ada@example.com',
  role: 'user',
  status: 'active',
  createdAt: '',
  quota: {
    limitBytes: '1024',
    reservedBytes: '0',
    committedBytes: '128',
    availableBytes: '896',
  },
}

describe('AdminUserDetailPage superuser', () => {
  test('still shows profile and quota when the user-files endpoint is forbidden', async () => {
    useAuthStore.setState({ role: 'superuser' })
    vi.mocked(adminApi.getUser).mockResolvedValue(profile)
    vi.mocked(filesApi.listAllByUserAdmin).mockRejectedValue(new Error('forbidden'))

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/admin/users/user-1']}>
          <Routes>
            <Route path="/admin/users/:userId" element={<AdminUserDetailPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })

    await act(async () => {
      await Promise.resolve()
    })

    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).toContain('角色：user')
    expect(container.textContent).toContain('状态：active')
    expect(container.textContent).toContain('配额用量')
    expect(container.textContent).not.toContain('forbidden')
    expect(container.textContent).toContain('仅管理员可查看该用户文件')
    expect(filesApi.listAllByUserAdmin).not.toHaveBeenCalled()
  })

  test('loads the user file list for an admin', async () => {
    useAuthStore.setState({ role: 'admin' })
    vi.mocked(adminApi.getUser).mockResolvedValue(profile)
    vi.mocked(filesApi.listAllByUserAdmin).mockResolvedValue([
      {
        id: 'file-1',
        ownerId: 'user-1',
        parentId: null,
        name: 'notes.txt',
        type: 'file',
        currentVersion: {
          id: 'ver-1',
          fileId: 'file-1',
          version: 1,
          sizeBytes: '12',
          mimeType: 'text/plain',
          sha256: 'x',
          createdAt: '',
        },
        createdAt: '',
        updatedAt: '',
      },
    ])

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/admin/users/user-1']}>
          <Routes>
            <Route path="/admin/users/:userId" element={<AdminUserDetailPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })

    await act(async () => {
      await Promise.resolve()
    })

    expect(container.textContent).toContain('ada@example.com')
    expect(container.textContent).toContain('notes.txt')
    expect(filesApi.listAllByUserAdmin).toHaveBeenCalledWith('user-1')
  })
})
