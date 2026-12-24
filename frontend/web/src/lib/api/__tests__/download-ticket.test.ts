import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { apiClient } from '../client'
import { downloadWithTicket } from '../files'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('downloadWithTicket', () => {
  test('keeps the blob URL alive until the download click can start', async () => {
    vi.useFakeTimers()
    const createObjectURL = vi.fn(() => 'blob:download-1')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(apiClient, 'raw').mockResolvedValue(new Response(new Blob(['hello']), { status: 200 }))

    await downloadWithTicket({
      objectKey: 'obj-1',
      downloadGrant: 'grant-1',
      expiresInSeconds: 30,
      fileName: 'notes.txt',
      mimeType: 'text/plain',
    })

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).not.toHaveBeenCalled()
    await vi.runAllTimersAsync()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:download-1')
  })

  test('does not start the browser download after the caller aborts', async () => {
    const createObjectURL = vi.fn(() => 'blob:download-aborted')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const pendingRaw: { resolve?: (response: Response) => void } = {}
    vi.spyOn(apiClient, 'raw').mockImplementation(
      () =>
        new Promise((resolve) => {
          pendingRaw.resolve = resolve
        }),
    )
    const controller = new AbortController()

    const pending = downloadWithTicket(
      {
        objectKey: 'obj-abort',
        downloadGrant: 'grant-abort',
        expiresInSeconds: 30,
        fileName: 'old-share.txt',
        mimeType: 'text/plain',
      },
      { signal: controller.signal },
    )
    controller.abort()
    pendingRaw.resolve?.(new Response(new Blob(['stale']), { status: 200 }))
    await pending

    expect(click).not.toHaveBeenCalled()
    expect(createObjectURL).not.toHaveBeenCalled()
  })
})
