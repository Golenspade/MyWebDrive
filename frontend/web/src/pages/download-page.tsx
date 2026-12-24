import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { downloadWithTicket, publicationsApi, type Publication } from '@/lib/api/files'
import { formatBytes } from '@/lib/format-bytes'

export function DownloadPage() {
  const [items, setItems] = useState<Publication[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [downloadError, setDownloadError] = useState('')

  useEffect(() => {
    let active = true
    publicationsApi
      .listAll()
      .then((publications) => {
        if (!active) return
        setItems(publications)
        setStatus('ready')
      })
      .catch((loadError: unknown) => {
        if (!active) return
        setError(loadError instanceof Error ? loadError.message : '目录加载失败')
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [])

  async function download(item: Publication) {
    setDownloadError('')
    try {
      const ticket = await publicationsApi.ticket(item.slug)
      await downloadWithTicket(ticket)
    } catch (ticketError) {
      setDownloadError(ticketError instanceof Error ? ticketError.message : '下载失败')
    }
  }

  if (status === 'loading')
    return <main className="p-8 text-sm text-muted-foreground">正在加载发布目录…</main>
  if (status === 'error')
    return <main className="p-8 text-sm text-destructive">发布目录不可用：{error}</main>

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <h1 className="text-2xl font-semibold">软件分发</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          下载凭证仅在点击时签发，且只能使用一次。
        </p>
      </div>
      {downloadError ? <p className="text-sm text-destructive">{downloadError}</p> : null}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">暂无已发布内容</p> : null}
      <div className="grid gap-3">
        {items.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <CardTitle>{item.fileName || item.slug}</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <div className="text-sm text-muted-foreground">
                {item.slug} · {item.sizeBytes ? formatBytes(item.sizeBytes) : '大小未知'}
              </div>
              <Button
                onClick={() => {
                  void download(item)
                }}
              >
                下载
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  )
}
