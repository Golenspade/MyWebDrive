import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from '@ui-sdk/react/file-input'
import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel } from '@ui-sdk/react/tree'
import { toast } from '@ui-sdk/react/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'

import { QuotaMeter } from '@/components/quota-meter'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { downloadWithTicket, filesApi, type FileItem, type QuotaBalance } from '@/lib/api/files'
import { createClientId } from '@/lib/client-id'
import { formatBytes } from '@/lib/format-bytes'
import { uploadFile } from '@/lib/upload/upload-file'
import { useUploadStore } from '@/stores/upload-store'

let filesUploadInFlight = false
const filesUploadListeners = new Set<() => void>()

function notifyFilesUploadListeners() {
  for (const listener of filesUploadListeners) listener()
}

function FolderTreeItems({
  parentKey,
  childrenByParent,
}: {
  parentKey: string
  childrenByParent: Record<string, FileItem[]>
}) {
  const children = childrenByParent[parentKey] ?? []
  return children.map((folder) => {
    const nested = childrenByParent[folder.id] ?? []
    return (
      <TreeItem key={folder.id} value={folder.id}>
        <TreeItemLabel>
          {nested.length > 0 ? <TreeItemIndicator>›</TreeItemIndicator> : null}
          {folder.name}
        </TreeItemLabel>
        {nested.length > 0 ? (
          <TreeGroup>
            <FolderTreeItems parentKey={folder.id} childrenByParent={childrenByParent} />
          </TreeGroup>
        ) : null}
      </TreeItem>
    )
  })
}

