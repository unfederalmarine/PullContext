import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/example.mjs'
import { DAY, status, workload, matchingRuns, series, summarize, duration, folderTiles } from './model.ts'

const created = Date.UTC(2026, 11, 29, 15, 0)
const demo = example(created)

test('short durations retain seconds and round cleanly across units', () => {
  assert.equal(duration(113500), '1m 53.5s')
  assert.equal(duration(59999), '1m')
  assert.equal(duration(3600000), '1h')
})

test('folder names do not change evidence, even with repeated names or a remainder tile', () => {
  const areas = Array.from({ length: 8 }, (_, i) => ['folder-' + i, 8 - i])
  const labels = new Map([['folder-0', 'Portal'], ['folder-1', 'Portal']])
  const tiles = folderTiles(areas, labels)
  assert.equal(tiles[0].name, 'Portal')
  assert.equal(tiles[1].name, 'Portal')
  assert.deepEqual(tiles[0].folders, ['folder-0'])
  assert.deepEqual(tiles[1].folders, ['folder-1'])
  assert.deepEqual(tiles.at(-1).folders, ['folder-6', 'folder-7'])
  assert.equal(tiles.reduce((sum, tile) => sum + tile.amount, 0), 36)
})

test('file coverage distinguishes merge diffs, empty commits and binary changes', () => {
  const commit = demo.commits[0]
  const stats = summarize([
    { ...commit, files: [], parents: ['first', 'second'] },
    { ...commit, files: [], parents: ['one'] },
    { ...commit, files: [{ path: 'report.bin', added: 0, removed: 0, binary: true }] },
  ])
  assert.equal(stats.withPaths, 1)
  assert.equal(stats.skippedMerges, 1)
  assert.equal(stats.binaries, 1)
  assert.equal(stats.touches, 1)
})

test('workload groups UTC starts and excludes unrecorded waits', () => {
  const history = matchingRuns(demo, '')
  const full = workload(history)
  assert.equal(full.agents.length, 6)
  assert.equal(full.totals.reduce((total,n) => total+n, 0), 160)
  const rows = history.filter(r => r.startedAt >= created - DAY)
  const { agents, totals, peak, longest } = workload(rows)
  assert.equal(agents.length, 2)
  assert.equal(peak, 14)
  assert.equal(totals[14], 3)
  assert.equal(longest.startedAt - longest.queuedAt, 360000)
  const unknown = workload([{ ...rows[0], queuedAt: null }])
  assert.deepEqual(unknown.agents[0].waits, [])
  assert.equal(unknown.longest, undefined)
  const zero = workload([{ ...rows[0], queuedAt: rows[0].startedAt }])
  assert.deepEqual(zero.agents[0].waits, [0])
})

test('agent search uses related PRs and keeps missing results distinct', () => {
  assert.equal(matchingRuns(demo, '#286').length, 2)
  assert.equal(matchingRuns(demo, 'source paragraphs').length, 2)
  assert.equal(matchingRuns(demo, 'classify exhibits').length, 1)
  assert.equal(status([]), 'unknown')
  assert.equal(status([{ status: 'failed' }, { status: 'pending' }]), 'failed')
  assert.equal(status([{ status: 'pending' }, { status: 'passed' }]), 'pending')
})

test('charts preserve totals with empty, sparse and repeated Git dates', () => {
  const { files, authors, added, removed, touches } = summarize(demo.commits)
  assert.equal(touches, 110)
  assert.equal(files.length, 16)
  assert.equal(authors.length, 5)
  assert.deepEqual(series([]), [])
  const sparse = series([{ ...demo.commits[0], time: created - 500 * DAY }, ...demo.commits.slice(1)])
  assert(sparse.length <= 28)
  for (const [key, total] of Object.entries({ added, removed, commits: demo.commits.length })) {
    assert.equal(
      sparse.reduce((sum, b) => sum + b[key], 0),
      total,
    )
  }
  const same = series([demo.commits[0], { ...demo.commits[1], time: demo.commits[0].time }])
  assert.equal(same.length, 1)
  assert.equal(same[0].commits, 2)
})
