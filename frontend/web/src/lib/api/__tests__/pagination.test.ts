import { describe, expect, test, vi } from 'vite-plus/test'

import { collectCursorPages, collectOffsetPages } from '../pagination'

describe('collectCursorPages', () => {
  test('follows nextCursor until the last page', async () => {
    const fetchPage = vi.fn(async (cursor?: string) => {
      if (!cursor) {
        return { items: ['a', 'b'], nextCursor: 'page-2' }
      }
      if (cursor === 'page-2') {
        return { items: ['c'], nextCursor: null }
      }
      throw new Error(`unexpected cursor ${cursor}`)
    })

    await expect(collectCursorPages(fetchPage)).resolves.toEqual(['a', 'b', 'c'])
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenNthCalledWith(1, undefined)
    expect(fetchPage).toHaveBeenNthCalledWith(2, 'page-2')
  })
})

describe('collectOffsetPages', () => {
  test('keeps requesting the next page until total items are collected', async () => {
    const fetchPage = vi.fn(async (page: number) => {
      if (page === 1) return { items: ['u1', 'u2'], page: 1, pageSize: 2, total: 3 }
      if (page === 2) return { items: ['u3'], page: 2, pageSize: 2, total: 3 }
      throw new Error(`unexpected page ${page}`)
    })

    await expect(collectOffsetPages(fetchPage, 2)).resolves.toEqual(['u1', 'u2', 'u3'])
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })
})
