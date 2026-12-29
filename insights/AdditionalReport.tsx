import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Coins,
  ListChecks,
} from 'lucide-react'
import {
  count,
  day,
  duration,
  matches,
  matchesCommit,
  matchesPull,
  matchingRuns,
  stamp,
  status,
  type ViewProps,
} from './model'
import { distinct, forecast, grouped, timeline, usage, utcDay } from './evidence'
import { List, Metric, Missing, Pick, Status } from './shared'
import { PullRows } from './AnalysisPanels'
import { RunSetup } from './Agents'

function Calendar({ data, query, onPull, onCommit }: ViewProps) {
  const [kind, setKind] = useState('')
  const [current, pick] = useState<number>()
  const events = useMemo(() => timeline(data), [data])
  const days = new Map<number, typeof events>()
  const numbers = new Set(data.activity?.pulls.map((p) => p.number))
  for (const item of events) {
    if ((kind && kind !== item.label) || !matches(query, item.label, item.title, item.commit ?? ''))
      continue
    const date = utcDay(item.time)
    if (!days.has(date)) days.set(date, [])
    days.get(date)!.push(item)
  }
  const active = current != null && days.has(current) ? current : [...days.keys()][0]
  const peak = Math.max(1, ...[...days.values()].map((a) => a.length))
  const undated =
    data.activity?.pulls.filter((p) => p.state === 'merged' && p.mergedAt == null).length ?? 0
  return (
    <>
      <Pick
        label="Calendar activity"
        choices={[
          ['', 'All activity'],
          ...distinct(events.map((e) => e.label)).map((v): [string, string] => [v, v]),
        ]}
        value={kind}
        onChange={(v) => {
          setKind(v)
          pick(undefined)
        }}
      />
      {undated > 0 && <small>{count(undated, 'merge')} without dates omitted.</small>}
      {days.size === 0 ? (
        <Missing query={query} />
      ) : (
        <div className="pcx-duo">
          <section className="pcx-panel pcx-ranking">
            <div className="pcx-line">
              <strong>Days with activity</strong>
            </div>
            <List
              items={[...days]}
              render={([date, items]) => (
                <button
                  key={date}
                  className="pcx-row"
                  aria-pressed={date === active}
                  onClick={() => pick(date)}
                >
                  <CalendarDays size={16} />
                  <span className="pcx-grow">{day(date)}</span>
                  <progress max={peak} value={items.length} />
                  {items.length}
                </button>
              )}
            />
          </section>
          <section key={active} className="pcx-panel pcx-ranking">
            <div className="pcx-line">
              <strong>{day(active)}</strong>
            </div>
            <List
              items={days.get(active)!}
              render={(e, i) => {
                const linked = e.pr != null && numbers.has(e.pr)
                const content = (
                  <span className="pcx-grow">
                    <small>
                      {stamp(e.time).split(' · ').at(-1)} · {e.label}
                    </small>
                    {e.title}
                  </span>
                )
                return e.commit || linked ? (
                  <button
                    key={i}
                    className="pcx-row"
                    onClick={() => (e.commit ? onCommit(e.commit) : onPull(e.pr!))}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={i} className="pcx-row">
                    {content}
                  </div>
                )
              }}
            />
          </section>
        </div>
      )}
    </>
  )
}

function Assignments({ data, query, onPull }: ViewProps) {
  const [role, set] = useState('review')
  const [person, pick] = useState('')
  const pulls = data.activity?.pulls ?? []
  if (!pulls.length) return <Missing feed="pull requests" />
  const work = pulls.filter(
    (p) =>
      (p.state === 'open' || p.state === 'draft') &&
      (matchesPull(query, p) || matches(query, p.author ?? '', ...(p.reviewers ?? []))),
  )
  const groups = grouped(work, (p) =>
    role === 'review' ? (p.reviewers?.length ? p.reviewers : ['']) : [p.author ?? ''],
  )
  const shown = groups.find(([key]) => key === person) ?? groups[0]
  return (
    <>
      <Pick
        label="Assignments by"
        choices={[
          ['review', 'Reviewers'],
          ['author', 'Authors'],
        ]}
        value={role}
        onChange={(v) => {
          set(v)
          pick('')
        }}
      />
      <small>
        Open and draft PRs · Each listed reviewer gets one entry per PR. Missing names stay
        unassigned.
      </small>
      {!shown ? (
        <Missing query={query} />
      ) : (
        <div className="pcx-duo">
          <div className="pcx-panel">
            <List
              items={groups}
              render={([key, rows]) => (
                <button
                  key={key}
                  className="pcx-row"
                  aria-pressed={shown[0] === key}
                  onClick={() => pick(key)}
                >
                  <span className="pcx-grow">{key || 'No name recorded'}</span>
                  <progress max={work.length} value={rows.length} />
                  {rows.length}
                </button>
              )}
            />
          </div>
          <PullRows title={shown[0] || 'No name recorded'} items={shown[1]} onPull={onPull} />
        </div>
      )}
    </>
  )
}

