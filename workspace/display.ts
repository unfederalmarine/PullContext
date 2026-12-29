import { createContext } from 'react'
export const defaultStyle = {
  compact: false,
  dashed: false,
  initials: false,
  avatars: new Map<string, number>(),
}
export const Display = createContext(defaultStyle)
