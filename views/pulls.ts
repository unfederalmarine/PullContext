import type { Entry, Request } from '../workspace/data'

export function lastActivity(pull: Request) {
  return Math.max(
    pull.openedAt,
    pull.updatedAt ?? -Infinity,
    pull.reviewedAt ?? -Infinity,
    pull.mergedAt ?? -Infinity,
    pull.queuedAt ?? -Infinity,
  )
}

export function latestMerge(a: Request, b: Request) {
  // Keep missing dates visibly distinct from confirmed merge times.
  return (b.mergedAt ?? -Infinity) - (a.mergedAt ?? -Infinity) || b.openedAt - a.openedAt
}

export function linkedCommits(p: Request, byId: Map<string, Entry>) {
  return p.commits.flatMap((id) => byId.get(id) ?? []).sort((a, b) => b.time - a.time)
}

export function fileCounts(commits: Entry[]) {
  // Do not treat missing merge diffs as zero edits or binary changes as text.
  let added = 0,
    removed = 0,
    binaries = 0,
    text = 0,
    merges = 0
  for (const c of commits) {
    if (c.parents.length > 1) merges++
    for (const file of c.files) {
      if (file.binary) binaries++
      else {
        text++
        added += file.added
        removed += file.removed
      }
    }
  }
  return { added, removed, binaries, text, merges }
}

export function dependencies(p: Request, byNumber: Map<number, Request>) {
  return (p.dependsOn ?? []).map((number) => ({ number, pull: byNumber.get(number) }))
}

export function blockers(p: Request, byNumber: Map<number, Request>) {
  if (p.state === 'merged' || p.state === 'closed') return []
  const reasons: string[] = []
  if (p.state === 'draft') reasons.push('Still a draft')
  for (const status of ['failed', 'pending'] as const) {
    const checks = p.checks.filter((c) => c.status === status)
    if (checks.length)
      reasons.push(
        (status === 'failed' ? 'Failed checks · ' : 'Pending checks · ') +
          checks.map((c) => c.name).join(', '),
      )
  }
  if (!p.checks.length) reasons.push('No checks recorded')
  if (p.review === 'changes') reasons.push('Changes requested')
  if (p.review === 'waiting') reasons.push('Awaiting review')
  for (const { number, pull } of dependencies(p, byNumber)) {
    if (pull?.state === 'merged') continue
    reasons.push('Dependency #' + number + (pull ? ' · ' + pull.state : ' outside this snapshot'))
  }
  return reasons
}
