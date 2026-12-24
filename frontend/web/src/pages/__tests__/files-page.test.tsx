import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { filesApi, type FileItem } from '@/lib/api/files'
import { uploadFile } from '@/lib/upload/upload-file'
import { FilesPage } from '../files-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    filesApi: {
      listAll: vi.fn(),
      quota: vi.fn(),
      privateTicket: vi.fn(),
    },
    downloadWithTicket: vi.fn(),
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

function folder(id: string, name: string): FileItem {
  return {
    id,
    ownerId: 'user-1',
    parentId: null,
    name,
    type: 'folder',
    createdAt: '',
    updatedAt: '',
    currentVersion: null,
  }
}

function file(id: string, name: string, parentId: string | null): FileItem {
  return {
    id,
    ownerId: 'user-1',
    parentId,
    name,
    type: 'file',
    createdAt: '',
    updatedAt: '',
    currentVersion: {
      id: `${id}-v1`,
      fileId: id,
      version: 1,
      sizeBytes: '4',
      mimeType: 'text/plain',
      sha256: 'x',
      createdAt: '',
    },
  }
}

async function renderPage() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(
      <MemoryRouter>
        <FilesPage />
      </MemoryRouter>,
    )
  })
}

describe('FilesPage', () => {
  test('ignores a stale folder listing after switching folders', async () => {
    let resolveFolderA: ((items: FileItem[]) => void) | null = null
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async ({ parentId } = {}) => {
      if (parentId === 'folder-a') {
        return new Promise((resolve) => {
          resolveFolderA = resolve
        })
      }
      if (parentId === 'folder-b') return [file('file-b', 'b.txt', 'folder-b')]
      return [folder('folder-a', '资料 A'), folder('folder-b', '资料 B')]
    })

    await renderPage()
    const folderButton = (name: string) =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === name,
      )
    const treeItem = (name: string) =>
      Array.from(container?.querySelectorAll('[role="treeitem"]') ?? []).find(
        (item) => item.textContent?.replace('›', '').trim() === name,
      )

    expect(folderButton('资料 A')).toBeTruthy()
    expect(folderButton('资料 B')).toBeTruthy()

    await act(async () => {
      folderButton('资料 A')?.click()
    })
    await act(async () => {
      treeItem('资料 B')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(container?.textContent).toContain('b.txt')

    await act(async () => {
      resolveFolderA?.([file('file-a', 'a.txt', 'folder-a')])
    })

    expect(container?.textContent).toContain('b.txt')
    expect(container?.textContent).not.toContain('a.txt')
  })

  test('hides the previous folder files immediately after switching folders', async () => {
    let resolveFolderA: ((items: FileItem[]) => void) | null = null
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async ({ parentId } = {}) => {
      if (parentId === 'folder-a') {
        return new Promise((resolve) => {
          resolveFolderA = resolve
        })
      }
      return [folder('folder-a', '资料 A'), file('file-root', 'root.txt', null)]
    })

    await renderPage()
    const folderButton = (name: string) =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === name,
      )
    const downloadButtons = () =>
      Array.from(container?.querySelectorAll('button') ?? []).filter(
        (item) => item.textContent === '下载',
      )

    expect(container?.textContent).toContain('root.txt')
    expect(downloadButtons()).toHaveLength(1)

    await act(async () => {
      folderButton('资料 A')?.click()
    })

    expect(container?.textContent).not.toContain('root.txt')
    expect(downloadButtons()).toHaveLength(0)

    await act(async () => {
      resolveFolderA?.([file('file-a', 'a.txt', 'folder-a')])
    })

    expect(container?.textContent).toContain('a.txt')
    expect(container?.textContent).not.toContain('root.txt')
  })

  test('does not keep the previous folder files after a folder load fails', async () => {
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async ({ parentId } = {}) => {
      if (parentId === 'folder-a') throw new Error('文件夹加载失败')
      return [folder('folder-a', '资料 A'), file('file-root', 'root.txt', null)]
    })

    await renderPage()
    const folderButton = (name: string) =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === name,
      )
    const downloadButtons = () =>
      Array.from(container?.querySelectorAll('button') ?? []).filter(
        (item) => item.textContent === '下载',
      )

    expect(container?.textContent).toContain('root.txt')

    await act(async () => {
      folderButton('资料 A')?.click()
    })

    expect(container?.textContent).toContain('文件夹加载失败')
    expect(container?.textContent).not.toContain('root.txt')
    expect(downloadButtons()).toHaveLength(0)
  })

  test('does not start a second upload while the first is still running', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockResolvedValue([])
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () => resolve(file('file-1', 'notes.txt', null))
        }),
    )

    await renderPage()
    const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input).toBeTruthy()
    const selected = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
      input?.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const start = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '开始上传',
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

  test('does not start another upload after leaving and returning while the first is still running', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockResolvedValue([])
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () => resolve(file('file-1', 'notes.txt', null))
        }),
    )

    await renderPage()
    const selectFile = async () => {
      const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
      expect(input).toBeTruthy()
      const selected = new File(['hello'], 'notes.txt', { type: 'text/plain' })
      await act(async () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
        input?.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await selectFile()
    const start = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '开始上传',
      )
    expect(start()).toBeTruthy()
    await act(async () => {
      start()?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    await act(async () => {
      root?.unmount()
    })
    container?.remove()
    await renderPage()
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

  test('unlocks the upload button and refreshes the list after returning while an upload is finishing', async () => {
    let finishUpload: (() => void) | null = null
    let uploaded = false
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async () =>
      uploaded ? [file('file-1', 'notes.txt', null)] : [],
    )
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () => {
            uploaded = true
            resolve(file('file-1', 'notes.txt', null))
          }
        }),
    )

    await renderPage()
    const selectFile = async () => {
      const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
      expect(input).toBeTruthy()
      const selected = new File(['hello'], 'notes.txt', { type: 'text/plain' })
      await act(async () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
        input?.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await selectFile()
    const start = () =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === '开始上传',
      ) as HTMLButtonElement | undefined
    expect(start()).toBeTruthy()
    await act(async () => {
      start()?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    await act(async () => {
      root?.unmount()
    })
    container?.remove()
    await renderPage()
    await selectFile()
    expect(start()?.disabled).toBe(true)

    await act(async () => {
      finishUpload?.()
    })

    const downloadButtons = Array.from(container?.querySelectorAll('button') ?? []).filter(
      (item) => item.textContent === '下载',
    )
    expect(container?.textContent).not.toContain('暂无文件')
    expect(downloadButtons).toHaveLength(1)
    expect(container?.textContent).toContain('notes.txt')
    await selectFile()
    expect(start()?.disabled).toBe(false)
  })

  test('keeps the current folder listing after an upload started in another folder', async () => {
    let finishUpload: (() => void) | null = null
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async ({ parentId } = {}) => {
      if (parentId === 'folder-b') return [file('file-b', 'b.txt', 'folder-b')]
      return [folder('folder-b', '资料 B')]
    })
    vi.mocked(uploadFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = () => resolve(file('file-new', 'notes.txt', null))
        }),
    )

    await renderPage()
    const folderButton = (name: string) =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === name,
      )
    expect(folderButton('资料 B')).toBeTruthy()

    const input = container?.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input).toBeTruthy()
    const selected = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [selected] })
      input?.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const start = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '开始上传',
    )
    expect(start).toBeTruthy()
    await act(async () => {
      start?.click()
    })
    expect(uploadFile).toHaveBeenCalledTimes(1)

    await act(async () => {
      folderButton('资料 B')?.click()
    })
    expect(container?.textContent).toContain('b.txt')

    await act(async () => {
      finishUpload?.()
    })

    expect(container?.textContent).toContain('b.txt')
  })

  test('shows nested folders in the folder tree after opening a parent folder', async () => {
    vi.mocked(filesApi.quota).mockResolvedValue({
      limitBytes: '100',
      reservedBytes: '0',
      committedBytes: '0',
      availableBytes: '100',
    })
    vi.mocked(filesApi.listAll).mockImplementation(async ({ parentId } = {}) => {
      if (parentId === 'folder-a') {
        return [
          {
            ...folder('folder-a1', '子目录'),
            parentId: 'folder-a',
          },
        ]
      }
      return [folder('folder-a', '资料 A')]
    })

    await renderPage()
    const folderButton = (name: string) =>
      Array.from(container?.querySelectorAll('button') ?? []).find(
        (item) => item.textContent === name,
      )
    expect(folderButton('资料 A')).toBeTruthy()

    await act(async () => {
      folderButton('资料 A')?.click()
    })

    const tree = container?.querySelector('[aria-label="文件夹"]')
    expect(tree?.textContent).toContain('资料 A')
    expect(tree?.textContent).toContain('子目录')
  })
})
