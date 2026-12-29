import type { Entry as Commit, Request as Pull, Snapshot } from '../workspace/data'
export type { Snapshot }
type FileChange = Commit['files'][number]
export type Lane = {
  key: string
  title: string
  branch: string
  head: boolean
  pull?: Pull
  commits: Commit[]
  tone: string
}

export type Scope = 'active' | 'pulls' | 'branches'
const tones = ['#2872d2', '#09826d', '#a933b6', '#d0662b', '#644ac4', '#007d99']
const color = (i: number) => tones[i % tones.length]
const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})
const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})
const day = (t: number) => Math.floor(t / 86400000)
export const stamp = (time: number, created: number) =>
  day(time) === day(created) ? clock.format(time) : shortDate.format(time)
export const isActive = (p: Pull) => p.state === 'open' || p.state === 'draft'

export function changes(commits: Commit[]) {
  const paths = new Map<string, FileChange>()
  let added = 0,
    removed = 0
  for (const c of commits)
    for (const f of c.files) {
      const prev = paths.get(f.path)
      paths.set(f.path, {
        path: f.path,
        added: (prev?.added ?? 0) + f.added,
        removed: (prev?.removed ?? 0) + f.removed,
        binary: f.binary || !!prev?.binary,
      })
      added += f.added
      removed += f.removed
    }
  return {
    added,
    removed,
    files: Array.from(paths.values()).sort((a, b) => b.added + b.removed - (a.added + a.removed)),
  }
}

// Keep Git's ordering. A shared commit belongs to each reachable branch, but
// appears once in the feed. Imported links outside the snapshot stay unmatched.
export function indexSnapshot(data: Snapshot) {
  const byId = new Map(data.commits.map((c) => [c.id, c]))
  const branches: Lane[] = data.branches.map((b, i) => {
    const stack = [b.id],
      visited = new Set<string>()
    while (stack.length) {
      const id = stack.pop()!
      const c = byId.get(id)
      if (!c || visited.has(id)) continue
      visited.add(id)
      stack.push(...c.parents)
    }
    const commits = data.commits.filter((c) => visited.has(c.id))
    return {
      key: 'branch-' + i,
      head: b.current,
      title: b.name,
      branch: b.name,
      commits,
      tone: color(i),
    }
  })
  const pulls: Lane[] = (data.activity?.pulls ?? []).map((p, i) => {
    const ids = new Set(p.commits)
    return {
      key: 'pr-' + p.number,
      head: false,
      title: p.title,
      branch: p.branch,
      pull: p,
      commits: data.commits.filter((c) => ids.has(c.id)),
      tone: color(i),
    }
  })
  return { branches, pulls, active: pulls.filter((l) => isActive(l.pull!)) }
}

export function filterWorktree(data: Snapshot, lanes: Lane[], query: string) {
  const key = query.trim().toLowerCase()
  if (!key) return { lanes, feed: data.commits }
  const contains = (s: string) => s.toLowerCase().includes(key)
  const matches = new Set(
    data.commits.filter(
      (c) => [c.id, c.author, c.subject].some(contains) || c.files.some((f) => contains(f.path)),
    ),
  )
  const selection = new Set(matches)
  const found = lanes.filter((l) => {
    if (
      contains(l.branch) ||
      contains(l.title) ||
      (l.pull &&
        [
          '#' + l.pull.number,
          l.pull.author,
          l.pull.targetBranch,
          l.pull.mergedBy,
          ...(l.pull.reviewers ?? []),
          ...(l.pull.labels ?? []),
          ...l.pull.checks.map((c) => c.name),
        ].some((value) => value && contains(value)))
    ) {
      l.commits.forEach((c) => selection.add(c))
      return true
    }
    return l.commits.some((c) => matches.has(c))
  })
  return { lanes: found, feed: data.commits.filter((c) => selection.has(c)) }
}
