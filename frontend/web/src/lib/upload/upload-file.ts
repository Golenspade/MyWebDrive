import { apiClient } from '@/lib/api/client'
import { filesApi, type FileItem, type FileVersion } from '@/lib/api/files'
import { createClientId } from '@/lib/client-id'

export const PART_BYTES = 5 * 1024 * 1024
export const VISIBILITY_POLL_ATTEMPTS = 60
export const VISIBILITY_POLL_INTERVAL_MS = 500

export type UploadIntent = {
  id: string
  objectKey: string
  uploadGrant: string
  expiresAt: string
}

export type UploadProgress = {
  partNumber: number
  parts: number
}

export type UploadFileInput = {
  file: File
  fileId?: string
  parentId?: string | null
  onProgress?: (progress: UploadProgress) => void
}

export async function waitUntilVisible(
  fileName: string,
  parentId: string | null | undefined,
  existingIds: ReadonlySet<string>,
) {
  for (let attempt = 0; attempt < VISIBILITY_POLL_ATTEMPTS; attempt += 1) {
    const files = await filesApi.listAll({ parentId: parentId ?? null })
    const visible = files.find(
      (item) =>
        item.name === fileName && item.currentVersion !== null && !existingIds.has(item.id),
    )
    if (visible) return visible
    await new Promise((resolve) => setTimeout(resolve, VISIBILITY_POLL_INTERVAL_MS))
  }
  throw new Error('上传完成后文件尚未出现可用版本')
}

export async function waitUntilVersionVisible(
  fileId: string,
  previousVersionId: string | null = null,
) {
  for (let attempt = 0; attempt < VISIBILITY_POLL_ATTEMPTS; attempt += 1) {
    const versions = await filesApi.listVersions(fileId, { limit: 1 })
    const latest = versions.items[0]
    if (latest && latest.id !== previousVersionId) return latest
    await new Promise((resolve) => setTimeout(resolve, VISIBILITY_POLL_INTERVAL_MS))
  }
  throw new Error('上传完成后文件尚未出现可用版本')
}

export async function uploadFile(input: UploadFileInput): Promise<FileItem | FileVersion> {
  const { file, fileId, parentId, onProgress } = input
  if (file.size < 1) throw new Error('请选择一个非空文件')

  let intent: UploadIntent | null = null
  let completionQueued = false
  let previousVersionId: string | null = null
  let existingIds = new Set<string>()
  try {
    if (fileId) {
      const versions = await filesApi.listVersions(fileId, { limit: 1 })
      previousVersionId = versions.items[0]?.id ?? null
    } else {
      existingIds = new Set(
        (await filesApi.listAll({ parentId: parentId ?? null })).map((item) => item.id),
      )
    }
    const body = fileId
      ? {
          sizeBytes: String(file.size),
          mimeType: file.type || 'application/octet-stream',
        }
      : {
          fileName: file.name,
          sizeBytes: String(file.size),
          mimeType: file.type || 'application/octet-stream',
          parentId: parentId ?? undefined,
        }
    const path = fileId ? `/files/${encodeURIComponent(fileId)}/upload-intents` : '/upload-intents'
    intent = await apiClient.post<UploadIntent>(path, body, {
      headers: { 'Idempotency-Key': createClientId() },
    })

    const parts = Math.ceil(file.size / PART_BYTES)
    for (let index = 0; index < parts; index += 1) {
      const partNumber = index + 1
      const chunk = file.slice(index * PART_BYTES, Math.min(file.size, partNumber * PART_BYTES))
      await apiClient.raw(
        `/storage/uploads/${encodeURIComponent(intent.objectKey)}/parts/${partNumber}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${intent.uploadGrant}`,
            'Content-Type': 'application/octet-stream',
          },
          body: chunk,
        },
      )
      onProgress?.({ partNumber, parts })
    }

    await apiClient.raw(`/storage/uploads/${encodeURIComponent(intent.objectKey)}/complete`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${intent.uploadGrant}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ parts }),
    })
    completionQueued = true
    if (fileId) return waitUntilVersionVisible(fileId, previousVersionId)
    return waitUntilVisible(file.name, parentId, existingIds)
  } catch (error) {
    if (intent && !completionQueued) {
      try {
        await apiClient.post(`/upload-intents/${intent.id}/cancel`, {})
      } catch {
        throw new Error(
          `${error instanceof Error ? error.message : '上传失败'}；上传预留的自动取消也失败，请稍后重试`,
        )
      }
    }
    throw error
  }
}
