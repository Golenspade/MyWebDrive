import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { filesApi } from '@/lib/api/files'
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

describe('FileDetailPage upload', () => {
  test('does not start a second version upload while the first is still running', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () =>
            resolve({
              id: 'ver-2',
              fileId: 'file-1',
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
        <MemoryRouter initialEntries={['/files/file-1']}>
          <Routes>
            <Route path="/files/:fileId" element={<FileDetailPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })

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
      start?.click()
    })

    expect(uploadFile).toHaveBeenCalledTimes(1)
    await act(async () => {
      finishUpload?.()
    })
  })

  test('does not start another version upload after leaving and returning while the first is still running', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () =>
            resolve({
              id: 'ver-2',
              fileId: 'file-1',
              version: 2,
              sizeBytes: '5',
              mimeType: 'text/plain',
              sha256: 'x',
              createdAt: '',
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

    const selectFile = async () => {
      const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
      expect(input).toBeTruthy()
      const selected = new File(['hello'], 'notes-v2.txt', { type: 'text/plain' })
      await act(async () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
        input?.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await selectFile()
    const start = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '上传新版本',
      )
    expect(start()).toBeTruthy()
    await act(async () => {
      start()?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    const back = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '返回文件列表',
    )
    expect(back).toBeTruthy()
    await act(async () => {
      back?.click()
    })
    const openA = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    await selectFile()
    expect(start()).toBeTruthy()
    await act(async () => {
      start()?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    await act(async () => {
      finishUpload?.()
    })
  })

  test('unlocks version upload and refreshes versions after returning while the first upload is finishing', async () => {
    let finishUpload: (() => void) | null = null
    let uploaded = false
    vi.mocked(filesApi.listAllVersions).mockImplementation(async () =>
      uploaded
        ? [
            {
              id: 'ver-2',
              fileId: 'file-finish',
              version: 2,
              sizeBytes: '5',
              mimeType: 'text/plain',
              sha256: 'x',
              createdAt: '',
            },
          ]
        : [
            {
              id: 'ver-1',
              fileId: 'file-finish',
              version: 1,
              sizeBytes: '4',
              mimeType: 'text/plain',
              sha256: 'x',
              createdAt: '',
            },
          ],
    )
    vi.mocked(filesApi.listShares).mockResolvedValue({ items: [] })
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () => {
            uploaded = true
            resolve({
              id: 'ver-2',
              fileId: 'file-finish',
              version: 2,
              sizeBytes: '5',
              mimeType: 'text/plain',
              sha256: 'x',
              createdAt: '',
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

    const selectFile = async () => {
      const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
      expect(input).toBeTruthy()
      const selected = new File(['hello'], 'notes-v2.txt', { type: 'text/plain' })
      await act(async () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
        input?.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await selectFile()
    const start = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '上传新版本',
      ) as HTMLButtonElement | undefined
    expect(start()).toBeTruthy()
    await act(async () => {
      start()?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    const back = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '返回文件列表',
    )
    expect(back).toBeTruthy()
    await act(async () => {
      back?.click()
    })
    const openA = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '打开文件 A',
    )
    expect(openA).toBeTruthy()
    await act(async () => {
      openA?.click()
    })
    await selectFile()
    expect(start()?.disabled).toBe(true)

    await act(async () => {
      finishUpload?.()
    })

    expect(container?.textContent).toContain('v2')
    await selectFile()
    expect(start()?.disabled).toBe(false)
  })
})
