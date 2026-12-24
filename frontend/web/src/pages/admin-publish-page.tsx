import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { filesApi, type FileItem } from '@/lib/api/files'

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/

function suggestedSlug(name: string, fileId: string) {
  const fromName = name
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  if (SLUG_PATTERN.test(fromName)) return fromName
  const fallback = `file-${fileId}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '')
  return SLUG_PATTERN.test(fallback) ? fallback : 'file'
}

export function AdminPublishPage() {
  const [files, setFiles] = useState<FileItem[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [selected, setSelected] = useState<FileItem | null>(null)
  const [slug, setSlug] = useState('')
  const [status, setStatus] = useState<'draft' | 'published'>('published')
  const [message, setMessage] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const loadingMoreRef = useRef(false)

  const load = useCallback(async (nextCursor?: string) => {
    const response = await filesApi.list({ limit: 100, cursor: nextCursor })
    setFiles((current) => (nextCursor ? [...current, ...response.items] : response.items))
    setCursor(response.nextCursor)
  }, [])

  async function loadMore() {
    if (!cursor || loadingMoreRef.current) return
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      await load(cursor)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '文件列表加载失败')
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    void load().catch((error: unknown) =>
      setMessage(error instanceof Error ? error.message : '文件列表加载失败'),
    )
  }, [load])

  async function publish() {
    if (!selected) return
    try {
      await filesApi.setPublication(selected.id, { slug, status })
      setMessage(`已将 ${selected.name} 设为 ${status}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '发布失败')
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">发布文件</h1>
      {message ? <p className="text-sm">{message}</p> : null}
      <Card>
        <CardHeader>
          <CardTitle>选择已有版本文件</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {files
            .filter((file) => file.type === 'file' && file.currentVersion)
            .map((file) => (
              <button
                key={file.id}
                type="button"
                className={`block w-full rounded-md border px-3 py-2 text-left text-sm ${selected?.id === file.id ? 'border-foreground' : 'border-border'}`}
                onClick={() => {
                  setSelected(file)
                  setSlug(suggestedSlug(file.name, file.id))
                }}
              >
                {file.name}
              </button>
            ))}
          {cursor ? (
            <Button
              variant="outline"
              disabled={loadingMore}
              onClick={() => {
                void loadMore()
              }}
            >
              加载更多
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>发布设置</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="slug">slug</Label>
            <Input
              id="slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value.slice(0, 64))}
            />
          </div>
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as 'draft' | 'published')}
          >
            <SelectTrigger aria-label="发布状态">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="published">published</SelectItem>
              <SelectItem value="draft">draft</SelectItem>
            </SelectContent>
          </Select>
          <Button
            disabled={!selected || !slug}
            onClick={() => {
              void publish()
            }}
          >
            发布到下载中心
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
