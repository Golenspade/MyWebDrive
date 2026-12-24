import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { apiClient } from '@/lib/api/client'
import { notificationsApi, type AdminNotification } from '@/lib/api/notifications'
import { useAuthStore } from '@/stores/auth-store'

export function AdminNotificationsPage() {
  const token = useAuthStore((state) => state.accessToken)
  const [items, setItems] = useState<AdminNotification[]>([])
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const current = ++requestId.current
    setError('')
    try {
      const items = await notificationsApi.listAll()
      if (current !== requestId.current) return
      setItems(items)
      setTotal(items.length)
    } catch (loadError) {
      if (current !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : '通知加载失败')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!live || !token) return
    const controller = new AbortController()
    void apiClient
      .raw('/admin/notifications/stream', { signal: controller.signal })
      .then(async (response) => {
        if (!response.body) {
          throw new Error('通知实时更新不可用')
        }
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const frames = buffer.split('\n\n')
          buffer = frames.pop() ?? ''
          for (const frame of frames) {
            if (frame.includes('event: notification') || frame.includes('event: snapshot')) {
              void load()
            }
          }
        }
        if (!controller.signal.aborted) {
          throw new Error('通知实时更新已断开')
        }
      })
      .catch((streamError: unknown) => {
        if (controller.signal.aborted) return
        setLive(false)
        setError(streamError instanceof Error ? streamError.message : '通知实时更新失败')
      })
    return () => controller.abort()
  }, [live, token, load])

  async function markRead(id: string) {
    try {
      await notificationsApi.markRead([id])
      await load()
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : '标记已读失败')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">通知中心</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              void load()
            }}
          >
            刷新
          </Button>
          <Button variant={live ? 'default' : 'outline'} onClick={() => setLive((value) => !value)}>
            {live ? '停止实时更新' : '开启实时更新'}
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">共 {total} 条</p>
      {error ? <div className="text-sm text-destructive">{error}</div> : null}
      <div className="space-y-3">
        {items.length === 0 ? <p className="text-sm text-muted-foreground">暂无通知</p> : null}
        {items.map((item) => (
          <Card key={item.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{item.title}</CardTitle>
              {item.unread ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void markRead(item.id)
                  }}
                >
                  标为已读
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">已读</span>
              )}
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {item.description || item.severity}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
