import { create } from 'zustand'

export type UploadQueueItem = {
  id: string
  fileName: string
  progress: number
  status: 'queued' | 'uploading' | 'completing' | 'done' | 'error'
  error: string | null
}

type UploadState = {
  items: UploadQueueItem[]
  upsert: (item: UploadQueueItem) => void
  remove: (id: string) => void
}

export const useUploadStore = create<UploadState>((set) => ({
  items: [],
  upsert: (item) =>
    set((state) => {
      const index = state.items.findIndex((current) => current.id === item.id)
      if (index === -1) return { items: [...state.items, item] }
      const items = state.items.slice()
      items[index] = item
      return { items }
    }),
  remove: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
}))
