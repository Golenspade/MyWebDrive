const MAX_PAGES = 100

export async function collectCursorPages<T>(
  fetchPage: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>,
): Promise<T[]> {
  const items: T[] = []
  let cursor: string | undefined
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response = await fetchPage(cursor)
    items.push(...response.items)
    if (!response.nextCursor) return items
    cursor = response.nextCursor
  }
  throw new Error('列表分页未结束')
}

export async function collectOffsetPages<T>(
  fetchPage: (
    page: number,
  ) => Promise<{ items: T[]; page: number; pageSize: number; total: number }>,
  _pageSize: number,
): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await fetchPage(page)
    items.push(...response.items)
    if (items.length >= response.total || response.items.length === 0) return items
  }
  throw new Error('列表分页未结束')
}
