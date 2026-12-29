import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs'

// Only accept the fields used by the offline report. Never echo input values
// in an error, since an export may accidentally contain sensitive data.
function invalid(field, reason) {
  throw Error(`Invalid activity at ${field}. ${reason}`)
}

function record(value, field, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(field, 'Expected an object.')
  if (Object.keys(value).some(key => !allowed.includes(key))) {
    invalid(field, `Use only these fields: ${allowed.join(', ')}.`)
  }
}

function list(values, field, limit, parse) {
  if (values === undefined) return []
  if (!Array.isArray(values) || values.length > limit) invalid(field, `Use an array of up to ${limit} entries.`)
  return values.map((value, index) => parse(value, `${field}[${index}]`))
}

function uniqueIds(values, field, limit, parse) {
  const ids = list(values, field, limit, parse)
  if (new Set(ids).size !== ids.length) invalid(field, 'List each ID once.')
  return ids
}

function text(value, field, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) {
    invalid(field, `Use a single line of up to ${max} characters.`)
  }
  return value
}

function path(value, field) {
  text(value, field, 512)
  if (/^[a-z]:|\\/i.test(value) || value.split('/').some(s => !s || s === '.' || s === '..')) {
    invalid(field, 'Use a repository-relative file path with forward slashes.')
  }
  return value
}

function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) invalid(field, `Expected one of ${allowed.join(', ')}.`)
  return value
}

function number(value, field) {
  if (!Number.isSafeInteger(value) || value < 1) invalid(field, 'Use a positive pull request number.')
  return value
}

function timestamp(value, field) {
  // Date.parse alone accepts local times and rolls some impossible dates into
  // the next month. Validate the calendar day before applying the UTC offset.
  if (typeof value === 'string' &&
      /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
    const date = value.slice(0, 10)
    const day = Date.parse(date)
    if (Number.isFinite(day) && new Date(day).toISOString().startsWith(date)) value = Date.parse(value)
  }
  if (!Number.isSafeInteger(value) || !Number.isFinite(new Date(value).getTime())) {
    invalid(field, 'Use an ISO timestamp with a time zone or Unix milliseconds.')
  }
  return value
}

function check(value, field) {
  record(value, field, ['name', 'status'])
  return {
    name: text(value.name, field + '.name'),
    status: oneOf(value.status, field + '.status', ['passed', 'failed', 'pending']),
  }
}

function pull(value, field) {
  record(value, field, ['number', 'title', 'branch', 'commits', 'openedAt', 'reviewedAt', 'review', 'state', 'checks'])
  const openedAt = timestamp(value.openedAt, field + '.openedAt')
  const reviewedAt = value.reviewedAt == null ? null : timestamp(value.reviewedAt, field + '.reviewedAt')
  if (reviewedAt !== null && reviewedAt < openedAt) invalid(field, 'Review must follow the opening time.')
  return {
    number: number(value.number, field + '.number'),
    title: text(value.title, field + '.title', 250),
    branch: text(value.branch, field + '.branch', 255),
    commits: uniqueIds(value.commits, field + '.commits', 240, (id, name) => {
      if (typeof id !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(id)) invalid(name, 'Use a full Git commit ID.')
      return id.toLowerCase()
    }),
    openedAt, reviewedAt,
    review: oneOf(value.review, field + '.review', ['approved', 'waiting', 'changes']),
    state: oneOf(value.state, field + '.state', ['open', 'merged', 'closed', 'draft']),
    checks: list(value.checks, field + '.checks', 64, check),
  }
}

function run(value, field) {
  record(value, field, ['agent', 'startedAt', 'queuedAt', 'steps', 'pr'])
  const startedAt = timestamp(value.startedAt, field + '.startedAt')
  const queuedAt = value.queuedAt == null ? null : timestamp(value.queuedAt, field + '.queuedAt')
  if (queuedAt !== null && queuedAt > startedAt) invalid(field, 'Queue time must precede the start time.')
  return {
    agent: text(value.agent, field + '.agent'),
    startedAt, queuedAt,
    steps: list(value.steps, field + '.steps', 128, check),
    pr: value.pr == null ? null : number(value.pr, field + '.pr'),
  }
}

function release(value, field) {
  record(value, field, ['name', 'time', 'prs', 'checks', 'stage'])
  return {
    name: text(value.name, field + '.name'),
    time: value.time == null ? null : timestamp(value.time, field + '.time'),
    prs: uniqueIds(value.prs, field + '.prs', 500, number),
    checks: list(value.checks, field + '.checks', 64, check),
    stage: oneOf(value.stage, field + '.stage', ['staging', 'production']),
  }
}

function dependency(value, field) {
  record(value, field, ['from', 'to'])
  return { from: path(value.from, field + '.from'), to: path(value.to, field + '.to') }
}

export function activity(data = {}) {
  record(data, 'root', ['pulls', 'runs', 'releases', 'dependencies'])
  const pulls = list(data.pulls, 'pulls', 500, pull)
  if (new Set(pulls.map(p => p.number)).size !== pulls.length) invalid('pulls', 'Pull request numbers must be unique.')
  return {
    pulls,
    runs: list(data.runs, 'runs', 1000, run),
    releases: list(data.releases, 'releases', 100, release),
    dependencies: list(data.dependencies, 'dependencies', 2000, dependency),
  }
}

export function readActivity(file) {
  const limit = 2 * 1024 * 1024
  let fd, data
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size > limit) throw Error()
    const bytes = Buffer.alloc(stat.size)
    if (readSync(fd, bytes) !== bytes.length || fstatSync(fd).size !== bytes.length) throw Error()
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw Error('Choose a readable UTF-8 JSON activity file up to 2 MiB.')
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
  return activity(data)
}
