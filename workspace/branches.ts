import { useSyncExternalStore } from 'react'
import { data } from './data'

export const branchChoices = [
  ...new Set(
    [
      ...data.branches.map((b) => b.name),
      ...data.activity.releases.flatMap((r) => [r.targetBranch, r.sourceBranch]),
      ...data.activity.pulls.flatMap((p) => [p.targetBranch, p.branch]),
    ].filter((name): name is string => Boolean(name)),
  ),
]

const recorded = (stage: 'production' | 'staging') =>
  data.activity.releases
    .filter((r) => r.stage === stage && r.targetBranch)
    .sort((a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity))[0]?.targetBranch
const production =
  recorded('production') ??
  ['main', 'master', 'trunk'].find((s) => branchChoices.includes(s)) ??
  data.branches.find((b) => b.current)?.name ??
  branchChoices[0] ??
  ''
const staging = recorded('staging') ?? ['staging', 'develop'].find((s) => branchChoices.includes(s))
export const defaults = { production, staging: staging && staging !== production ? staging : '' }

// Preferences belong to this open report only. Recorded destinations never change.
let roles = defaults
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useBranches() {
  return useSyncExternalStore(subscribe, () => roles)
}
export function setBranches(next: typeof defaults) {
  if (next.staging && next.staging === next.production) return
  if ([next.production, next.staging].some((name) => name && !branchChoices.includes(name))) return
  roles = next
  for (const listener of listeners) listener()
}
