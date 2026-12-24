import { apiClient } from './client'
import { collectCursorPages } from './pagination'

export type FileVersion = {
  id: string
  fileId: string
  version: number
  sizeBytes: string
  mimeType: string
  sha256: string
  createdAt: string
}

export type FileItem = {
  id: string
  ownerId: string
  parentId: string | null
  name: string
  type: 'file' | 'folder'
  createdAt: string
  updatedAt: string
  currentVersion: FileVersion | null
}

export type FilesResp = { items: FileItem[]; nextCursor: string | null }
export type VersionsResp = { items: FileVersion[]; nextCursor: string | null }

export type DownloadTicket = {
  objectKey: string
  downloadGrant: string
  expiresInSeconds: number
  fileName: string
  mimeType: string
}

export type QuotaBalance = {
  limitBytes: string
  reservedBytes: string
  committedBytes: string
  availableBytes: string
}

export type Share = {
  id: string
  fileId: string
  expiresAt: string | null
  maxDownloads: number | null
  downloadCount: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type CreatedShare = {
  id: string
  token: string
  expiresAt: string | null
  maxDownloads: number | null
}

export type Publication = {
  id: string
  fileId: string
  slug: string
  status: 'draft' | 'published' | 'disabled'
  fileName?: string
  mimeType?: string
  sizeBytes?: string
  createdAt: string
  updatedAt: string
}

function query(opts: { limit?: number; cursor?: string; parentId?: string | null } = {}) {
  const params = new URLSearchParams()
  if (opts.limit) params.set('limit', String(opts.limit))
  if (opts.cursor) params.set('cursor', opts.cursor)
  if (opts.parentId !== undefined) params.set('parentId', opts.parentId ?? 'null')
  const value = params.toString()
  return value ? `?${value}` : ''
}

export const filesApi = {
  list: (opts: { limit?: number; cursor?: string; parentId?: string | null } = {}) =>
    apiClient.get<FilesResp>(`/files${query(opts)}`),
  listAll: (opts: { parentId?: string | null } = {}) =>
    collectCursorPages((cursor) => filesApi.list({ limit: 100, cursor, parentId: opts.parentId })),
  listVersions: (fileId: string, opts: { limit?: number; cursor?: string } = {}) =>
    apiClient.get<VersionsResp>(`/files/${encodeURIComponent(fileId)}/versions${query(opts)}`),
  listAllVersions: (fileId: string) =>
    collectCursorPages((cursor) => filesApi.listVersions(fileId, { limit: 100, cursor })),
  privateTicket: (fileId: string) =>
    apiClient.post<DownloadTicket>(`/files/${encodeURIComponent(fileId)}/download-ticket`, {}),
  quota: () => apiClient.get<QuotaBalance>('/quota'),
  listShares: (fileId: string) =>
    apiClient.get<{ items: Share[] }>(`/files/${encodeURIComponent(fileId)}/shares`),
  createShare: (
    fileId: string,
    body: { password?: string; expiresAt?: string; maxDownloads?: number } = {},
  ) => apiClient.post<CreatedShare>(`/files/${encodeURIComponent(fileId)}/shares`, body),
  revokeShare: (shareId: string) =>
    apiClient.post<void>(`/shares/${encodeURIComponent(shareId)}/revoke`, {}),
  setPublication: (
    fileId: string,
    body: { slug: string; status: 'draft' | 'published' | 'disabled' },
  ) => apiClient.put<Publication>(`/files/${encodeURIComponent(fileId)}/publication`, body),
  listByUserAdmin: (userId: string, opts: { limit?: number; cursor?: string } = {}) =>
    apiClient.get<FilesResp>(`/admin/users/${encodeURIComponent(userId)}/files${query(opts)}`),
  listAllByUserAdmin: (userId: string) =>
    collectCursorPages((cursor) => filesApi.listByUserAdmin(userId, { limit: 100, cursor })),
}

export const shareDownloadApi = {
  ticket: (token: string, password?: string) =>
    apiClient.postNoRetry<DownloadTicket>(
      `/shares/${encodeURIComponent(token)}/download-ticket`,
      password ? { password } : {},
    ),
}

export const publicationsApi = {
  list: (opts: { limit?: number; cursor?: string } = {}) =>
    apiClient.get<{ items: Publication[]; nextCursor: string | null }>(
      `/publications${query(opts)}`,
    ),
  listAll: () => collectCursorPages((cursor) => publicationsApi.list({ limit: 100, cursor })),
  ticket: (slug: string) =>
    apiClient.postNoRetry<DownloadTicket>(
      `/publications/${encodeURIComponent(slug)}/download-ticket`,
      {},
    ),
}

export async function downloadWithTicket(
  ticket: DownloadTicket,
  options: { signal?: AbortSignal } = {},
) {
  if (options.signal?.aborted) return
  const response = await apiClient.raw(`/storage/objects/${encodeURIComponent(ticket.objectKey)}`, {
    headers: { Authorization: `Bearer ${ticket.downloadGrant}` },
    signal: options.signal,
  })
  if (options.signal?.aborted) return
  const blob = await response.blob()
  if (options.signal?.aborted) return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = ticket.fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
