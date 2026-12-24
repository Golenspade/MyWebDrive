import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { adminApi, type QuotaPoolPlan, type UsersResp } from '@/lib/api/admin'
import type { Role } from '@/lib/api/auth'
import { ApiError } from '@/lib/api/client'
import { formatBytes, parseQuotaLimitBytes } from '@/lib/format-bytes'
import { useAuthStore } from '@/stores/auth-store'

export function AdminUsersPage() {
  const role = useAuthStore((state) => state.role)
  const canManage = role === 'admin'
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<UsersResp>({ items: [], page: 1, pageSize: 10, total: 0 })
  const [pool, setPool] = useState<QuotaPoolPlan | null>(null)
  const [poolFailed, setPoolFailed] = useState(false)
  const poolRequestId = useRef(0)
  const [error, setError] = useState('')
  const [quotaUserId, setQuotaUserId] = useState<string | null>(null)
  const [quotaInput, setQuotaInput] = useState('')
  const requestId = useRef(0)
  const loadRef = useRef<() => Promise<void>>(async () => undefined)
  const totalPages = useMemo(() => Math.max(1, Math.ceil((data.total || 0) / 10)), [data.total])

  const load = useCallback(async () => {
    const current = ++requestId.current
    setError('')
    try {
      const users = await adminApi.listUsers({ q: query, page, pageSize: 10 })
      if (current !== requestId.current) return
      setData(users)
    } catch (loadError) {
      if (current !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : '用户列表加载失败')
    }
  }, [page, query])
  loadRef.current = load

  useEffect(() => {
    setData((current) => ({ ...current, items: [] }))
    void load()
  }, [load])

  const loadPool = useCallback(async () => {
    const current = ++poolRequestId.current
    setPoolFailed(false)
    try {
      const plan = await adminApi.previewQuotaPool()
      if (current === poolRequestId.current) setPool(plan)
    } catch {
      if (current !== poolRequestId.current) return
      setPool(null)
      setPoolFailed(true)
    }
  }, [])

  useEffect(() => {
    void loadPool()
  }, [loadPool])

  function refresh() {
    void loadPool()
    void loadRef.current()
  }

  async function changeRole(id: string, nextRole: Role) {
    if (!canManage) return
    try {
      await adminApi.setRole(id, nextRole)
      refresh()
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : '修改角色失败')
    }
  }

  async function rebalance() {
    if (!canManage) return
    try {
      setPool(await adminApi.rebalanceQuotaPool())
      refresh()
    } catch (rebalanceError) {
      setError(rebalanceError instanceof Error ? rebalanceError.message : '自动分配失败')
    }
  }

  async function saveQuota() {
    if (!quotaUserId || !canManage) return
    const limitBytes = parseQuotaLimitBytes(quotaInput)
    if (limitBytes == null) {
      setError('请输入有效的配额，例如 10GB')
      return
    }
    try {
      await adminApi.setQuota(quotaUserId, limitBytes)
      setQuotaUserId(null)
      refresh()
    } catch (quotaError) {
      setError(
        quotaError instanceof ApiError && quotaError.status === 409
          ? '超出存储池容量，请先按池自动分配或降低其他用户限额'
          : quotaError instanceof Error
            ? quotaError.message
            : '保存失败',
      )
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">用户管理</h1>
        <Button variant="outline" onClick={refresh}>
          刷新
        </Button>
      </div>
      {error ? <div className="text-sm text-destructive">{error}</div> : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>存储池</CardTitle>
          <div className="flex items-center gap-2">
            <Button
              disabled={!canManage}
              onClick={() => {
                void rebalance()
              }}
            >
              按池自动分配
            </Button>
            {!canManage ? (
              <span className="text-xs text-muted-foreground">
                Superuser 可预览，仅 Admin 可执行
              </span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {poolFailed ? (
            <p role="alert" className="text-sm text-destructive">
              存储池预览加载失败，请刷新重试
            </p>
          ) : pool ? (
            <Table aria-label="存储池分配">
              <TableHeader>
                <TableRow>
                  <TableHead>用户</TableHead>
                  <TableHead>占用</TableHead>
                  <TableHead>原限额</TableHead>
                  <TableHead>新限额</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pool.allocations.map((row) => (
                  <TableRow key={row.userId}>
                    <TableCell>{row.userId}</TableCell>
                    <TableCell>{formatBytes(row.occupiedBytes)}</TableCell>
                    <TableCell>{formatBytes(row.previousLimitBytes)}</TableCell>
                    <TableCell>{formatBytes(row.limitBytes)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">正在读取存储池…</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>用户列表</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="搜索邮箱/姓名"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
            <Button
              onClick={() => {
                if (page !== 1) setPage(1)
                else void load()
              }}
            >
              搜索
            </Button>
          </div>
          <Table aria-label="用户列表">
            <TableHeader>
              <TableRow>
                <TableHead>邮箱</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>配额</TableHead>
                <TableHead>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <Link className="underline" to={`/admin/users/${user.id}`}>
                      {user.email}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {canManage ? (
                      <Select
                        value={user.role}
                        onValueChange={(value) => {
                          void changeRole(user.id, value as Role)
                        }}
                      >
                        <SelectTrigger aria-label={`修改 ${user.email} 的角色`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">user</SelectItem>
                          <SelectItem value="superuser">superuser</SelectItem>
                          <SelectItem value="admin">admin</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      user.role
                    )}
                  </TableCell>
                  <TableCell>
                    {user.quota
                      ? `${formatBytes(user.quota.committedBytes)} / ${formatBytes(user.quota.limitBytes)}`
                      : '-'}
                  </TableCell>
                  <TableCell>
                    {canManage ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setQuotaUserId(user.id)
                          setQuotaInput('')
                        }}
                      >
                        调整配额
                      </Button>
                    ) : (
                      '只读'
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              上一页
            </Button>
            <Button
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              下一页
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={quotaUserId !== null}
        onOpenChange={(open) => {
          if (!open) setQuotaUserId(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>调整配额</DialogTitle>
            <DialogDescription className="break-all text-sm text-muted-foreground">
              用户：{data.items.find((user) => user.id === quotaUserId)?.email ?? quotaUserId}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="quota-input">新限额，例如 10GB</Label>
            <Input
              id="quota-input"
              value={quotaInput}
              onChange={(event) => setQuotaInput(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                void saveQuota()
              }}
            >
              保存配额
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