export function FilesPage() {
  const [parentId, setParentId] = useState<string | null>(null)
  const [childrenByParent, setChildrenByParent] = useState<Record<string, FileItem[]>>({})
  const [expandedFolders, setExpandedFolders] = useState<string[]>(['root'])
  const [items, setItems] = useState<FileItem[]>([])
  const [quota, setQuota] = useState<QuotaBalance | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<File[]>([])
  const [uploading, setUploading] = useState(filesUploadInFlight)
  const requestId = useRef(0)
  const uploadingRef = useRef(filesUploadInFlight)
  const parentIdRef = useRef(parentId)
  parentIdRef.current = parentId
  const upsertUpload = useUploadStore((state) => state.upsert)
  const uploadItems = useUploadStore((state) => state.items)

  const load = useCallback(async (nextParent: string | null) => {
    const current = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const listing = filesApi.listAll({ parentId: nextParent })
      const [list, quotaBalance, root] = await Promise.all([
        listing,
        filesApi.quota(),
        nextParent === null ? listing : filesApi.listAll({ parentId: null }),
      ])
      if (current !== requestId.current) return
      setItems(list)
      setQuota(quotaBalance)
      setChildrenByParent((previous) => ({
        ...previous,
        root: root.filter((item) => item.type === 'folder'),
        [nextParent ?? 'root']: list.filter((item) => item.type === 'folder'),
      }))
    } catch (loadError) {
      if (current !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : '文件列表加载失败')
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    setItems([])
    void load(parentId)
  }, [load, parentId])

  useEffect(() => {
    setExpandedFolders((current) => {
      const next = new Set(current)
      next.add('root')
      if (parentId) next.add(parentId)
      return Array.from(next)
    })
  }, [parentId])

  useEffect(() => {
    const sync = () => {
      uploadingRef.current = filesUploadInFlight
      setUploading(filesUploadInFlight)
      if (!filesUploadInFlight) void load(parentIdRef.current)
    }
    filesUploadListeners.add(sync)
    return () => {
      filesUploadListeners.delete(sync)
    }
  }, [load])

  const files = useMemo(() => items.filter((item) => item.type === 'file'), [items])
  const currentFolders = useMemo(() => items.filter((item) => item.type === 'folder'), [items])

  async function startUpload() {
    const file = selected[0]
    if (!file || uploadingRef.current || filesUploadInFlight) return
    uploadingRef.current = true
    filesUploadInFlight = true
    let id = ''
    setUploading(true)
    try {
      id = createClientId()
      upsertUpload({ id, fileName: file.name, progress: 0, status: 'uploading', error: null })
      await uploadFile({
        file,
        parentId,
        onProgress: ({ partNumber, parts }) => {
          upsertUpload({
            id,
            fileName: file.name,
            progress: Math.round((partNumber / parts) * 100),
            status: 'uploading',
            error: null,
          })
        },
      })
      upsertUpload({ id, fileName: file.name, progress: 100, status: 'done', error: null })
      toast('上传完成', { description: file.name })
      setSelected([])
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : '上传失败'
      upsertUpload({ id, fileName: file.name, progress: 0, status: 'error', error: message })
      toast('上传失败', { description: message })
    } finally {
      filesUploadInFlight = false
      uploadingRef.current = false
      setUploading(false)
      notifyFilesUploadListeners()
    }
  }

  async function download(file: FileItem) {
    try {
      const ticket = await filesApi.privateTicket(file.id)
      await downloadWithTicket(ticket)
    } catch (downloadError) {
      toast('下载失败', {
        description: downloadError instanceof Error ? downloadError.message : '请稍后重试',
      })
    }
  }

  return (
    <main className="mx-auto grid max-w-6xl gap-6 p-6 lg:grid-cols-[16rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>文件夹</CardTitle>
        </CardHeader>
        <CardContent>
          <Tree
            aria-label="文件夹"
            value={parentId ?? 'root'}
            expanded={expandedFolders}
            onExpandedChange={setExpandedFolders}
            onValueChange={(value) =>
              setParentId(!value || value === 'root' ? null : String(value))
            }
          >
            <TreeItem value="root">
              <TreeItemLabel>
                <TreeItemIndicator>›</TreeItemIndicator>
                根目录
              </TreeItemLabel>
              <TreeGroup>
                <FolderTreeItems parentKey="root" childrenByParent={childrenByParent} />
              </TreeGroup>
            </TreeItem>
          </Tree>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>配额</CardTitle>
          </CardHeader>
          <CardContent>
            <QuotaMeter quota={quota} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>上传文件</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <FileInput value={selected} onValueChange={setSelected} maxFiles={1}>
              <FileInputDropzone className="rounded-md border border-dashed border-border p-6 text-sm">
                <p>拖放文件到此处，或选择文件</p>
                <FileInputTrigger className="mt-2 underline">选择文件</FileInputTrigger>
              </FileInputDropzone>
              <FileInputList aria-label="待上传文件" className="mt-3 space-y-2">
                <FileInputItem className="flex items-center justify-between text-sm">
                  {({ file }) => (
                    <>
                      <span>
                        {file.name} · {formatFileSize(file.size)}
                      </span>
                      <FileInputItemRemove className="text-muted-foreground">
                        移除
                      </FileInputItemRemove>
                    </>
                  )}
                </FileInputItem>
              </FileInputList>
            </FileInput>
            <Button
              disabled={selected.length === 0 || uploading}
              onClick={() => {
                void startUpload()
              }}
            >
              开始上传
            </Button>
            {uploadItems.length > 0 ? (
              <ul aria-label="上传进度" className="space-y-1 text-sm">
                {uploadItems.map((item) => (
                  <li key={item.id}>
                    {item.fileName} · {item.status === 'error' ? item.error : `${item.progress}%`}
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>我的文件</CardTitle>
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => {
                void load(parentId)
              }}
            >
              刷新
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {error ? <div className="text-sm text-destructive">{error}</div> : null}
            {!loading && !error && items.length === 0 ? (
              <div className="text-sm text-muted-foreground">暂无文件</div>
            ) : null}
            {currentFolders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                className="block text-sm underline"
                onClick={() => setParentId(folder.id)}
              >
                {folder.name}
              </button>
            ))}
            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3"
              >
                <div>
                  <Link
                    to={`/files/${file.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {file.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {file.currentVersion
                      ? `${formatBytes(file.currentVersion.sizeBytes)} · v${file.currentVersion.version}`
                      : '文件尚未生成可用版本'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" asChild>
                    <Link to={`/files/${file.id}`}>版本与分享</Link>
                  </Button>
                  <Button
                    disabled={!file.currentVersion}
                    onClick={() => {
                      void download(file)
                    }}
                  >
                    下载
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
