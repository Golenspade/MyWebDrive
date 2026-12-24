import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'

import { dashboardApi, type BusinessDashboard, type SystemDashboard } from '@/lib/api/dashboard'
import { AdminOverviewPage } from '../admin-overview-page'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('@/lib/api/dashboard', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/dashboard')>('@/lib/api/dashboard')
  return {
    ...actual,
    dashboardApi: {
      business: vi.fn(),
      system: vi.fn(),
    },
  }
})

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root | null = null
let container: HTMLDivElement | null = null

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  container?.remove()
  root = null
  container = null
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function business(totalUsers: string, range: 'today' | '7d' | '30d'): BusinessDashboard {
  return {
    range: { kind: range, timezone: 'Asia/Shanghai', start: '', end: '' },
    generatedAt: '2026-12-24T00:00:00.000Z',
    coverage: { uploadsFrom: null, downloadsFrom: null, complete: true },
    totals: { totalUsers, liveFiles: '0', committedStorageBytes: '0' },
    activity: {
      uploads: { count: '0', bytes: '0', series: [] },
      downloads: { count: '0', bytes: '0', series: [] },
      activeUsers: { count: '0', series: [] },
    },
    freshness: { readModelUpdatedAt: null, lagSeconds: null },
  }
}

function system(range: 'today' | '7d' | '30d'): SystemDashboard {
  return {
    range: { kind: range, timezone: 'Asia/Shanghai' },
    generatedAt: '2026-12-24T00:00:00.000Z',
    availability: 'available',
    traffic: {
      requestsCount: '1',
      errorsCount: '0',
      errorRate: 0,
      p95Ms: 1,
      p99Ms: 1,
    },
    pipeline: {
      outboxPending: '0',
      oldestOutboxAgeSeconds: 0,
      analyticsLagSeconds: 0,
      downloadTelemetry: 'healthy',
    },
    services: [],
  }
}

describe('AdminOverviewPage', () => {
  test('ignores an aborted previous range after a newer range succeeds', async () => {
    let rejectSeven: ((reason?: unknown) => void) | null = null
    vi.mocked(dashboardApi.business).mockImplementation((range) => {
      if (range === '7d') {
        return new Promise((_, reject) => {
          rejectSeven = reject
        })
      }
      return Promise.resolve(business('42', 'today'))
    })
    vi.mocked(dashboardApi.system).mockImplementation((range) => Promise.resolve(system(range)))

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(<AdminOverviewPage />)
    })

    const today = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === '今天',
    )
    expect(today).toBeTruthy()
    await act(async () => {
      today?.click()
    })
    expect(container.textContent).toContain('42')

    await act(async () => {
      rejectSeven?.(new DOMException('Aborted', 'AbortError'))
    })

    expect(container.textContent).toContain('42')
    expect(container.textContent).not.toContain('业务分析暂时不可用')
    expect(container.textContent).not.toContain('刷新失败')
    expect(container.textContent).not.toContain('Aborted')
  })
})
