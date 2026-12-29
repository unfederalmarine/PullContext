import assert from 'node:assert/strict'
import { test } from 'node:test'
import { indexSnapshot } from '../views/model.ts'
import { blockers, fileCounts, latestMerge, linkedCommits } from '../views/pulls.ts'

const commit = {
  id: 'a',
  author: 'Ada',
  subject: 'Update',
  parents: [],
  time: 11,
  files: [
    { path: 'art.png', binary: true, added: 0, removed: 0 },
    { path: 'text.md', binary: false, added: 2, removed: 5 },
  ],
}
const pull = {
  number: 3,
  title: 'Example',
  commits: ['a', 'b'],
  branch: 'feature',
  openedAt: 10,
  state: 'open',
  review: 'approved',
  checks: [{ name: 'Test', status: 'passed' }],
}

test('commit contributors, PR authors, reviewers and mergers remain distinct', () => {
  const rich = {
    ...pull,
    author: 'Ari',
    reviewers: ['Sam'],
    targetBranch: 'stage',
    labels: ['Docs'],
  }
  const index = indexSnapshot({
    commits: [commit],
    activity: { pulls: [rich, { ...pull, number: 4, state: 'merged', mergedBy: 'Ari' }] },
  })
  const person = (name) => index.people.find((p) => p.name === name)
  assert.equal(person('Ada').authored.length, 0)
  assert.equal(person('Ada').pulls.length, 2)
  assert.equal(person('Ari').authored[0], rich)
  assert.equal(person('Ari').merged[0].number, 4)
  assert.equal(person('Sam').reviewing[0], rich)
  for (const q of ['Sam', 'stage', 'Docs']) assert.deepEqual(index.findPulls(q), [rich])
  assert.equal(index.findPulls('Ari').length, 2)
})

test('unknown dependencies and missing checks prevent a ready result', () => {
  const candidate = { ...pull, dependsOn: [2] }
  const lookup = new Map()
  assert.deepEqual(blockers(pull, lookup), [])
  assert.match(blockers(candidate, lookup)[0], /outside/)
  lookup.set(2, { ...pull, number: 2, dependsOn: [3] })
  assert.match(blockers(candidate, lookup)[0], /open/)
  lookup.set(2, { number: 2, state: 'merged' })
  assert.deepEqual(blockers(candidate, lookup), [])
  assert.deepEqual(blockers({ ...pull, checks: [], review: 'waiting' }, lookup), [
    'No checks recorded',
    'Awaiting review',
  ])
  assert.equal(blockers({ ...pull, state: 'draft' }, lookup).length, 1)
})

test('merge dates sort before missing dates and line totals exclude unavailable records', () => {
  const merged = [{ openedAt: 8 }, { openedAt: 3, mergedAt: 6 }, { openedAt: 1, mergedAt: 9 }]
  assert.deepEqual(
    merged.sort(latestMerge).map((p) => p.openedAt),
    [1, 3, 8],
  )
  const linked = linkedCommits(pull, new Map([['a', commit]]))
  assert.equal(linked.length, 1)
  assert.deepEqual(fileCounts([...linked, { parents: ['a', 'b'], files: [] }]), {
    added: 2,
    removed: 5,
    binaries: 1,
    text: 1,
    merges: 1,
  })
})
