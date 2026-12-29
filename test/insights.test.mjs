import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initialSelection,
  periods,
  inWindow,
  pullSeries,
  pullStats,
  linkedCommits,
  grouped,
  timeline,
  usage,
  forecast,
} from '../insights/evidence.ts'
const at = Date.parse('2026-12-29T15:00:00Z')
const date = initialSelection(at, '7')
const { current, previous } = periods(at, date)
const merged = {
  number: 8,
  state: 'merged',
  openedAt: current.from - 1,
  mergedAt: current.from,
  commits: ['a', 'b'],
  title: 'Visibility',
}

test('inclusive calendar ranges use UTC and compare the previous equally sized period', () => {
  assert.equal(current.from, Date.parse('2026-12-23T00:00:00Z'))
  assert.equal(current.until, Date.parse('2026-12-30T00:00:00Z'))
  assert.equal(previous.until, current.from)
  assert.equal(previous.until - previous.from, current.until - current.from)
  assert.equal(inWindow(merged, previous), true)
  assert.equal(inWindow(merged, current), true)
  assert.equal(inWindow({ ...merged, mergedAt: current.until }, current), false)
  assert.equal(
    periods(at, { ...date, period: 'custom', start: '', end: '2026-12-30' }).invalid,
    true,
  )
  assert.equal(
    periods(at, { ...date, period: 'custom', start: '2026-12-30', end: '2026-12-29' }).invalid,
    true,
  )
  assert.deepEqual(periods(at, { ...date, period: 'all' }), {})
})

test('charts count each dated event once and never infer when an undated PR merged', () => {
  const rows = [
    merged,
    { ...merged, openedAt: at, mergedAt: at },
    { ...merged, mergedAt: undefined, openedAt: at },
  ]
  const stats = pullStats(rows, at, current)
  assert.equal(stats.opened.length, 2)
  assert.equal(stats.merged.length, 2)
  assert.equal(stats.mergeTime, 0.5)
  assert.equal(pullStats(rows, at).undated, 1)
  const series = pullSeries(rows, current)
  assert.equal(series.length, 7)
  assert.equal(series[0].merged, 1)
  assert.equal(series.at(-1).opened, 2)
  assert.equal(series.at(-1).merged, 1)
  const undated = timeline({ commits: [], activity: { pulls: [rows[2]] } })
  assert.deepEqual(
    undated.map((e) => e.label),
    ['Opened'],
  )
})

test('shared commits, folders and reviewer names are deduplicated', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(
    linkedCommits(rows, [merged, merged]).map((c) => c.id),
    ['a', 'b'],
  )
  assert.deepEqual(grouped(rows, () => ['engineering', 'engineering'])[0][1], rows)
})

test('usage separates missing data from zero and capacity bills only the requested runs', () => {
  const totals = usage([
    { startedAt: at, costUsd: 0, tokens: 0 },
    { startedAt: at, finishedAt: at + 1250, tokens: 20 },
    {},
  ])
  assert.deepEqual(totals, {
    cost: 0,
    tokens: 20,
    seconds: 1.25,
    withCost: 1,
    withTokens: 2,
    withDuration: 1,
  })
  assert.deepEqual(forecast(5, 2, 2, 0.5), { elapsed: 6, cost: 2.5 })
  for (const args of [
    [5, 2, 0, 1],
    [3, 0, 1, 1],
    [1, 1, 1, -1],
    [1, 2, 0.5, 0],
    [1, 1, 1, NaN],
  ])
    assert.equal(forecast(...args), null)
})
