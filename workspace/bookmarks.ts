import { useSyncExternalStore } from 'react'

// A report is one document. Its sidebar, board and dialogs share this in-memory list.
let bookmarks: number[] = []
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useBookmarks(): number[] {
  return useSyncExternalStore(subscribe, () => bookmarks)
}
export function toggleBookmark(number: number) {
  bookmarks = bookmarks.includes(number)
    ? bookmarks.filter((n) => n !== number)
    : [number, ...bookmarks]
  for (const listener of listeners) listener()
}
