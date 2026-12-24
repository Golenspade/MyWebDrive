import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { downloadWithTicket, shareDownloadApi } from '@/lib/api/files'

export function SharePage() {
  const { token = '' } = useParams()
  const [password, setPassword] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const requestId = useRef(0)
  const tokenRef = useRef(token)
  const downloadAbort = useRef<AbortController | null>(null)
  const downloadingRef = useRef(false)
  tokenRef.current = token

  useEffect(() => {
    requestId.current += 1
    downloadAbort.current?.abort()
    downloadAbort.current = null
    downloadingRef.current = false
    setPassword('')
    setNeedsPassword(false)
    setError('')
    setBusy(false)
  }, [token])

  async function download(withPassword: boolean) {
    if (downloadingRef.current) return
    downloadingRef.current = true
    const current = ++requestId.current
    const startedToken = token
    downloadAbort.current?.abort()
    const controller = new AbortController()
    downloadAbort.current = controller
    setBusy(true)
    setError('')
    try {
      const ticket = await shareDownloadApi.ticket(
        startedToken,
        withPassword ? password : undefined,
      )
      if (
        current !== requestId.current ||
        tokenRef.current !== startedToken ||
        controller.signal.aborted
      ) {
        return
      }
      await downloadWithTicket(ticket, { signal: controller.signal })
    } catch (err) {
      if (
        current !== requestId.current ||
        tokenRef.current !== startedToken ||
        controller.signal.aborted
      ) {
        return
      }
      if (!withPassword) {
        setNeedsPassword(true)
        setError('此分享需要密码，或链接已失效')
      } else {
        setError(err instanceof Error ? err.message : '分享下载失败')
      }
    } finally {
      if (current === requestId.current && tokenRef.current === startedToken) {
        downloadingRef.current = false
        setBusy(false)
      }
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">分享下载</h1>
      <p className="text-sm text-muted-foreground">下载凭证仅在确认后签发。</p>
      {error ? (
        <div className="rounded-md border border-destructive/40 p-3 text-sm">{error}</div>
      ) : null}
      {needsPassword ? (
        <div className="space-y-2">
          <Label htmlFor="share-password">分享密码</Label>
          <Input
            id="share-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
      ) : null}
      <Button
        disabled={busy || (needsPassword && password.length === 0)}
        onClick={() => {
          void download(needsPassword)
        }}
      >
        {needsPassword ? '提交密码并下载' : '下载文件'}
      </Button>
    </main>
  )
}
