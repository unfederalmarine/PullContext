export type Check = { name: string; status: 'passed' | 'pending' | 'failed' }
export type Run = {
  agent: string
  startedAt: number
  queuedAt: number | null
  pr: number | null
  tool?: string
  tokens?: number
  finishedAt?: number
  costUsd?: number
  steps: (Check & { durationMs?: number })[]
}
export type Pull = {
  number: number
  title: string
  branch: string
  state: 'open' | 'draft' | 'merged' | 'closed'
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
  commits: string[]
}
export type Commit = {
  id: string
  parents?: string[]
  author: string
  subject: string
  time: number
  files: { path: string; added: number; removed: number; binary: boolean }[]
}
export type Snapshot = {
  name: string
  demo: boolean
  created: number
  excluded?: number
  commits: Commit[]
  activity?: {
    runs: Run[]
    pulls: Pull[]
    releases: import('../workspace/data').Release[]
  }
}
export type ViewProps = {
  data: Snapshot
  query: string
  onCommit: (id: string) => void
  onPull: (number: number) => void
}

const date = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
const time = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
})
export const stamp = (ms: number) => date.format(ms) + ' · ' + time.format(ms) + ' UTC'
export const day = (ms: number) => date.format(ms)
export const hour = (h: number) => String(h).padStart(2, '0') + ':00'
export const DAY = 86400000
export const count = (n: number, name: string) =>
  n.toLocaleString() + ' ' + name + (n === 1 ? '' : 's')

export function duration(ms: number | null) {
  if (ms == null) return '—'
  if (ms < 3600000) {
    const ticks = Math.round(ms / 100)
    if (ms > 0 && !ticks) return '<0.1s'
    if (ticks < 600) return ticks / 10 + 's'
    if (ticks === 36000) return '1h'
    const remainder = (ticks % 600) / 10
    return Math.floor(ticks / 600) + 'm' + (remainder ? ' ' + remainder + 's' : '')
  }
  const mins = Math.floor(ms / 60000)
  if (mins < 1440) return Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '')
  return Math.floor(mins / 1440) + 'd ' + Math.floor((mins % 1440) / 60) + 'h'
}

export function status(checks: Check[]) {
  if (!checks.length) return 'unknown'
  if (checks.some((c) => c.status === 'failed')) return 'failed'
  if (checks.some((c) => c.status === 'pending')) return 'pending'
  return 'passed'
}
export const wait = (run: Run) => (run.queuedAt == null ? null : run.startedAt - run.queuedAt)
export const matches = (q: string, ...terms: (string | number)[]) =>
  !q || terms.some((t) => String(t).toLowerCase().includes(q))
export const matchesPull = (q: string, p: Pull) =>
  matches(
    q,
    p.title,
    p.branch,
    p.author ?? '',
    p.targetBranch ?? '',
    ...(p.labels ?? []),
    ...(p.reviewers ?? []),
    '#' + p.number,
    p.review,
    p.state,
    ...p.checks.map((c) => c.name),
  )
export const matchesCommit = (q: string, c: Commit) =>
  matches(q, c.subject, c.author, c.id) || c.files.some((f) => matches(q, f.path))
export function matchingRuns(data: Snapshot, q: string) {
  const pulls = new Map(data.activity?.pulls.map((p) => [p.number, p]))
  return (data.activity?.runs ?? [])
    .filter((run) => {
      const p = run.pr != null ? pulls.get(run.pr) : undefined
      return (
        matches(
          q,
          run.agent,
          run.tool ?? '',
          run.pr ? '#' + run.pr : '',
          ...run.steps.map((s) => s.name),
        ) ||
        (p && matchesPull(q, p))
      )
    })
    .sort((a, b) => b.startedAt - a.startedAt)
}

