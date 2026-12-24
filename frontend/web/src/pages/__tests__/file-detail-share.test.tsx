import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { filesApi } from '@/lib/api/files'
import { FileDetailPage } from '../file-detail-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    filesApi: {
      listAllVersions: vi.fn(),
      listShares: vi.fn(),
      revokeShare: vi.fn(),
      createShare: vi.fn(),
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
  vi.clearAllMocks()
})

describe('FileDetailPage create share', () => {
  test('does not start a second share create while the first is still running', async () => {
    let finishCreate: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(filesApi.createShare).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishCreate = () =>
            resolve({
              id: 'created-share',
              token: 'secret-a',
              expiresAt: null,
              maxDownloads: null,
            })
        }),
    )

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-1']}>
          <Routes>
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })

    const create = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '创建分享',
    )
    expect(create).toBeTruthy()
    await act(async () => {
      create?.click()
      create?.click()
    })

    expect(filesApi.createShare).toHaveBeenCalledTimes(1)
    await act(async () => {
      finishCreate?.()
    })
  })

  test('keeps the one-time share token after switching away and back', async () => {
    let finishCreate: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(filesApi.createShare).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishCreate = () =>
            resolve({
              id: 'created-share',
              token: 'secret-a',
              expiresAt: null,
              maxDownloads: null,
            })
        }),
    )

    function Harness() {
      const navigate = useNavigate()
      return (
        <>
          <button type="button" onClick={() => navigate('/files/file-b')}>
            打开文件 B
          </button>
          <button type="button" onClick={() => navigate('/files/file-1')}>
            打开文件 A
          </button>
          <Routes>
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </>
      )
    }

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-1']}>
          <Harness />
        </MemoryRouter>,
      )
    })

    const create = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '创建分享',
    )
    expect(create).toBeTruthy()
    await act(async () => {
      create?.click()
    })

    const openB = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 B',
    )
    expect(openB).toBeTruthy()
    await act(async () => {
      openB?.click()
    })
    await act(async () => {
      finishCreate?.()
    })
    expect(container.textContent).not.toContain('/s/secret-a')

    const openA = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    expect(container.textContent).toContain('/s/secret-a')
  })

  test('keeps the one-time share token after leaving to the files list and returning', async () => {
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(filesApi.createShare).mockResolvedValue({
      id: 'created-share',
      token: 'secret-list',
      expiresAt: null,
      maxDownloads: null,
    })

    function Harness() {
      const navigate = useNavigate()
      return (
        <>
          <button type="button" onClick={() => navigate('/files')}>
            返回文件列表
          </button>
          <button type="button" onClick={() => navigate('/files/file-1')}>
            打开文件 A
          </button>
          <Routes>
            <Route path="/files" element={<div>文件列表</div>} />
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </>
      )
    }

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-1']}>
          <Harness />
        </MemoryRouter>,
      )
    })

    const create = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '创建分享',
    )
    expect(create).toBeTruthy()
    await act(async () => {
      create?.click()
    })
    expect(container.textContent).toContain('/s/secret-list')

    const back = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '返回文件列表',
    )
    expect(back).toBeTruthy()
    await act(async () => {
      back?.click()
    })
    expect(container.textContent).toContain('文件列表')
    expect(container.textContent).not.toContain('/s/secret-list')

    const openA = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    expect(container.textContent).toContain('/s/secret-list')
  })

  test('does not start another share create after leaving and returning while the first is still running', async () => {
    let finishCreate: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(filesApi.createShare).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishCreate = () =>
            resolve({
              id: 'created-share',
              token: 'secret-reentry',
              expiresAt: null,
              maxDownloads: null,
            })
        }),
    )

    function Harness() {
      const navigate = useNavigate()
      return (
        <>
          <button type="button" onClick={() => navigate('/files')}>
            返回文件列表
          </button>
          <button type="button" onClick={() => navigate('/files/file-1')}>
            打开文件 A
          </button>
          <Routes>
            <Route path="/files" element={<div>文件列表</div>} />
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </>
      )
    }

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-1']}>
          <Harness />
        </MemoryRouter>,
      )
    })

    const create = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '创建分享',
      )
    expect(create()).toBeTruthy()
    await act(async () => {
      create()?.click()
    })
    expect(filesApi.createShare).toHaveBeenCalledTimes(1)

    const back = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '返回文件列表',
    )
    expect(back).toBeTruthy()
    await act(async () => {
      back?.click()
    })
    const openA = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    expect(create()).toBeTruthy()
    await act(async () => {
      create()?.click()
    })
    expect(filesApi.createShare).toHaveBeenCalledTimes(1)

    await act(async () => {
      finishCreate?.()
    })
  })

  test('shows the one-time share link and unlocks create after returning while the first share is finishing', async () => {
    let finishCreate: (() => void) | null = null
    let shareCreated = false
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockImplementation(async () => ({
      items: shareCreated
        ? [
            {
              id: 'share-finish',
              fileId: 'file-finish',
              createdAt: '',
              expiresAt: null,
              maxDownloads: null,
              downloadCount: 0,
              isActive: true,
              updatedAt: '',
            },
          ]
        : [],
    }))
    vi.mocked(filesApi.createShare).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishCreate = () => {
            shareCreated = true
            resolve({
              id: 'created-share',
              token: 'secret-finish',
              expiresAt: null,
              maxDownloads: null,
            })
          }
        }),
    )

    function Harness() {
      const navigate = useNavigate()
      return (
        <>
          <button type="button" onClick={() => navigate('/files')}>
            返回文件列表
          </button>
          <button type="button" onClick={() => navigate('/files/file-finish')}>
            打开文件 A
          </button>
          <Routes>
            <Route path="/files" element={<div>文件列表</div>} />
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </>
      )
    }

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-finish']}>
          <Harness />
        </MemoryRouter>,
      )
    })

    const create = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '创建分享',
      ) as HTMLButtonElement | undefined
    expect(create()).toBeTruthy()
    await act(async () => {
      create()?.click()
    })
    expect(filesApi.createShare).toHaveBeenCalledTimes(1)

    const back = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '返回文件列表',
    )
    expect(back).toBeTruthy()
    await act(async () => {
      back?.click()
    })
    const openA = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    expect(create()?.disabled).toBe(true)

    await act(async () => {
      finishCreate?.()
    })

    expect(container?.textContent).toContain('/s/secret-finish')
    expect(container?.textContent).toContain('下载 0')
    expect(create()?.disabled).toBe(false)
  })
})
