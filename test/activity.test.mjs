import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { devNull, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { activity, readActivity } from '../src/activity.mjs'
import { example } from '../src/example.mjs'

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
const openedAt = '2026-12-28T18:00:00-05:00'
const pull = { number: 4, title: 'Refresh search', branch: 'fix/search', state: 'open', review: 'waiting', openedAt }
const check = { name: 'Tests', status: 'passed' }
const run = { agent: 'Search agent', startedAt: '2026-12-28T23:03:00Z' }
const release = { name: '1.0', stage: 'staging' }
const edge = { from: 'src/search.js', to: 'src/index.js' }

function temp(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'pullcontext data-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  return cwd
}

test('keeps optional feeds distinct from Git activity and normalizes UTC timestamps', () => {
  assert.deepEqual(activity(), { pulls: [], runs: [], releases: [], dependencies: [] })
  const data = activity({ pulls: [pull], runs: [run], releases: [release] })
  assert.deepEqual(data.pulls[0], {
    ...pull, openedAt: Date.UTC(2026, 11, 28, 23), reviewedAt: null, commits: [], checks: [],
  })
  assert.deepEqual(data.runs[0], {
    ...run, startedAt: Date.UTC(2026, 11, 28, 23, 3), pr: null, queuedAt: null, steps: [],
  })
  assert.deepEqual(data.releases[0], { ...release, time: null, prs: [], checks: [] })
  assert.deepEqual(data.dependencies, [])
  const commit = 'AE'.repeat(32)
  const withRefs = activity({
    pulls: [{ ...pull, review: 'approved', reviewedAt: Date.parse(openedAt) + 1, commits: [commit] }],
    runs: [{ ...run, queuedAt: openedAt, pr: 4, steps: [check] }],
    releases: [{ ...release, time: openedAt, prs: [4], checks: [check] }],
    dependencies: [edge],
  })
  assert.equal(withRefs.pulls[0].commits[0], commit.toLowerCase())
  assert.equal(withRefs.runs[0].startedAt - withRefs.runs[0].queuedAt, 180000)
  assert.deepEqual(withRefs.releases[0].checks, [check])
  assert.deepEqual(withRefs.dependencies, [edge])
})

test('rejects invalid activity, unknown fields and invalid date ranges', () => {
  const bad = [
    null, [], { pulls: null }, { runs: {} }, { token: 'hidden' },
    { pulls: [pull, pull] }, { pulls: [{ ...pull, body: 'hidden' }] },
    { pulls: [{ ...pull, number: 0 }] }, { pulls: [{ ...pull, commits: ['abc'] }] },
    { pulls: [{ ...pull, reviewedAt: Date.parse(openedAt) - 1 }] },
    { pulls: [{ ...pull, review: 'ready' }] }, { pulls: [{ ...pull, state: 'waiting' }] },
    { runs: [{ ...run, queuedAt: Date.parse(run.startedAt) + 1 }] },
    { runs: [{ ...run, steps: [{ ...check, status: 'unknown' }] }] },
    { runs: [{ ...run, steps: [{ ...check, result: 'hidden' }] }] },
    { releases: [{ ...release, stage: 'test' }] }, { releases: [{ ...release, prs: [1.2] }] },
    { dependencies: [{ ...edge, from: '../credentials' }] }, { dependencies: [{ ...edge, to: '/etc/x' }] },
    { dependencies: [{ ...edge, to: 'C:\\private' }] }, { dependencies: [{ ...edge, from: 'bad\nname' }] },
    { runs: Array(1001).fill(run) }, { runs: [{ ...run, steps: Array(129).fill(check) }] },
    { dependencies: Array(2001).fill(edge) }, { releases: Array(101).fill(release) },
    { pulls: Array(501).fill(pull) }, { pulls: [{ ...pull, title: 'a'.repeat(251) }] },
    { pulls: [{ ...pull, checks: Array(65).fill(check) }] },
  ]
  for (const value of bad) assert.throws(() => activity(value), /Invalid activity/)
  for (const date of [null, false, '2026-02-30T01:01:00Z', '2026-01-01T12:00:00', 'bad', NaN, Infinity]) {
    assert.throws(() => activity({ pulls: [{ ...pull, openedAt: date }] }), /openedAt/)
  }
})

test('rejects oversized, incomplete or non-JSON files without echoing private content', t => {
  const cwd = temp(t)
  const file = join(cwd, 'activity.json')
  for (const body of ['{secret', ' '.repeat(2 * 1024 * 1024) + '{}', Buffer.from([0xff]), '{"secret":true}']) {
    writeFileSync(file, body)
    assert.throws(() => readActivity(file), error => !error.message.includes('secret'))
  }
  assert.throws(() => readActivity(cwd), /JSON activity file/)
})

test('imports a real local activity file into a private Git snapshot and fails closed', t => {
  const cwd = temp(t)
  const git = (...args) => execFileSync('git', [
    '-c', 'user.name=Test Author', '-c', 'user.email=local@example.invalid', '-c', 'core.hooksPath=' + devNull, ...args,
  ], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull } })
  git('init', '-qb', 'main')
  git('commit', '--allow-empty', '-qm', 'Search')
  const id = git('rev-parse', 'HEAD').trim()
  const input = join(cwd, 'sample activity.json')
  const output = join(cwd, 'snapshot.html')
  const markup = '</script><script>run()</script>'
  const events = { pulls: [{ ...pull, title: markup, commits: [id] }], runs: [run], releases: [release], dependencies: [edge] }
  writeFileSync(input, JSON.stringify(events))
  execFileSync(process.execPath, [cli, cwd, '--out', output, '--activity', input])
  const html = readFileSync(output, 'utf8')
  const report = JSON.parse(html.match(/<script type="application\/json" id="history">(.+?)<\/script>/s)[1])
  assert.equal(report.demo, false)
  assert.equal(html.includes(markup), false)
  assert.deepEqual(report.activity, activity(events))
  assert.equal(report.commits[0].id, report.activity.pulls[0].commits[0])
  const unused = join(cwd, 'error.html')
  writeFileSync(input, JSON.stringify({ ...events, token: 'sensitive-value' }))
  for (const options of [[cwd, '--activity', input], [cwd, '--activity', input, '--activity', input], ['--demo', '--activity', input]]) {
    const result = spawnSync(process.execPath, [cli, ...options, '--out', unused], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.doesNotMatch(result.stderr, /sensitive-value/)
    assert.equal(existsSync(unused), false)
  }
})