function hours() {
  return Array<number>(24).fill(0)
}
export function workload(runs: Run[]) {
  const totals = hours()
  const byAgent = new Map<
    string,
    { name: string; starts: number[]; runs: number; waits: number[] }
  >()
  let longest: Run | undefined
  for (const r of runs) {
    const h = new Date(r.startedAt).getUTCHours()
    const a = byAgent.get(r.agent) ?? {
      name: r.agent,
      starts: hours(),
      runs: 0,
      waits: [] as number[],
    }
    totals[h]++
    a.starts[h]++
    a.runs++
    const delay = wait(r)
    if (delay !== null) {
      a.waits.push(delay)
      if (!longest || delay > wait(longest)!) longest = r
    }
    byAgent.set(r.agent, a)
  }
  const agents = Array.from(byAgent.values()).sort(
    (a, b) => b.runs - a.runs || a.name.localeCompare(b.name),
  )
  const peak = totals.indexOf(Math.max(...totals))
  return {
    agents,
    totals,
    peak,
    longest,
    scale: Math.max(1, ...agents.map((a) => Math.max(...a.starts))),
  }
}

// The first path component groups changes by folder. Root files have a separate bucket.
export const folder = (path: string) =>
  path.includes('/') ? path.slice(0, path.indexOf('/')) : '/'
// Labels are local to the mounted view. The underlying folders stay distinct
// even if two names coincide, so a label can never change the evidence.
export function folderTiles(areas: [string, number][], labels: ReadonlyMap<string, string>) {
  const tiles = areas.slice(0, 6).map(([key, amount], color) => ({
    name: labels.get(key) ?? key,
    folders: [key],
    amount,
    color,
  }))
  const rest = areas.slice(6)
  if (rest.length)
    tiles.push({
      name: 'Other folders',
      folders: rest.map(([key]) => key),
      amount: rest.reduce((n, [, amount]) => n + amount, 0),
      color: 6,
    })
  return tiles
}
export function summarize(commits: Commit[]) {
  const authors = new Map<string, number>()
  const areas = new Map<string, number>()
  const files = new Map<string, { path: string; added: number; removed: number; touches: number }>()
  let added = 0,
    removed = 0,
    touches = 0,
    withPaths = 0,
    skippedMerges = 0,
    binaries = 0
  for (const c of commits) {
    authors.set(c.author, (authors.get(c.author) ?? 0) + 1)
    if (c.files.length) withPaths++
    else if ((c.parents?.length ?? 0) > 1) skippedMerges++
    for (const f of c.files) {
      if (f.binary) binaries++
      const bucket = folder(f.path)
      areas.set(bucket, (areas.get(bucket) ?? 0) + 1)
      const file = files.get(f.path) ?? { path: f.path, added: 0, removed: 0, touches: 0 }
      file.touches++
      touches++
      file.added += f.added
      file.removed += f.removed
      added += f.added
      removed += f.removed
      files.set(f.path, file)
    }
  }
  const ranked = (m: Map<string, number>) =>
    Array.from(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return {
    added,
    removed,
    touches,
    withPaths,
    skippedMerges,
    binaries,
    areas: ranked(areas),
    authors: ranked(authors),
    files: Array.from(files.values()).sort(
      (a, b) => b.touches - a.touches || b.added + b.removed - a.added - a.removed,
    ),
  }
}

// Use at most 28 equal-width UTC buckets, even for sparse histories spanning years.
export function series(commits: Commit[]) {
  if (!commits.length) return []
  const days = commits.map((c) => Math.floor(c.time / DAY))
  const start = Math.min(...days)
  const span = Math.max(...days) - start + 1
  const width = Math.ceil(span / 28)
  const bars = Array.from({ length: Math.ceil(span / width) }, (_, i) => ({
    from: (start + i * width) * DAY,
    to: (start + Math.min((i + 1) * width, span) - 1) * DAY,
    added: 0,
    removed: 0,
    commits: 0,
  }))
  commits.forEach((c, i) => {
    const bucket = bars[Math.floor((days[i] - start) / width)]
    bucket.commits++
    for (const f of c.files) {
      bucket.added += f.added
      bucket.removed += f.removed
    }
  })
  return bars
}
