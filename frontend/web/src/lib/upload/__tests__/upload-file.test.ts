import { afterEach, describe, expect, test, vi } from 'vite-plus/test'

import { apiClient } from '@/lib/api/client'
import { requestUrl } from '@/lib/request-url'
import { uploadFile } from '../upload-file'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('uploadFile', () => {
  test('uploads 5 MiB parts with the grant header, then waits until the file is listed', async () => {
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 10)], 'notes.txt', {
      type: 'text/plain',
    })
    let completed = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        expect(new Headers(init.headers).get('Idempotency-Key')).toBeTruthy()
        return new Response(
          JSON.stringify({
            id: 'intent-1',
            objectKey: 'obj-1',
            uploadGrant: 'grant-1',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer grant-1')
        return new Response(null, { status: 200 })
      }
      if (url.endsWith('/complete')) {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer grant-1')
        completed = true
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      if (url.includes('/files?')) {
        if (!completed) {
          return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'file-1',
                ownerId: 'user-1',
                parentId: null,
                name: 'notes.txt',
                type: 'file',
                createdAt: '',
                updatedAt: '',
                currentVersion: {
                  id: 'v1',
                  fileId: 'file-1',
                  version: 1,
                  sizeBytes: String(file.size),
                  mimeType: 'text/plain',
                  sha256: 'x',
                  createdAt: '',
                },
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        )
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)
    apiClient.setAuthHandlers({
      getToken: () => 'session',
      refreshSession: async () => 'session',
      onAuthError: () => undefined,
    })

    const visible = await uploadFile({ file })
    expect(visible?.id).toBe('file-1')
    expect(fetchMock.mock.calls.some(([url]) => requestUrl(url).includes('/parts/1'))).toBe(true)
    expect(fetchMock.mock.calls.some(([url]) => requestUrl(url).includes('/parts/2'))).toBe(true)
  })

  test('creates an upload intent when randomUUID is unavailable', async () => {
    const ownRandomUUID = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: undefined,
    })
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    let completed = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        expect(new Headers(init.headers).get('Idempotency-Key')).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        )
        return new Response(
          JSON.stringify({
            id: 'intent-insecure',
            objectKey: 'obj-insecure',
            uploadGrant: 'grant-insecure',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete')) {
        completed = true
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      }
      if (url.includes('/files?')) {
        if (!completed) {
          return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'file-insecure',
                ownerId: 'user-1',
                parentId: null,
                name: 'notes.txt',
                type: 'file',
                createdAt: '',
                updatedAt: '',
                currentVersion: {
                  id: 'v1',
                  fileId: 'file-insecure',
                  version: 1,
                  sizeBytes: String(file.size),
                  mimeType: 'text/plain',
                  sha256: 'x',
                  createdAt: '',
                },
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        )
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    try {
      await expect(uploadFile({ file })).resolves.toMatchObject({ id: 'file-insecure' })
    } finally {
      if (ownRandomUUID) Object.defineProperty(crypto, 'randomUUID', ownRandomUUID)
      else delete (crypto as { randomUUID?: unknown }).randomUUID
    }
  })

  test('waits for a newer version after uploading a replacement', async () => {
    const file = new File(['hello-v2'], 'notes.txt', { type: 'text/plain' })
    let versionReads = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.includes('/files/file-1/versions')) {
        versionReads += 1
        const latest =
          versionReads <= 2
            ? {
                id: 'v1',
                fileId: 'file-1',
                version: 1,
                sizeBytes: '5',
                mimeType: 'text/plain',
                sha256: 'old',
                createdAt: '',
              }
            : {
                id: 'v2',
                fileId: 'file-1',
                version: 2,
                sizeBytes: String(file.size),
                mimeType: 'text/plain',
                sha256: 'new',
                createdAt: '',
              }
        return new Response(JSON.stringify({ items: [latest], nextCursor: null }), { status: 200 })
      }
      if (url.endsWith('/files/file-1/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-v2',
            objectKey: 'obj-v2',
            uploadGrant: 'grant-v2',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete'))
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)
    apiClient.setAuthHandlers({
      getToken: () => 'session',
      refreshSession: async () => 'session',
      onAuthError: () => undefined,
    })

    const visible = await uploadFile({ file, fileId: 'file-1' })
    expect(visible).toMatchObject({ id: 'v2', version: 2 })
    expect(versionReads).toBeGreaterThan(1)
  })

  test('finds the uploaded file on a later list page', async () => {
    vi.useFakeTimers()
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    let completed = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-page-2',
            objectKey: 'obj-page-2',
            uploadGrant: 'grant-page-2',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete')) {
        completed = true
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      }
      if (url.includes('/files?')) {
        if (!completed) {
          return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
        }
        const cursor = new URL(url, 'http://local.test').searchParams.get('cursor')
        if (cursor === 'files-2') {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'file-page-2',
                  ownerId: 'user-1',
                  parentId: null,
                  name: 'notes.txt',
                  type: 'file',
                  createdAt: '',
                  updatedAt: '',
                  currentVersion: {
                    id: 'v1',
                    fileId: 'file-page-2',
                    version: 1,
                    sizeBytes: String(file.size),
                    mimeType: 'text/plain',
                    sha256: 'x',
                    createdAt: '',
                  },
                },
              ],
              nextCursor: null,
            }),
            { status: 200 },
          )
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'other-file',
                ownerId: 'user-1',
                parentId: null,
                name: 'other.txt',
                type: 'file',
                createdAt: '',
                updatedAt: '',
                currentVersion: {
                  id: 'v-other',
                  fileId: 'other-file',
                  version: 1,
                  sizeBytes: '1',
                  mimeType: 'text/plain',
                  sha256: 'y',
                  createdAt: '',
                },
              },
            ],
            nextCursor: 'files-2',
          }),
          { status: 200 },
        )
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file })
    const assertion = expect(pending).resolves.toMatchObject({ id: 'file-page-2' })
    await vi.runAllTimersAsync()
    await assertion
  })

  test('does not treat an existing same-name file as the completed upload', async () => {
    vi.useFakeTimers()
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-dup',
            objectKey: 'obj-dup',
            uploadGrant: 'grant-dup',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete'))
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      if (url.includes('/files?')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'existing-notes',
                ownerId: 'user-1',
                parentId: null,
                name: 'notes.txt',
                type: 'file',
                createdAt: '',
                updatedAt: '',
                currentVersion: {
                  id: 'v-existing',
                  fileId: 'existing-notes',
                  version: 1,
                  sizeBytes: '5',
                  mimeType: 'text/plain',
                  sha256: 'old',
                  createdAt: '',
                },
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        )
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file })
    const assertion = expect(pending).rejects.toThrow('上传完成后文件尚未出现可用版本')
    await vi.runAllTimersAsync()
    await assertion
  })

  test('waits until a newly created same-name file becomes visible', async () => {
    vi.useFakeTimers()
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    let completed = false
    let pollsAfterComplete = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-dup-new',
            objectKey: 'obj-dup-new',
            uploadGrant: 'grant-dup-new',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete')) {
        completed = true
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      }
      if (url.includes('/files?')) {
        if (completed) pollsAfterComplete += 1
        const items = [
          {
            id: 'existing-notes',
            ownerId: 'user-1',
            parentId: null,
            name: 'notes.txt',
            type: 'file',
            createdAt: '',
            updatedAt: '',
            currentVersion: {
              id: 'v-existing',
              fileId: 'existing-notes',
              version: 1,
              sizeBytes: '5',
              mimeType: 'text/plain',
              sha256: 'old',
              createdAt: '',
            },
          },
        ]
        if (completed && pollsAfterComplete >= 2) {
          items.push({
            id: 'new-notes',
            ownerId: 'user-1',
            parentId: null,
            name: 'notes.txt',
            type: 'file',
            createdAt: '',
            updatedAt: '',
            currentVersion: {
              id: 'v-new',
              fileId: 'new-notes',
              version: 1,
              sizeBytes: String(file.size),
              mimeType: 'text/plain',
              sha256: 'new',
              createdAt: '',
            },
          })
        }
        return new Response(JSON.stringify({ items, nextCursor: null }), { status: 200 })
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file })
    const assertion = expect(pending).resolves.toMatchObject({ id: 'new-notes' })
    await vi.runAllTimersAsync()
    await assertion
  })

  test('keeps waiting past ten seconds for the uploaded file to appear', async () => {
    vi.useFakeTimers()
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    let completed = false
    let pollsAfterComplete = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-slow',
            objectKey: 'obj-slow',
            uploadGrant: 'grant-slow',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete')) {
        completed = true
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      }
      if (url.includes('/files?')) {
        if (!completed) {
          return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
        }
        pollsAfterComplete += 1
        if (pollsAfterComplete < 22) {
          return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'file-slow',
                ownerId: 'user-1',
                parentId: null,
                name: 'notes.txt',
                type: 'file',
                createdAt: '',
                updatedAt: '',
                currentVersion: {
                  id: 'v-slow',
                  fileId: 'file-slow',
                  version: 1,
                  sizeBytes: String(file.size),
                  mimeType: 'text/plain',
                  sha256: 'x',
                  createdAt: '',
                },
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        )
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file })
    const assertion = expect(pending).resolves.toMatchObject({ id: 'file-slow' })
    await vi.runAllTimersAsync()
    await assertion
  })

  test('fails when the uploaded file never becomes visible', async () => {
    vi.useFakeTimers()
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-timeout',
            objectKey: 'obj-timeout',
            uploadGrant: 'grant-timeout',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete'))
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      if (url.includes('/files?')) {
        return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file })
    const assertion = expect(pending).rejects.toThrow('上传完成后文件尚未出现可用版本')
    await vi.runAllTimersAsync()
    await assertion
  })

  test('fails when a replacement version never appears', async () => {
    vi.useFakeTimers()
    const file = new File(['hello-v2'], 'notes.txt', { type: 'text/plain' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.includes('/files/file-1/versions')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'v1',
                fileId: 'file-1',
                version: 1,
                sizeBytes: '5',
                mimeType: 'text/plain',
                sha256: 'old',
                createdAt: '',
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/files/file-1/upload-intents') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'intent-v2-timeout',
            objectKey: 'obj-v2-timeout',
            uploadGrant: 'grant-v2-timeout',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) return new Response(null, { status: 204 })
      if (url.endsWith('/complete'))
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const pending = uploadFile({ file, fileId: 'file-1' })
    const assertion = expect(pending).rejects.toThrow('上传完成后文件尚未出现可用版本')
    await vi.runAllTimersAsync()
    await assertion
  })

  test('cancels the intent when a part upload fails', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input)
      if (url.endsWith('/upload-intents')) {
        return new Response(
          JSON.stringify({
            id: 'intent-2',
            objectKey: 'obj-2',
            uploadGrant: 'grant-2',
            expiresAt: new Date().toISOString(),
          }),
          { status: 201 },
        )
      }
      if (url.includes('/parts/')) {
        return new Response(JSON.stringify({ error: 'nope' }), {
          status: 500,
          statusText: 'Server Error',
        })
      }
      if (url.endsWith('/cancel')) {
        return new Response(null, { status: 204 })
      }
      if (url.includes('/files?')) {
        return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
      }
      return new Response('missing', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(uploadFile({ file })).rejects.toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url]) =>
        requestUrl(url).includes('/upload-intents/intent-2/cancel'),
      ),
    ).toBe(true)
  })
})
