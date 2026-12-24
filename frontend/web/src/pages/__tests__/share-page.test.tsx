import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { downloadWithTicket, shareDownloadApi, type DownloadTicket } from '@/lib/api/files'
import { SharePage } from '../share-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/files', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/files')>('@/lib/api/files')
  return {
    ...actual,
    shareDownloadApi: {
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

function ticket(fileName: string): DownloadTicket {
  return {
    objectKey: `${fileName}-key`,
    downloadGrant: `${fileName}-grant`,
    expiresInSeconds: 30,
    fileName,
    mimeType: 'text/plain',
  }
}

function Harness() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/s/token-b')}>
        打开分享 B
      </button>
      <Routes>
        <Route path="/s/:token" element={<SharePage />} />
      </Routes>
    </>
  )
}

async function renderShare(path: string) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(
      <MemoryRouter initialEntries={[path]}>
        <Harness />
      </MemoryRouter>,
    )
  })
}

function clickNamed(name: string) {
  const button = Array.from(container?.querySelectorAll('button') ?? []).find(
    (item) => item.textContent === name,
  )
  expect(button).toBeTruthy()
  return button
}

describe('SharePage token switch', () => {
  test('clears leftover password UI after switching to another share', async () => {
    vi.mocked(shareDownloadApi.ticket).mockRejectedValue(new Error('need password'))

    await renderShare('/s/token-a')
    await act(async () => {
      clickNamed('下载文件')?.click()
    })

    expect(container?.textContent).toContain('分享密码')
    expect(container?.textContent).toContain('此分享需要密码，或链接已失效')
    expect(container?.textContent).toContain('提交密码并下载')

    await act(async () => {
      clickNamed('打开分享 B')?.click()
    })

    expect(container?.textContent).not.toContain('分享密码')
    expect(container?.textContent).not.toContain('此分享需要密码，或链接已失效')
    expect(container?.textContent).toContain('下载文件')
    expect(container?.textContent).not.toContain('提交密码并下载')
  })

  test('ignores a finished download from the previous share token', async () => {
    let rejectShareA: ((error: Error) => void) | null = null
    vi.mocked(shareDownloadApi.ticket).mockImplementation((token) => {
      if (token === 'token-a') {
        return new Promise((_, reject) => {
          rejectShareA = reject
        })
      }
      return Promise.resolve(ticket('share-b.txt'))
    })
    vi.mocked(downloadWithTicket).mockResolvedValue(undefined)

    await renderShare('/s/token-a')
    await act(async () => {
      clickNamed('下载文件')?.click()
    })

    await act(async () => {
      clickNamed('打开分享 B')?.click()
    })
    expect(container?.textContent).toContain('下载文件')

    await act(async () => {
      rejectShareA?.(new Error('need password'))
    })

    expect(container?.textContent).toContain('下载文件')
    expect(container?.textContent).not.toContain('分享密码')
    expect(container?.textContent).not.toContain('此分享需要密码，或链接已失效')
    expect(downloadWithTicket).not.toHaveBeenCalled()
  })

  test('aborts a successful previous-share download after switching tokens', async () => {
    vi.mocked(shareDownloadApi.ticket).mockResolvedValue(ticket('share-a.txt'))
    let finishDownload: (() => void) | null = null
    let seenSignal: AbortSignal | undefined
    vi.mocked(downloadWithTicket).mockImplementation((_ticket, options) => {
      seenSignal = options?.signal
      return new Promise((resolve) => {
        finishDownload = resolve
      })
    })

    await renderShare('/s/token-a')
    await act(async () => {
      clickNamed('下载文件')?.click()
    })
    expect(downloadWithTicket).toHaveBeenCalledTimes(1)
    expect(seenSignal).toBeInstanceOf(AbortSignal)
    expect(seenSignal?.aborted).toBe(false)

    await act(async () => {
      clickNamed('打开分享 B')?.click()
    })

    expect(seenSignal?.aborted).toBe(true)
    await act(async () => {
      finishDownload?.()
    })
    expect(container?.textContent).toContain('下载文件')
  })
})

describe('SharePage download reentry', () => {
  test('does not request a second download ticket while the first is still running', async () => {
    let finishTicket: ((value: DownloadTicket) => void) | null = null
    vi.mocked(shareDownloadApi.ticket).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishTicket = resolve
        }),
    )
    vi.mocked(downloadWithTicket).mockResolvedValue(undefined)

    await renderShare('/s/token-a')
    await act(async () => {
      clickNamed('下载文件')?.click()
      clickNamed('下载文件')?.click()
    })

    expect(shareDownloadApi.ticket).toHaveBeenCalledTimes(1)
    await act(async () => {
      finishTicket?.(ticket('share-a.txt'))
    })
  })
})
