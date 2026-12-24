import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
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

describe('FileDetailPage revoke', () => {
  test('shows a visible error when revoking a share fails', async () => {
    vi.mocked(filesApi.listAllVersions).mockResolvedValue([])
    vi.mocked(filesApi.listShares).mockResolvedValue({
      items: [
        {
          id: 'share-1',
          fileId: 'file-1',
          expiresAt: null,
          maxDownloads: null,
          downloadCount: 0,
          isActive: true,
          createdAt: '',
          updatedAt: '',
        },
      ],
    })
    vi.mocked(filesApi.revokeShare).mockRejectedValue(new Error('撤销失败'))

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

    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '撤销分享',
    )
    expect(button).toBeTruthy()
    await act(async () => {
      button?.click()
    })

    expect(container.textContent).toContain('撤销失败')
  })
})