function Research({ data, query, onPull, onCommit }: ViewProps) {
  const [term, set] = useState('')
  const [selected, pick] = useState(new Map<string, string>())
  const needle = term.trim().toLowerCase()
  const findings = [
    ...(data.activity?.pulls ?? [])
      .filter((p) => matchesPull(query, p) && matchesPull(needle, p))
      .map((p) => ({
        id: '#' + p.number,
        title: p.title,
        note: p.state + ' · ' + p.branch,
        inspect: () => onPull(p.number),
      })),
    ...data.commits
      .filter((c) => matchesCommit(query, c) && matchesCommit(needle, c))
      .map((c) => ({
        id: c.id,
        title: c.subject,
        note: c.author + ' · ' + day(c.time),
        inspect: () => onCommit(c.id),
      })),
  ]
  return (
    <>
      <input
        className="pcx-select"
        type="search"
        value={term}
        aria-label="Search evidence"
        placeholder="Search PRs, commits or paths"
        onChange={(e) => set(e.target.value)}
      />
      <div className="pcx-duo">
        <div className="pcx-panel">
          <List
            items={findings}
            limit={7}
            empty="No matching evidence."
            render={({ id, title, note, inspect }) => (
              <div className="pcx-row" key={id}>
                <input
                  type="checkbox"
                  aria-label={'Include ' + title}
                  checked={selected.has(id)}
                  onChange={() => {
                    const next = new Map(selected)
                    if (next.has(id)) next.delete(id)
                    else next.set(id, title + ' · ' + note + ' [' + id + ']')
                    pick(next)
                  }}
                />
                <button className="pcx-grow pcx-evidence" onClick={inspect}>
                  <strong>{title}</strong>
                  <small>
                    {id.slice(0, 8)} · {note}
                  </small>
                </button>
              </div>
            )}
          />
        </div>
        <section className="pcx-panel pcx-content">
          <div className="pcx-line">
            <strong className="pcx-grow">Cited brief · {selected.size}</strong>
            <Button
              size="sm"
              variant="secondary"
              disabled={!selected.size}
              onClick={() => pick(new Map())}
            >
              Clear
            </Button>
          </div>
          <textarea
            className="pcx-summary"
            readOnly
            rows={9}
            aria-label="Cited brief"
            placeholder="Select rows to build a brief."
            value={[...selected.values()].join('\n\n')}
            onFocus={(e) => e.target.select()}
          />
          <small>
            Selections stay in this report while you search. Review private details before sharing.
          </small>
        </section>
      </div>
    </>
  )
}

