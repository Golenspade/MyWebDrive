import { describe, expect, test } from 'vite-plus/test'

import { parseQuotaLimitBytes } from '../format-bytes'

describe('parseQuotaLimitBytes', () => {
  test('keeps quota bytes as a decimal string beyond Number safe integer range', () => {
    expect(parseQuotaLimitBytes('9007199254740993')).toBe('9007199254740993')
    expect(parseQuotaLimitBytes('9PB')).toBe((9n * 1024n ** 5n).toString())
  })

  test('rejects empty and invalid quota input', () => {
    expect(parseQuotaLimitBytes('')).toBeNull()
    expect(parseQuotaLimitBytes('   ')).toBeNull()
    expect(parseQuotaLimitBytes('not-a-size')).toBeNull()
  })
})
