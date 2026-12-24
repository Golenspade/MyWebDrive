import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from '@ui-sdk/react/meter'

import { formatBytes } from '@/lib/format-bytes'
import type { QuotaBalance } from '@/lib/api/files'

function percent(committed: string, limit: string) {
  try {
    const used = BigInt(committed)
    const cap = BigInt(limit)
    if (cap <= 0n) return 0
    const value = Number((used * 10000n) / cap) / 100
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
  } catch {
    return 0
  }
}

export function QuotaMeter({ quota }: { quota: QuotaBalance | null }) {
  if (!quota) return <p className="text-sm text-muted-foreground">配额信息暂不可用</p>
  const value = percent(quota.committedBytes, quota.limitBytes)
  return (
    <Meter value={value} min={0} max={100} className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <MeterLabel>配额用量</MeterLabel>
        <MeterValue>
          {formatBytes(quota.committedBytes)} / {formatBytes(quota.limitBytes)}
        </MeterValue>
      </div>
      <MeterTrack className="h-2 overflow-hidden rounded-full bg-muted">
        <MeterIndicator className="block h-full bg-primary" />
      </MeterTrack>
      <p className="text-xs text-muted-foreground">可用 {formatBytes(quota.availableBytes)}</p>
    </Meter>
  )
}
