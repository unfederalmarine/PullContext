import type { Commit, Pull, Run, Snapshot } from './model'

const dayMs = 86_400_000
export const utcDay = (time: number) => Math.floor(time / dayMs) * dayMs
export const dateField = (time: number) => new Date(time).toISOString().slice(0, 10)
export type Selection = {
  period: string
  start: string
  end: string
  author: string
  state: string
  base: string
}
export function initialSelection(created: number, period = 'all'): Selection {
  return {
    period,
    start: dateField(created - 6 * dayMs),
    end: dateField(created),
    author: '',
    state: '',
    base: '',
  }
}

export type Dates = { from: number; until: number }
export function periods(created: number, selection: Selection) {
  if (selection.period === 'all') return {}
  const custom = selection.period === 'custom'
  const from = custom
    ? Date.parse(selection.start)
    : utcDay(created) - (Number(selection.period) - 1) * dayMs
  const until = (custom ? Date.parse(selection.end) : utcDay(created)) + dayMs
  if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until) return { invalid: true }
  return { current: { from, until }, previous: { from: from - (until - from), until: from } }
}
export const inside = (dates: Dates | undefined, t: number | null | undefined) =>
  t != null && (!dates || (t >= dates.from && t < dates.until))
export const inWindow = (p: Pull, dates?: Dates) =>
  inside(dates, p.openedAt) || (p.state === 'merged' && inside(dates, p.mergedAt))
export const distinct = (items: (string | undefined)[]) =>
  [...new Set(items.filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b))

export function pullStats(pulls: Pull[], created: number, dates?: Dates) {
  const opened = pulls.filter((p) => inside(dates, p.openedAt))
  const merged = pulls.filter((p) => p.state === 'merged' && (!dates || inside(dates, p.mergedAt)))
  const open = pulls.filter((p) => p.state === 'open')
  const waiting = open.filter((p) => p.review === 'waiting')
  const median = (times: number[]) => {
    const sorted = times.filter((t) => t >= 0).sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null
  }
  return {
    opened,
    merged,
    open,
    waiting,
    age: median(open.map((p) => created - p.openedAt)),
    mergeTime: median(merged.flatMap((p) => (p.mergedAt == null ? [] : [p.mergedAt - p.openedAt]))),
    undated: merged.filter((p) => p.mergedAt == null).length,
  }
}

export function pullSeries(pulls: Pull[], dates?: Dates) {
  const times = pulls.flatMap((p) =>
    p.mergedAt != null && p.state === 'merged' ? [p.openedAt, p.mergedAt] : [p.openedAt],
  )
  if (!times.length) return []
  const start = dates?.from ?? utcDay(Math.min(...times))
  const stop = dates?.until ?? utcDay(Math.max(...times)) + dayMs
  const step = Math.ceil((stop - start) / dayMs / 28) * dayMs
  // Count each action in its own interval. A PR can open and merge on different days.
  return Array.from({ length: Math.ceil((stop - start) / step) }, (_, i) => {
    const bucket = { from: start + step * i, until: Math.min(stop, start + step * (i + 1)) }
    return {
      ...bucket,
      opened: pulls.filter((p) => inside(bucket, p.openedAt)).length,
      merged: pulls.filter((p) => p.state === 'merged' && inside(bucket, p.mergedAt)).length,
    }
  })
}

// Each path is visited once per commit, regardless of how many PRs share that commit.
export function linkedCommits(commits: Commit[], pulls: Pull[]) {
  const linked = new Set(pulls.flatMap((p) => p.commits))
  return commits.filter((c) => linked.has(c.id))
}

export function grouped<T>(items: T[], keys: (item: T) => string[]) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    for (const key of new Set(keys(item))) {
      const list = groups.get(key)
      if (list) list.push(item)
      else groups.set(key, [item])
    }
  }
  return [...groups].sort(
    ([a, left], [b, right]) => right.length - left.length || a.localeCompare(b),
  )
}

export function findPulls(pulls: Pull[], commits: Commit[]) {
  const ids = new Set(commits.map((c) => c.id))
  return pulls.filter((p) => p.commits.some((id) => ids.has(id)))
}

export function timeline(data: Snapshot) {
  const events: { time: number; label: string; title: string; pr?: number; commit?: string }[] = []
  for (const c of data.commits)
    events.push({ time: c.time, label: 'Commit', title: c.subject, commit: c.id })
  for (const p of data.activity?.pulls ?? []) {
    const item = { title: '#' + p.number + ' ' + p.title, pr: p.number }
    events.push({ ...item, label: 'Opened', time: p.openedAt })
    if (p.reviewedAt != null) events.push({ ...item, label: 'Reviewed', time: p.reviewedAt })
    if (p.state === 'merged' && p.mergedAt != null)
      events.push({ ...item, label: 'Merged', time: p.mergedAt })
  }
  for (const r of data.activity?.releases ?? []) {
    if (r.time != null) events.push({ time: r.time, title: r.name, label: r.stage })
  }
  for (const r of data.activity?.runs ?? []) {
    events.push({
      time: r.startedAt,
      title: r.agent,
      label: 'Agent started',
      pr: r.pr ?? undefined,
    })
  }
  return events.sort((a, b) => b.time - a.time)
}

export function usage(runs: Run[]) {
  const cost = runs.flatMap((r) => (r.costUsd == null ? [] : [r.costUsd]))
  const tokens = runs.flatMap((r) => (r.tokens == null ? [] : [r.tokens]))
  const seconds = runs.flatMap((r) =>
    r.finishedAt == null ? [] : [(r.finishedAt - r.startedAt) / 1000],
  )
  const total = (values: number[]) => values.reduce((sum, n) => n + sum, 0)
  return {
    cost: total(cost),
    tokens: total(tokens),
    seconds: total(seconds),
    withCost: cost.length,
    withTokens: tokens.length,
    withDuration: seconds.length,
  }
}

export function forecast(runs: number, minutes: number, slots: number, unitCost: number) {
  if (
    ![runs, minutes, slots, unitCost].every((n) => Number.isFinite(n) && n >= 0) ||
    !Number.isInteger(runs) ||
    !Number.isInteger(slots) ||
    !slots ||
    !minutes
  )
    return null
  const elapsed = Math.ceil(runs / slots) * minutes
  const cost = runs * unitCost
  return Number.isFinite(elapsed) && Number.isFinite(cost) ? { elapsed, cost } : null
}
