import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  dashboardApi,
  type BusinessDashboard,
  type DashboardRangeKind,
  type SystemDashboard,
} from '@/lib/api/dashboard'
import {
  emptyResource,
  loadingResource,
  readyResource,
  rejectedResource,
  type ResourceState,
} from '@/lib/dashboard/resource-state'
import {
  decimalStringToChartNumber,
  formatDashboardBytes,
  formatDashboardInteger,
} from '@/lib/format-bytes'

function isAbortError(error: unknown) {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

const rangeLabel: Record<DashboardRangeKind, string> = {
  today: '今天',
  '7d': '最近 7 天',
  '30d': '最近 30 天',
}

export function AdminOverviewPage() {
  const [range, setRange] = useState<DashboardRangeKind>('7d')
  const [businessState, setBusinessState] =
    useState<ResourceState<BusinessDashboard>>(emptyResource)
  const [systemState, setSystemState] = useState<ResourceState<SystemDashboard>>(emptyResource)
  const controllers = useRef<{ business?: AbortController; system?: AbortController }>({})
  const businessGeneration = useRef(0)
  const systemGeneration = useRef(0)

  const load = useCallback(
    async (target: 'all' | 'business' | 'system' = 'all') => {
      const loadBusiness = target === 'all' || target === 'business'
      const loadSystem = target === 'all' || target === 'system'
      let businessRequest = 0
      let systemRequest = 0
      if (loadBusiness) {
        businessRequest = ++businessGeneration.current
        controllers.current.business?.abort()
        controllers.current.business = new AbortController()
        setBusinessState((previous) => loadingResource(previous))
      }
      if (loadSystem) {
        systemRequest = ++systemGeneration.current
        controllers.current.system?.abort()
        controllers.current.system = new AbortController()
        setSystemState((previous) => loadingResource(previous))
      }
      const [businessResult, systemResult] = await Promise.allSettled([
        loadBusiness
          ? dashboardApi.business(range, controllers.current.business?.signal)
          : Promise.resolve(null),
        loadSystem
          ? dashboardApi.system(range, controllers.current.system?.signal)
          : Promise.resolve(null),
      ])
      if (loadBusiness && businessRequest === businessGeneration.current) {
        if (businessResult.status === 'fulfilled' && businessResult.value) {
          setBusinessState(readyResource(businessResult.value, businessResult.value.generatedAt))
        } else if (businessResult.status === 'rejected' && !isAbortError(businessResult.reason)) {
          setBusinessState((previous) => rejectedResource(previous, businessResult.reason))
        }
      }
      if (loadSystem && systemRequest === systemGeneration.current) {
        if (systemResult.status === 'fulfilled' && systemResult.value) {
          setSystemState(readyResource(systemResult.value, systemResult.value.generatedAt))
        } else if (systemResult.status === 'rejected' && !isAbortError(systemResult.reason)) {
          setSystemState((previous) => rejectedResource(previous, systemResult.reason))
        }
      }
    },
    [range],
  )

  useEffect(() => {
    void load('all')
  }, [load])

  const business = businessState.data
  const system = systemState.data
  const storage = formatDashboardBytes(business?.totals.committedStorageBytes ?? null)
  const uploadsSeries = useMemo(
    () =>
      business?.activity.uploads.series.map((point) => ({
        name: point.date.slice(5),
        value: decimalStringToChartNumber(point.bytes),
      })) ?? [],
    [business],
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">系统概览</h1>
          <p className="text-sm text-muted-foreground">
            业务分析与系统健康独立加载 · {rangeLabel[range]}
          </p>
        </div>
        <div className="flex gap-2">
          {(['today', '7d', '30d'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={range === value ? 'default' : 'outline'}
              onClick={() => setRange(value)}
            >
              {value === 'today' ? '今天' : value === '7d' ? '7天' : '30天'}
            </Button>
          ))}
          <Button
            onClick={() => {
              void load('all')
            }}
          >
            全部刷新
          </Button>
        </div>
      </div>

      {businessState.status === 'unavailable' || businessState.status === 'stale' ? (
        <div className="flex items-center justify-between rounded-md border border-destructive/40 p-3 text-sm">
          <span>
            业务分析{businessState.status === 'stale' ? '刷新失败，当前显示上次数据' : '暂时不可用'}
            {businessState.error ? `：${businessState.error}` : ''}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void load('business')
            }}
          >
            仅重试此部分
          </Button>
        </div>
      ) : null}
      {systemState.status === 'unavailable' || systemState.status === 'stale' ? (
        <div className="flex items-center justify-between rounded-md border border-destructive/40 p-3 text-sm">
          <span>
            系统健康{systemState.status === 'stale' ? '刷新失败，当前显示上次数据' : '暂时不可用'}
            {systemState.error ? `：${systemState.error}` : ''}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void load('system')
            }}
          >
            仅重试此部分
          </Button>
        </div>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">业务分析</h2>
        <p className="text-xs text-muted-foreground">
          数据覆盖：上传自 {business?.coverage.uploadsFrom ?? '不可用'}；下载自{' '}
          {business?.coverage.downloadsFrom ?? '不可用'}
        </p>
        <p className="text-xs text-muted-foreground">
          读模型更新：{business?.freshness.readModelUpdatedAt ?? '不可用'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>用户总数</CardTitle>
            </CardHeader>
            <CardContent>{formatDashboardInteger(business?.totals.totalUsers ?? null)}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>在线文件</CardTitle>
            </CardHeader>
            <CardContent>{formatDashboardInteger(business?.totals.liveFiles ?? null)}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>承诺存储量</CardTitle>
            </CardHeader>
            <CardContent>
              {storage.value} {storage.unit}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>活跃用户</CardTitle>
            </CardHeader>
            <CardContent>
              {formatDashboardInteger(business?.activity.activeUsers.count ?? null)}
            </CardContent>
          </Card>
        </div>
        <div className="h-64" data-visual-dynamic>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={uploadsSeries}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke="currentColor" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">系统健康</h2>
        <p className="text-sm">Prometheus 状态：{system?.availability ?? '不可用'}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>请求总数</CardTitle>
            </CardHeader>
            <CardContent>
              {formatDashboardInteger(system?.traffic.requestsCount ?? null)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>5XX 错误总数</CardTitle>
            </CardHeader>
            <CardContent>{formatDashboardInteger(system?.traffic.errorsCount ?? null)}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>P95 延迟</CardTitle>
            </CardHeader>
            <CardContent>{system?.traffic.p95Ms ?? '-'}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>待处理 Outbox</CardTitle>
            </CardHeader>
            <CardContent>
              {formatDashboardInteger(system?.pipeline.outboxPending ?? null)}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  )
}
