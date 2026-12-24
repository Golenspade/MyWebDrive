import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { publicationsApi } from '@/lib/api/files'
import { DownloadPage } from '../download-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    publicationsApi: {
      listAll: vi.fn(),
      ticket: vi.fn(),
    },
    downloadWithTicket: vi.fn(),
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

async function renderPage() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(<DownloadPage />)
  })
}

describe('DownloadPage', () => {
  test('shows a visible error when publication download fails', async () => {
    vi.mocked(publicationsApi.listAll).mockResolvedValue([
      {
        id: 'pub-1',
        fileId: 'file-1',
        slug: 'tool-a',
        status: 'published',
        fileName: 'tool-a.zip',
        sizeBytes: '12',
        createdAt: '',
        updatedAt: '',
      },
    ])
    vi.mocked(publicationsApi.ticket).mockRejectedValue(new Error('凭证签发失败'))

    await renderPage()
    const button = Array.from(container?.querySelectorAll('button') ?? []).find(
      (item) => item.textContent === '下载',
    )
    expect(button).toBeTruthy()

    await act(async () => {
      button?.click()
    })

    expect(container?.textContent).toContain('凭证签发失败')
  })
})