function Replay({ data, query, onPull }: ViewProps) {
  const runs = matchingRuns(data, query)
  const [index, choose] = useState('0')
  const [step, move] = useState(0)
  const [note, write] = useState('')
  if (!data.activity?.runs.length) return <RunSetup />
  if (!runs.length) return <Missing query={query} />
  const r = runs[Number(index)] ?? runs[0]
  const current = r.steps[step]
  return (
    <>
      <Pick
        label="Recorded run"
        choices={runs.map((run, i) => [
          String(i),
          run.agent + ' · ' + stamp(run.startedAt) + (run.pr ? ' · #' + run.pr : ''),
        ])}
        value={index}
        onChange={(v) => {
          choose(v)
          move(0)
          write('')
        }}
      />
      {!current ? (
        <div className="pcx-panel pcx-content">No steps recorded for this run.</div>
      ) : (
        <>
          <section className="pcx-panel pcx-content">
            <div className="pcx-line">
              <strong className="pcx-grow">
                Step {step + 1} of {r.steps.length}
              </strong>
              <Button
                size="sm"
                variant="secondary"
                disabled={!step}
                icon={<ChevronLeft size={15} />}
                onClick={() => move(step - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={step === r.steps.length - 1}
                iconRight={<ChevronRight size={15} />}
                onClick={() => move(step + 1)}
              >
                Next
              </Button>
            </div>
            <progress
              aria-label="Step progress"
              className="pcx-completion"
              value={step + 1}
              max={r.steps.length}
            />
            <div className="pcx-line" aria-live="polite">
              <Status value={current.status} />
              <strong>{current.name}</strong>
              {current.durationMs != null && <small>{duration(current.durationMs)}</small>}
            </div>
            <div className="pcx-line">
              <small>
                {r.agent}
                {r.tool && ' · ' + r.tool}
              </small>
              {r.pr != null && data.activity.pulls.some((p) => p.number === r.pr) && (
                <Button size="sm" variant="ghost" onClick={() => onPull(r.pr!)}>
                  Inspect #{r.pr}
                </Button>
              )}
            </div>
          </section>
          <section className="pcx-panel pcx-content">
            <strong>Draft a follow-up</strong>
            <textarea
              className="pcx-summary"
              rows={4}
              maxLength={4000}
              aria-label="Follow-up draft"
              value={note}
              onChange={(e) => write(e.target.value)}
              placeholder="Which step would you retry?"
            />
            <small>
              Private draft. Switching reports or runs clears it. Replay never starts a job.
            </small>
          </section>
        </>
      )}
    </>
  )
}

function Access({ data, query, onPull }: ViewProps) {
  const [agent, set] = useState('')
  const runs = data.activity?.runs ?? []
  if (!runs.length) return <RunSetup />
  const filtered = runs.filter(
    (r) =>
      (!agent || r.agent === agent) &&
      matches(query, r.agent, r.tool ?? '', r.pr ? '#' + r.pr : '', ...r.steps.map((s) => s.name)),
  )
  const items = grouped(filtered, (r) => [r.tool ?? ''])
  const numbers = new Set(data.activity?.pulls.map((p) => p.number))
  return (
    <>
      <Pick
        label="Agent"
        value={agent}
        choices={[
          ['', 'All agents'],
          ...distinct(runs.map((r) => r.agent)).map((v): [string, string] => [v, v]),
        ]}
        onChange={set}
      />
      <small>
        {filtered.filter((r) => !!r.tool).length} of {count(filtered.length, 'run')} list a tool.
        Run history can’t establish current permissions.
      </small>
      <List
        items={items}
        empty="No matching runs."
        render={([name, rows]) => (
          <details key={name} className="pcx-panel pcx-content">
            <summary>
              {name || 'Tool unavailable'} · {count(rows.length, 'run')} ·{' '}
              {count(distinct(rows.map((r) => r.agent)).length, 'agent')}
            </summary>
            <List
              items={rows}
              render={(r, i) => (
                <div className="pcx-row" key={i}>
                  <span className="pcx-grow">
                    <strong>{r.agent}</strong>
                    <small>{stamp(r.startedAt)}</small>
                  </span>
                  <Status value={status(r.steps)} />
                  {r.pr != null && numbers.has(r.pr) && (
                    <Button size="sm" variant="secondary" onClick={() => onPull(r.pr!)}>
                      #{r.pr}
                    </Button>
                  )}
                </div>
              )}
            />
          </details>
        )}
      />
    </>
  )
}

function Rules({ data, query, onPull }: ViewProps) {
  const [branch, set] = useState('')
  const [reviewer, assign] = useState('')
  const [needChecks, check] = useState(true)
  const [needReview, review] = useState(true)
  const pulls = data.activity?.pulls ?? []
  if (!pulls.length) return <Missing feed="pull requests" />
  const open = pulls.filter(
    (p) => p.state === 'open' && matchesPull(query, p) && (!branch || p.targetBranch === branch),
  )
  const needs = open.filter(
    (p) =>
      (needChecks && status(p.checks) !== 'passed') ||
      (needReview && p.review !== 'approved') ||
      (reviewer && !p.reviewers?.includes(reviewer)),
  )
  return (
    <>
      <div className="pcx-filter pcx-panel">
        <label>
          Target branch
          <Pick
            label="Rule target"
            choices={[
              ['', 'All branches'],
              ...distinct(pulls.map((p) => p.targetBranch)).map((v): [string, string] => [v, v]),
            ]}
            value={branch}
            onChange={set}
          />
        </label>
        <label>
          Required reviewer
          <Pick
            label="Required reviewer"
            choices={[
              ['', 'Any reviewer'],
              ...distinct(pulls.flatMap((p) => p.reviewers ?? [])).map((v): [string, string] => [
                v,
                v,
              ]),
            ]}
            value={reviewer}
            onChange={assign}
          />
        </label>
        <label className="pcx-condition">
          <input type="checkbox" checked={needChecks} onChange={(e) => check(e.target.checked)} />
          Passing checks
        </label>
        <label className="pcx-condition">
          <input type="checkbox" checked={needReview} onChange={(e) => review(e.target.checked)} />
          Approval
        </label>
        <small>
          Simulation only. Missing checks fail the checks rule. Reviewer names confirm assignment
          alone. Drafts are excluded.
        </small>
      </div>
      <div className="pcx-duo">
        <PullRows title="Needs attention" items={needs} onPull={onPull} />
        <PullRows
          title="Meets these rules"
          items={open.filter((p) => !needs.includes(p))}
          onPull={onPull}
        />
      </div>
    </>
  )
}

const money = (usd: number) =>
  usd.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })
