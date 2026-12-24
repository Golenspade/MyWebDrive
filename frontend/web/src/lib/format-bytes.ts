const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'] as const

export function formatBytes(value: string | number | null): string {
  if (value == null || value === '') return '-'
  let bytes: bigint
  try {
    bytes = BigInt(value)
  } catch {
    return '-'
  }
  const zero = BigInt(0)
  if (bytes === zero) return '0 B'
  const negative = bytes < zero
  const magnitude = negative ? -bytes : bytes
  let unitIndex = 0
  let divisor = BigInt(1)
  const base = BigInt(1024)
  while (unitIndex < BYTE_UNITS.length - 1 && magnitude >= divisor * base) {
    divisor *= base
    unitIndex += 1
  }
  if (unitIndex === 0) return `${negative ? '-' : ''}${magnitude} B`
  const hundredths = (magnitude * BigInt(100) + divisor / BigInt(2)) / divisor
  const whole = hundredths / BigInt(100)
  const fraction = (hundredths % BigInt(100)).toString().padStart(2, '0')
  return `${negative ? '-' : ''}${whole}.${fraction} ${BYTE_UNITS[unitIndex]}`
}

export function formatDashboardBytes(value: string | null): { value: string; unit: string } {
  if (value == null) return { value: '-', unit: '' }
  let bytes: bigint
  try {
    bytes = BigInt(value)
  } catch {
    return { value: '-', unit: '' }
  }
  const zero = BigInt(0)
  const one = BigInt(1)
  const hundred = BigInt(100)
  const base = BigInt(1024)
  const negative = bytes < zero
  const magnitude = negative ? -bytes : bytes
  let unitIndex = 0
  let divisor = one
  while (unitIndex < BYTE_UNITS.length - 1 && magnitude >= divisor * base) {
    divisor *= base
    unitIndex += 1
  }
  const hundredths = (magnitude * hundred + divisor / BigInt(2)) / divisor
  const whole = hundredths / hundred
  const fraction = (hundredths % hundred).toString().padStart(2, '0')
  return {
    value: `${negative ? '-' : ''}${whole}.${fraction}`,
    unit: BYTE_UNITS[unitIndex],
  }
}

export function formatDashboardInteger(value: string | null): string {
  if (value == null) return '-'
  try {
    return BigInt(value).toLocaleString('zh-CN')
  } catch {
    return '-'
  }
}

export function decimalStringToChartNumber(value: string | null | undefined): number | null {
  if (value == null) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function parseBytes(input: string): number {
  if (!input) return 0
  const s = String(input).trim()
  if (!s) return 0
  const m = s.match(/^\s*([0-9]+(?:\.[0-9]+)?)\s*([kKmMgGtTpP]?[bB])?\s*$/)
  if (!m) return Number.isFinite(Number(s)) ? Math.floor(Number(s)) : 0
  const val = Number(m[1])
  const unit = (m[2] || '').toLowerCase()
  const K = 1024
  if (!unit || unit === 'b') return Math.floor(val)
  if (unit === 'kb') return Math.floor(val * K)
  if (unit === 'mb') return Math.floor(val * K * K)
  if (unit === 'gb') return Math.floor(val * K * K * K)
  if (unit === 'tb') return Math.floor(val * K * K * K * K)
  if (unit === 'pb') return Math.floor(val * K * K * K * K * K)
  return Math.floor(val)
}

const QUOTA_UNIT_MULTIPLIER: Record<string, bigint> = {
  '': 1n,
  b: 1n,
  kb: 1024n,
  mb: 1024n ** 2n,
  gb: 1024n ** 3n,
  tb: 1024n ** 4n,
  pb: 1024n ** 5n,
}

export function parseQuotaLimitBytes(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  const match = value.match(/^([0-9]+)(?:\.([0-9]+))?\s*([kKmMgGtTpP]?[bB])?\s*$/)
  if (!match) return null
  const unit = (match[3] || '').toLowerCase()
  const multiplier = QUOTA_UNIT_MULTIPLIER[unit]
  if (multiplier == null) return null
  const fraction = match[2] ?? ''
  const scale = 10n ** BigInt(fraction.length)
  const numerator = BigInt(match[1]) * scale + (fraction ? BigInt(fraction) : 0n)
  return ((numerator * multiplier) / scale).toString()
}
