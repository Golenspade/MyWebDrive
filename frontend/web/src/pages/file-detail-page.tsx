import { FileInput, FileInputDropzone, FileInputTrigger } from '@ui-sdk/react/file-input'
import { toast } from '@ui-sdk/react/toast'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { filesApi, type FileVersion, type Share } from '@/lib/api/files'
import { formatBytes } from '@/lib/format-bytes'
import { uploadFile } from '@/lib/upload/upload-file'

const createdShareTokens = new Map<string, { id: string; token: string }>()
const creatingShareFileIds = new Set<string>()
const uploadingVersionFileIds = new Set<string>()
const fileDetailListeners = new Set<(fileId: string) => void>()

function notifyFileDetailListeners(fileId: string) {
  for (const listener of fileDetailListeners) listener(fileId)
}

export function FileDetailPage() {
  const { fileId = '' } = useParams()
  const [versions, setVersions] = useState<FileVersion[]>([])
  const [shares, setShares] = useState<Share[]>([])
  const [password, setPassword] = useState('')
  const [createdToken, setCreatedToken] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [replacement, setReplacement] = useState<File[]>([])
  const [uploadingVersion, setUploadingVersion] = useState(uploadingVersionFileIds.has(fileId))
  const [creatingShare, setCreatingShare] = useState(creatingShareFileIds.has(fileId))
  const uploadingVersionRef = useRef(uploadingVersionFileIds.has(fileId))
  const creatingShareRef = useRef(creatingShareFileIds.has(fileId))
  const requestId = useRef(0)
  const fileIdRef = useRef(fileId)
  fileIdRef.current = fileId

  const load = useCallback(async () => {
    const current = ++requestId.current
    const requestedFileId = fileId
    setError('')
    try {
      const [versionItems, sharePage] = await Promise.all([
        filesApi.listAllVersions(requestedFileId),
        filesApi.listShares(requestedFileId),
      ])
      if (current !== requestId.current || fileIdRef.current !== requestedFileId) return
      setVersions(versionItems)
      setShares(sharePage.items)
    } catch (loadError) {
      if (current !== requestId.current || fileIdRef.current !== requestedFileId) return
      setError(loadError instanceof Error ? loadError.message : '文件详情加载失败')
    }
  }, [fileId])

  useLayoutEffect(() => {
    setVersions([])
    setShares([])
    setPassword('')
    setCreatedToken(createdShareTokens.get(fileId)?.token ?? null)
    setError('')
    setReplacement([])
    setUploadingVersion(uploadingVersionFileIds.has(fileId))
    setCreatingShare(creatingShareFileIds.has(fileId))
    uploadingVersionRef.current = uploadingVersionFileIds.has(fileId)
    creatingShareRef.current = creatingShareFileIds.has(fileId)
  }, [fileId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const sync = (changedFileId: string) => {
      if (changedFileId !== fileIdRef.current) return
      const uploading = uploadingVersionFileIds.has(changedFileId)
      const creating = creatingShareFileIds.has(changedFileId)
      uploadingVersionRef.current = uploading
      creatingShareRef.current = creating
      setUploadingVersion(uploading)
      setCreatingShare(creating)
      setCreatedToken(createdShareTokens.get(changedFileId)?.token ?? null)
      if (!uploading && !creating) void load()
    }
    fileDetailListeners.add(sync)
    return () => {
      fileDetailListeners.delete(sync)
    }
  }, [load])

  async function createShare() {
    const startedFileId = fileId
    if (creatingShareRef.current || creatingShareFileIds.has(startedFileId)) return
    creatingShareRef.current = true
    creatingShareFileIds.add(startedFileId)
    setCreatingShare(true)
    try {
      const created = await filesApi.createShare(startedFileId, password ? { password } : {})
      createdShareTokens.set(startedFileId, created)
      if (fileIdRef.current !== startedFileId) {
        toast('分享已创建', { description: '请回到原文件复制一次性链接' })
        return
      }
      setCreatedToken(created.token)
      setPassword('')
      toast('分享已创建', { description: '明文 token 只显示一次' })
      await load()
    } catch (shareError) {
      if (fileIdRef.current !== startedFileId) return
      toast('创建分享失败', {
        description: shareError instanceof Error ? shareError.message : '请稍后重试',
      })
    } finally {
      creatingShareFileIds.delete(startedFileId)
      if (fileIdRef.current === startedFileId) {
        creatingShareRef.current = false
        setCreatingShare(false)
      }
      notifyFileDetailListeners(startedFileId)
    }
  }

  async function revokeShare(shareId: string) {
    const startedFileId = fileId
    try {
      await filesApi.revokeShare(shareId)
      if (createdShareTokens.get(startedFileId)?.id === shareId) {
        createdShareTokens.delete(startedFileId)
      }
      notifyFileDetailListeners(startedFileId)
    } catch (revokeError) {
      if (fileIdRef.current !== startedFileId) return
      const message = revokeError instanceof Error ? revokeError.message : '撤销分享失败'
      setError(message)
      toast('撤销分享失败', { description: message })
    }
  }

  async function uploadVersion() {
    const file = replacement[0]
    const startedFileId = fileId
    if (!file || uploadingVersionRef.current || uploadingVersionFileIds.has(startedFileId)) return
    uploadingVersionRef.current = true
    uploadingVersionFileIds.add(startedFileId)
    setUploadingVersion(true)
    try {
      await uploadFile({ file, fileId: startedFileId })
      if (fileIdRef.current !== startedFileId) return
      toast('新版本已提交', { description: file.name })
      setReplacement([])
      await load()
    } catch (uploadError) {
      if (fileIdRef.current !== startedFileId) return
      toast('新版本上传失败', {
        description: uploadError instanceof Error ? uploadError.message : '请稍后重试',
      })
    } finally {
      uploadingVersionFileIds.delete(startedFileId)
      if (fileIdRef.current === startedFileId) {
        uploadingVersionRef.current = false
        setUploadingVersion(false)
      }
      notifyFileDetailListeners(startedFileId)
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">文件详情</h1>
        <Button variant="outline" asChild>
          <Link to="/files">返回文件列表</Link>
        </Button>
      </div>
      {error ? <div className="text-sm text-destructive">{error}</div> : null}

      <Card>
        <CardHeader>
          <CardTitle>版本</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {versions.length === 0 ? <div className="text-muted-foreground">暂无版本</div> : null}
          {versions.map((version) => (
            <div key={version.id} className="grid grid-cols-3 gap-2 border-b border-border py-2">
              <div>v{version.version}</div>
              <div>{formatBytes(version.sizeBytes)}</div>
              <div>{new Date(version.createdAt).toLocaleString()}</div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>上传新版本</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <FileInput value={replacement} onValueChange={setReplacement} maxFiles={1}>
            <FileInputDropzone className="rounded-md border border-dashed border-border p-4 text-sm">
              <FileInputTrigger className="underline">选择新版本文件</FileInputTrigger>
            </FileInputDropzone>
          </FileInput>
          <Button
            disabled={replacement.length === 0 || uploadingVersion}
            onClick={() => {
              void uploadVersion()
            }}
          >
            上传新版本
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>分享</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="share-password">可选密码</Label>
            <Input
              id="share-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <Button
            disabled={creatingShare}
            onClick={() => {
              void createShare()
            }}
          >
            创建分享
          </Button>
          {createdToken ? (
            <p className="break-all text-sm">
              分享链接：{`${window.location.origin}/s/${createdToken}`}
            </p>
          ) : null}
          {shares.length === 0 ? (
            <div className="text-sm text-muted-foreground">暂无分享</div>
          ) : null}
          {shares.map((share) => (
            <div
              key={share.id}
              className="flex items-center justify-between border-b border-border py-2 text-sm"
            >
              <div>
                {share.isActive ? '有效' : '已撤销'} · 下载 {share.downloadCount}
                {share.maxDownloads != null ? ` / ${share.maxDownloads}` : ''}
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={!share.isActive}
                onClick={() => {
                  void revokeShare(share.id)
                }}
              >
                撤销分享
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  )
}
