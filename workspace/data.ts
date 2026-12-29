export type Entry = {
  id: string
  author: string
  parents: string[]
  subject: string
  time: number
  files: { path: string; added: number; removed: number; binary: boolean }[]
}
type Check = { name: string; status: 'passed' | 'failed' | 'pending' }
export type Request = {
  number: number
  title: string
  commits: string[]
  branch: string
  state: 'open' | 'draft' | 'closed' | 'merged'
  review: 'approved' | 'changes' | 'waiting'
  checks: Check[]
  openedAt: number
  author?: string
  targetBranch?: string
  mergedBy?: string
  reviewers?: string[]
  labels?: string[]
  dependsOn?: number[]
  mergedAt?: number
  updatedAt?: number
  queuedAt?: number
  reviewedAt: number | null
}
export type Release = {
  sourceBranch?: string
  targetBranch?: string
  mergedBy?: string
  author?: string
  number?: number
  name: string
  time: number | null
  stage: 'staging' | 'production'
  prs: number[]
  checks: Check[]
}
export type Snapshot = {
  name: string
  demo: boolean
  created: number
  excluded: number
  commits: Entry[]
  branches: { name: string; id: string; current: boolean }[]
  activity: {
    pulls: Request[]
    releases: Release[]
    runs: import('../insights/model').Run[]
    dependencies: { from: string; to: string }[]
  }
}
export const date = (t: number | null) =>
  t === null
    ? 'Date unknown'
    : new Date(t).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
export const data: Snapshot = JSON.parse(document.getElementById('history')!.textContent!)
export const byId = new Map(data.commits.map((c) => [c.id, c]))
export const byNumber = new Map((data.activity?.pulls ?? []).map((p) => [p.number, p]))
export const matches = (s: string, query: string) =>
  s.toLowerCase().includes(query.trim().toLowerCase())
export function search(c: Entry, q: string) {
  return (
    !q ||
    matches(c.subject + ' ' + c.id + ' ' + c.author, q) ||
    c.files.some((f) => matches(f.path, q))
  )
}
export const reachable = (tip: string) => {
  const ids = new Set([tip])
  for (const id of ids) for (const p of byId.get(id)?.parents ?? []) if (byId.has(p)) ids.add(p)
  return ids
}
export type Action = { onCommit: (id: string) => void; onPull: (number: number) => void }
data.activity ??= { pulls: [], runs: [], dependencies: [], releases: [] }