function Capacity({ data, query }: ViewProps) {
  const runs = matchingRuns(data, query)
  const summary = usage(runs)
  const [values, set] = useState([
    String(runs.length || 1),
    summary.withDuration
      ? String(
          Math.max(0.01, Math.round((summary.seconds / summary.withDuration / 60) * 100) / 100),
        )
      : '1',
    '1',
    summary.withCost ? String(Number((summary.cost / summary.withCost).toFixed(6))) : '',
  ])
  const plan = forecast(
    ...(values.map((v) => (v === '' ? NaN : Number(v))) as [number, number, number, number]),
  )
  const coverage = (n: number) => n + ' of ' + count(runs.length, 'run')
  return (
    <>
      <div className="pcx-stats">
        <Metric
          icon={<ListChecks size={15} />}
          title="Runs"
          value={runs.length}
          note="Matching records"
        />
        <Metric
          icon={<Clock3 size={15} />}
          title="Run time"
          value={summary.withDuration ? duration(summary.seconds * 1000) : '—'}
          note={coverage(summary.withDuration)}
        />
        <Metric
          icon={<Coins size={15} />}
          title="Tokens"
          value={summary.withTokens ? summary.tokens.toLocaleString() : '—'}
          note={coverage(summary.withTokens)}
        />
        <Metric
          icon={<CircleDollarSign size={15} />}
          title="Cost"
          value={summary.withCost ? money(summary.cost) : '—'}
          note={coverage(summary.withCost)}
        />
      </div>
      <section className="pcx-panel pcx-content">
        <strong>Plan a batch</strong>
        <small>
          Uses recorded averages when available. Adjust the inputs to model equally long jobs
          starting in parallel.
        </small>
        <div className="pcx-filter">
          {['Runs to schedule', 'Minutes per run', 'Parallel jobs', 'USD per run'].map(
            (label, i) => (
              <label key={label}>
                {label}
                <input
                  type="number"
                  value={values[i]}
                  step={i === 1 || i === 3 ? 'any' : 1}
                  min={i === 2 ? 1 : 0}
                  placeholder={i === 3 ? 'Enter a price' : ''}
                  onChange={(e) => set(values.map((v, j) => (j === i ? e.target.value : v)))}
                />
              </label>
            ),
          )}
        </div>
        <div aria-live="polite" className="pcx-lane">
          {plan ? (
            <strong>
              Estimate · {plan.elapsed.toLocaleString(undefined, { maximumFractionDigits: 3 })}{' '}
              minutes · {money(plan.cost)}
            </strong>
          ) : (
            'Enter a price and positive duration. Use whole counts for runs and parallel jobs.'
          )}
        </div>
      </section>
    </>
  )
}

function Sources({ data }: ViewProps) {
  const { pulls = [], releases = [], runs = [] } = data.activity ?? {}
  const ids = new Set(data.commits.map((c) => c.id))
  const rows = [
    [
      'Commits with file changes',
      data.commits.filter((c) => c.files.length).length,
      data.commits.length,
    ],
    [
      'PRs linked to visible commits',
      pulls.filter((p) => p.commits.some((id) => ids.has(id))).length,
      pulls.length,
    ],
    ['PRs with recorded checks', pulls.filter((p) => p.checks.length).length, pulls.length],
    ['Releases with dates', releases.filter((r) => r.time != null).length, releases.length],
    ['Runs with tool names', runs.filter((r) => r.tool).length, runs.length],
    ['Runs with finish times', runs.filter((r) => r.finishedAt != null).length, runs.length],
  ] as const
  return (
    <>
      <div className="pcx-panel pcx-ranking">
        <div className="pcx-line">
          <strong className="pcx-grow">{data.name}</strong>
          <small>{stamp(data.created)}</small>
        </div>
        {rows.map(([name, n, total]) => (
          <div className="pcx-row" key={name}>
            <span className="pcx-grow">{name}</span>
            {!!total && <progress max={total} value={n} />}
            <small>{total ? n + ' / ' + total : 'No records'}</small>
          </div>
        ))}
      </div>
      <section className="pcx-panel pcx-content">
        <strong>Include a local activity file</strong>
        <p>
          Keep the JSON export private. From the Local folder, replace both paths and run the
          command to create a fresh snapshot.
        </p>
        <code>node cli.mjs "/path/to/project" --activity "/path/to/activity.json" --open</code>
        <small>
          The supported fields are in examples/activity.json. This report never connects to your
          repository or agent tools.
        </small>
      </section>
    </>
  )
}

const reports = {
  Calendar,
  Assignments,
  Research,
  Replay,
  'Access review': Access,
  'Review rules': Rules,
  Capacity,
  Sources,
}
export function AdditionalReport({ name, ...props }: ViewProps & { name: keyof typeof reports }) {
  const Report = reports[name]
  return <Report key={props.query} {...props} />
}