test('demo links real example commits, agent steps, checks and release history', () => {
  const { commits, branches, activity: data } = example()
  const ids = new Set(commits.map(c => c.id))
  const paths = new Set(commits.flatMap(c => c.files.map(file => file.path)))
  const numbers = new Set(data.pulls.map(p => p.number))
  for (const b of branches) assert.ok(data.pulls.some(p => p.commits.includes(b.id)))
  for (const p of data.pulls) assert.ok(p.commits.length && p.commits.every(id => ids.has(id)))
  for (const r of data.runs) assert.ok(numbers.has(r.pr) && r.steps.length && r.startedAt > r.queuedAt)
  for (const r of data.releases) assert.ok(r.prs.length && r.prs.every(n => numbers.has(n)))
  for (const d of data.dependencies) assert.ok(paths.has(d.from) && paths.has(d.to))
  assert.deepEqual(new Set(data.releases.map(r => r.stage)), new Set(['staging', 'production']))
})

test('prevents duplicate references from inflating commit and release counts', () => {
  const id = 'ab'.repeat(20)
  assert.throws(() => activity({ pulls: [{ ...pull, commits: [id, id.toUpperCase()] }] }), /each ID once/)
  assert.throws(() => activity({ releases: [{ ...release, prs: [1, 1] }] }), /each ID once/)
})

test('rejects multiline labels, including Unicode line and paragraph separators', () => {
  for (const separator of ['\n', '\u0085', '\u2028', '\u2029']) {
    assert.throws(() => activity({ runs: [{ ...run, agent: 'Agent' + separator + 'two' }] }), /single line/)
  }
})

test('optional review, promotion and run evidence stays bounded and unambiguous', () => {
  const merged = { ...pull, state: 'merged', mergedAt: openedAt, mergedBy: 'Ada', author: 'Noor',
    queuedAt: openedAt, updatedAt: openedAt, reviewers: ['Emil'], labels: ['fix'], targetBranch:'main', dependsOn:[2] }
  const timed = { ...run, tokens:0, costUsd:0, finishedAt:run.startedAt, tool:'Build', steps:[{...check,durationMs:0}] }
  const event = { ...release, sourceBranch:'fix/search',targetBranch:'staging',author:'Noor',number:11,mergedBy:'Ada' }
  const parsed = activity({pulls:[merged],runs:[timed],releases:[event]})
  assert.equal(parsed.pulls[0].mergedAt, Date.parse(openedAt))
  assert.deepEqual(parsed.pulls[0].reviewers,['Emil'])
  assert.equal(parsed.runs[0].costUsd,0)
  assert.equal(parsed.runs[0].steps[0].durationMs,0)
  assert.equal(parsed.releases[0].mergedBy,'Ada')
  for(const patch of [{mergedAt:0},{queuedAt:Date.parse(openedAt)+1},{updatedAt:0},{state:'draft'},
    {reviewers:['a','a']},{labels:Array(65).fill('a')},{dependsOn:[4]},{dependsOn:[1,1]},
    {targetBranch:'x'.repeat(256)},{author:'multi\nline'},{mergedBy:42}])
    assert.throws(()=>activity({pulls:[{...merged,...patch}]}),/Invalid activity/)
  for(const patch of [{tool:'multi\nline'}, {tokens:1.1}, {tokens:1e11}, {costUsd:-1}, {finishedAt:0},
    {costUsd:Infinity}, {steps:[{...check,durationMs:-1}]}, {steps:[{...check,log:'private'}]}])
    assert.throws(()=>activity({runs:[{...timed,...patch}]}),/Invalid activity/)
  assert.throws(()=>activity({releases:[{...event,number:0}]}),/Invalid activity/)
  assert.throws(()=>activity({releases:[{...event,sourceBranch:' '}]}),/Invalid activity/)
})
