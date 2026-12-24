import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { filesApi, type FileVersion, type Share } from '@/lib/api/files'
import { uploadFile } from '@/lib/upload/upload-file'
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

vi.mock('@/lib/upload/upload-file', () => ({
  uploadFile: vi.fn(),
}))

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

function version(fileId: string, versionNumber: number): FileVersion {
  return {
    id: `${fileId}-v${versionNumber}`,
    fileId,
    version: versionNumber,
    sizeBytes: '4',
    mimeType: 'text/plain',
    sha256: 'x',
    createdAt: '2026-12-24T00:00:00.000Z',
  }
}

function share(fileId: string, downloadCount: number): Share {
  return {
    id: `${fileId}-share`,
    fileId,
    expiresAt: null,
    maxDownloads: null,
    downloadCount,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  }
}

function Harness() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/files/file-b')}>
        打开文件 B
      </button>
      <Routes>
        <Route path="/files/:fileId" element={<FileDetailPage />} />
      </Routes>
    </>
  )
}

describe('FileDetailPage stale load', () => {
  test('keeps the current file detail after a slower previous file returns', async () => {
    let resolveFileA: ((items: FileVersion[]) => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockImplementation(async (fileId) => {
      if (fileId === 'file-a') {
        return new Promise((resolve) => {
          resolveFileA = resolve
        })
      }
      return [version('file-b', 2)]
    })
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-a']}>
          <Harness />
        </MemoryRouter>,
      )
    })

    const openB = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 B',
    )
    expect(openB).toBeTruthy()
    await act(async () => {
      openB?.click()
    })
    expect(container.textContent).toContain('v2')

    await act(async () => {
      resolveFileA?.([version('file-a', 1)])
    })

    expect(container.textContent).toContain('v2')
    expect(container.textContent).not.toContain('v1')
  })

  test('clears leftover file detail state when switching to another file', async () => {
    let resolveFileB: ((items: FileVersion[]) => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockImplementation(async (fileId) => {
      if (fileId === 'file-b') {
        return new Promise((resolve) => {
          resolveFileB = resolve
        })
      }
      return [version('file-a', 1)]
    })
    vi.mocked(filesApi.listShares).mockImplementation(async (fileId) => {
      if (fileId === 'file-a') return { items: [share('file-a', 17)] }
      return { items: [] }
    })
    vi.mocked(filesApi.createShare).mockResolvedValue({
      id: 'created-share',
      token: 'secret-a',
      expiresAt: null,
      maxDownloads: null,
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-a']}>
          <Harness />
        </MemoryRouter>,
      )
    })
    expect(container.textContent).toContain('v1')
    expect(container.textContent).toContain('下载 17')

    const password = container.querySelector('#share-password') as HTMLInputElement | null
    expect(password).toBeInstanceOf(HTMLInputElement)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        password,
        'file-a-pass',
      )
      password?.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const input = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input).toBeTruthy()
    const selected = new File(['hello'], 'notes-v2.txt', { type: 'text/plain' })
    await act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
      input?.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const create = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '创建分享',
    )
    expect(create).toBeTruthy()
    await act(async () => {
      create?.click()
    })
    expect(container.textContent).toContain('/s/secret-a')

    const openB = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 B',
    )
    expect(openB).toBeTruthy()
    await act(async () => {
      openB?.click()
    })

    expect(container.textContent).not.toContain('v1')
    expect(container.textContent).not.toContain('下载 17')
    expect(container.textContent).not.toContain('/s/secret-a')
    expect((container.querySelector('#share-password') as HTMLInputElement | null)?.value).toBe('')
    expect(container.textContent).not.toContain('notes-v2.txt')

    await act(async () => {
      resolveFileB?.([version('file-b', 2)])
    })
    expect(container.textContent).toContain('v2')
  })

  test('ignores a finished share create after switching to another file', async () => {
    let finishCreate: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockImplementation(async (fileId) => {
      if (fileId === 'file-b') return [version('file-b', 2)]
      return [version('file-a', 1)]
    })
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
        <MemoryRouter initialEntries={['/files/file-a']}>
          <Harness />
        </MemoryRouter>,
      )
    })
    expect(container.textContent).toContain('v1')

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
    expect(container.textContent).toContain('v2')

    await act(async () => {
      finishCreate?.()
    })

    expect(container.textContent).toContain('v2')
    expect(container.textContent).not.toContain('v1')
    expect(container.textContent).not.toContain('/s/secret-a')
  })

  test('ignores a finished version upload after switching to another file', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockImplementation(async (fileId) => {
      if (fileId === 'file-b') return [version('file-b', 2)]
      return [version('file-a', 1)]
    })
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () =>
            resolve({
              id: 'file-a-v2',
              fileId: 'file-a',
              version: 2,
              sizeBytes: '5',
              mimeType: 'text/plain',
              sha256: 'x',
              createdAt: '',
            })
        }),
    )

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <MemoryRouter initialEntries={['/files/file-a']}>
          <Harness />
        </MemoryRouter>,
      )
    })
    expect(container.textContent).toContain('v1')

    const input = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input).toBeTruthy()
    const selected = new File(['hello'], 'notes-v2.txt', { type: 'text/plain' })
    await act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
      input?.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const start = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '上传新版本',
    )
    expect(start).toBeTruthy()
    await act(async () => {
      start?.click()
    })

    const openB = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '打开文件 B',
    )
    expect(openB).toBeTruthy()
    await act(async () => {
      openB?.click()
    })
    expect(container.textContent).toContain('v2')

    await act(async () => {
      finishUpload?.()
    })

    expect(container.textContent).toContain('v2')
    expect(container.textContent).not.toContain('v1')
  })
})
