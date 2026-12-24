import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { filesApi, type FileItem } from '@/lib/api/files'
import { AdminPublishPage } from '../admin-publish-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    filesApi: {
      list: vi.fn(),
      setPublication: vi.fn(),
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

function file(id: string, name: string): FileItem {
  return {
    id,
    ownerId: 'admin-1',
    parentId: null,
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

async function renderPublish() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(<AdminPublishPage />)
  })
}

describe('AdminPublishPage load more', () => {
  test('shows an error when loading more files fails', async () => {
    vi.mocked(filesApi.list).mockImplementation(async ({ cursor } = {}) => {
      if (cursor === 'cursor-2') throw new Error('下一页加载失败')
      return { items: [file('file-1', 'alpha.txt')], nextCursor: 'cursor-2' }
    })

    await renderPublish()
    expect(container?.textContent).toContain('alpha.txt')

    const more = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '加载更多',
    )
    expect(more).toBeTruthy()
    await act(async () => {
      more?.click()
    })

    expect(container?.textContent).toContain('下一页加载失败')
  })

  test('does not request the same next page twice while load more is running', async () => {
    let finishMore: (() => void) | null = null
    vi.mocked(filesApi.list).mockImplementation(async ({ cursor } = {}) => {
      if (cursor === 'cursor-2') {
        return new Promise((resolve) => {
          finishMore = () =>
            resolve({ items: [file('file-2', 'beta.txt')], nextCursor: null })
        })
      }
      return { items: [file('file-1', 'alpha.txt')], nextCursor: 'cursor-2' }
    })

    await renderPublish()
    const more = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '加载更多',
    )
    expect(more).toBeTruthy()
    await act(async () => {
      more?.click()
      more?.click()
    })

    expect(filesApi.list).toHaveBeenCalledTimes(2)
    await act(async () => {
      finishMore?.()
    })
    expect(container?.textContent).toContain('beta.txt')
    expect(container?.textContent?.split('beta.txt').length).toBe(2)
  })
})

describe('AdminPublishPage slug', () => {
  test('fills a usable slug for a Chinese filename so publish can proceed', async () => {
    vi.mocked(filesApi.list).mockResolvedValue({
      items: [file('file-cn', '发布说明.txt')],
      nextCursor: null,
    })

    await renderPublish()
    const fileButton = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '发布说明.txt',
    )
    expect(fileButton).toBeTruthy()
    await act(async () => {
      fileButton?.click()
    })

    const slug = container?.querySelector('#slug')
    expect(slug).toBeInstanceOf(HTMLInputElement)
    const value = (slug as HTMLInputElement).value
    expect(value).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/)

    const publish = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '发布到下载中心',
    )
    expect(publish).toBeTruthy()
    expect(publish?.disabled).toBe(false)
  })
})
