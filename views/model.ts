// Only imported metadata can establish PR authorship or reviewer roles.
import type { Entry as Commit, Request as Pull, Snapshot } from '../workspace/data'
export type { Commit, Pull, Snapshot }
export const statuses = {
  draft: 'Draft',
  review: 'In review',
  changes: 'Changes requested',
  approved: 'Approved',
  merged: 'Merged',
  closed: 'Closed',
}
export type Status = keyof typeof statuses
export const states = Object.keys(statuses) as Status[]
export const reviews = {
  waiting: 'Awaiting review',
  approved: 'Approved',
  changes: 'Changes requested',
}
export const checkLabels = {
  passed: 'Checks passed',
  failed: 'Checks failed',
  pending: 'Checks pending',
  none: 'No checks recorded',
}

export function status(p: Pull): Status {
  if (p.state !== 'open') return p.state
  return p.review === 'waiting' ? 'review' : p.review
}

export function checks(p: Pull) {
  if (!p.checks.length) return 'none'
  if (p.checks.some((check) => check.status === 'failed')) return 'failed'
  if (p.checks.some((check) => check.status === 'pending')) return 'pending'
  return 'passed'
}

export const open = (p: Pull) => p.state === 'open' || p.state === 'draft'

export function signal(p: Pull) {
  if (p.state !== 'open') return { rank: p.state === 'draft' ? 5 : 6, label: statuses[p.state] }
  const result = checks(p)
  if (result === 'failed') return { rank: 0, label: checkLabels.failed }
  if (p.review === 'changes') return { rank: 1, label: reviews.changes }
  if (p.review === 'waiting') return { rank: 2, label: reviews.waiting }
  if (result !== 'passed') return { rank: 3, label: checkLabels[result] }
  return { rank: 4, label: reviews.approved }
}

export function elapsed(ms: number) {
  if (ms < 0) return '—'
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return '<1m'
  if (minutes < 60) return minutes + 'm'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
  return Math.floor(minutes / 1440) + 'd ' + (Math.floor(minutes / 60) % 24) + 'h'
}

export function reviewTime(p: Pull, created: number) {
  if (p.reviewedAt != null) return 'First review in ' + elapsed(p.reviewedAt - p.openedAt)
  if (p.state === 'open' && p.review === 'waiting' && p.openedAt <= created)
    return 'Waiting ' + elapsed(created - p.openedAt)
  return 'First review time unavailable'
}

export function matches(query: string, ...fields: string[]) {
  const q = query.trim().toLowerCase()
  return !q || fields.some((field) => field.toLowerCase().includes(q))
}

export function indexSnapshot(data: Snapshot) {
  const pulls = [...(data.activity?.pulls ?? [])].sort((a, b) => b.openedAt - a.openedAt)
  const commits = [...data.commits].sort((a, b) => b.time - a.time)
  const byId = new Map(commits.map((commit) => [commit.id, commit]))
  const byNumber = new Map(pulls.map((p) => [p.number, p]))
  type Member = {
    name: string
    commits: Commit[]
    pulls: Pull[]
    authored: Pull[]
    reviewing: Pull[]
    merged: Pull[]
  }
  const members = new Map<string, Member>()
  function member(name: string) {
    if (!members.has(name))
      members.set(name, { name, commits: [], pulls: [], authored: [], reviewing: [], merged: [] })
    return members.get(name)!
  }
  for (const commit of commits) {
    const { author } = commit
    member(author).commits.push(commit)
  }
  const authors = new Map<number, string[]>()
  for (const pull of pulls) {
    const linked = new Set<string>()
    for (const id of pull.commits) {
      const commit = byId.get(id)
      if (commit) linked.add(commit.author)
    }
    if (pull.author) member(pull.author).authored.push(pull)
    if (pull.mergedBy) member(pull.mergedBy).merged.push(pull)
    for (const reviewer of new Set(pull.reviewers)) member(reviewer).reviewing.push(pull)
    const participants = new Set([...linked, pull.author, pull.mergedBy, ...(pull.reviewers ?? [])])
    for (const name of participants) if (name) member(name).pulls.push(pull)
    authors.set(pull.number, [...linked])
  }
  const people = [...members.values()].sort((a, b) => b.commits.length - a.commits.length)
  return {
    commits,
    pulls,
    people,
    byId,
    byNumber,
    authors,
    findPulls: (query: string) =>
      pulls.filter((p) =>
        matches(
          query,
          '#' + p.number,
          p.title,
          p.branch,
          p.targetBranch ?? '',
          p.author ?? '',
          p.mergedBy ?? '',
          ...(p.reviewers ?? []),
          ...(p.labels ?? []),
          statuses[status(p)],
          ...authors.get(p.number)!,
          ...p.checks.map((check) => check.name),
          ...p.commits,
        ),
      ),
    findCommits: (query: string) =>
      commits.filter(
        (c) =>
          matches(query, c.id, c.author, c.subject) ||
          c.files.some((file) => matches(query, file.path)),
      ),
  }
}
