import { useEffect, useState } from 'react'
import { InspectRun, PullEvidence, RunFacts } from './RunEvidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Bot,
  CheckCheck,
  CircleDashed,
  CircleX,
  CirclePlay,
  Clock3,
  GitPullRequest,
  Network,
  Play,
  Timer,
  Workflow,
} from 'lucide-react'
import {
  count,
  day,
  duration,
  hour,
  matchingRuns,
  stamp,
  status,
  wait,
  workload,
  type ViewProps,
  type Run,
} from './model'
import { AgentMark, List, Metric, Missing, PageTitle, Pick, Status } from './shared'

export function RunSetup() {
  return (
    <section className="pcx-panel pcx-run-setup">
      <h2>Add agent runs</h2>
      <small>
        No agent runs imported. Git commits and pull requests alone cannot establish agent activity.
      </small>
      <ol>
        <li>
          Copy <code>examples/activity.json</code> to a private folder. Replace the example entries
          with your own activity.
        </li>
        <li>
          In <code>runs</code>, give each run an <code>agent</code> and a <code>startedAt</code>{' '}
          timestamp with its time zone. Add <code>queuedAt</code> to measure waits.
        </li>
        <li>
          List <code>steps</code> in order. Give each a <code>name</code> and a <code>status</code>{' '}
          of passed, failed or pending.
        </li>
        <li>
          Generate a new snapshot with <code>--activity</code> followed by the path to your JSON
          file.
        </li>
      </ol>
      <small>
        Workload counts starts by hour. Run explorer lists results. Replay shows the recorded step
        order without running any commands.
      </small>
    </section>
  )
}

function RunCanvas({ run, data, onPull }: Pick<ViewProps, 'data' | 'onPull'> & { run: Run }) {
  const [inspecting, inspect] = useState(false)
  const [step, setStep] = useState(run.steps.length)
  const pr = data.activity?.pulls.find((p) => p.number === run.pr)
  const replaying = step < run.steps.length
  useEffect(() => {
    if (!replaying) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(() => setStep(step + 1), reduced ? 0 : 950)
    return () => clearTimeout(timer)
  }, [step, replaying])
  return (
    <div className="pcx-path">
      {inspecting && <InspectRun run={run} close={() => inspect(false)} />}
      <div className="pcx-replay">
        <Button size="sm" variant="secondary" onClick={() => inspect(true)}>
          Inspect run
        </Button>
        {run.steps.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Play size={13} />}
            onClick={() => setStep(replaying ? run.steps.length : 0)}
          >
            {replaying ? 'Show all' : 'Replay'}
          </Button>
        )}
      </div>
      <div className="pcx-lane">
        <div className="pcx-node pcx-panel">
          <div className="pcx-line">
            <Bot size={17} />
            <strong className="pcx-grow">{run.agent}</strong>
            <Status value={status(run.steps)} />
          </div>
          <small>{stamp(run.startedAt)}</small>
          <RunFacts run={run} />
          {!!run.steps.length && (
            <small>Replay shows recorded step order. Playback speed is illustrative.</small>
          )}
          {run.pr != null &&
            (pr ? (
              <button className="pcx-foot" onClick={() => onPull(pr.number)}>
                <GitPullRequest size={13} />
                <span className="pcx-grow">
                  #{pr.number} · {pr.title}
                </span>
              </button>
            ) : (
              <div className="pcx-foot">#{run.pr} · Outside this import</div>
            ))}
          {wait(run) != null && (
            <div className="pcx-line">
              <Timer size={13} />
              Queued for {duration(wait(run))}
            </div>
          )}
        </div>
        {!run.steps.length && <small>No steps recorded</small>}
        {run.steps.slice(0, step).map((s, i) => (
          <div key={i} className="pcx-node pcx-panel">
            <div className="pcx-line">
              {s.status === 'failed' ? (
                <CircleX size={15} />
              ) : s.status === 'pending' ? (
                <CircleDashed size={15} />
              ) : (
                <CheckCheck size={15} />
              )}
              <span className="pcx-grow">Step {i + 1}</span>
              <Status value={s.status} />
            </div>
            <strong>{s.name}</strong>
            {s.durationMs !== undefined && <small>{duration(s.durationMs)}</small>}
          </div>
        ))}
      </div>
    </div>
  )
}
export function Agents({ data, query, onPull, onCommit }: ViewProps) {
  const [showPulls, show] = useState(false)
  const [filter, setFilter] = useState('all')
  const [selected, select] = useState<Run>()
  const [view, setView] = useState<'canvas' | 'steps'>('canvas')
  const runs = matchingRuns(data, query).filter(
    (r) => filter === 'all' || status(r.steps) === filter,
  )
  const active = selected && runs.includes(selected) ? selected : runs[0]
  const recorded = data.activity?.runs ?? []
  if (showPulls)
    return <PullEvidence {...{ data, query, onPull, onCommit }} back={() => show(false)} />
  const names = [...new Set(recorded.map((r) => r.agent))].sort()
  return (
    <>
      <PageTitle title="Agents" sample={data.demo}>
        {!!data.activity?.pulls.length && (
          <Button variant="secondary" size="sm" onClick={() => show(true)}>
            Pull requests
          </Button>
        )}
        <Pick
          label="Step results"
          choices={['All runs', 'Passed', 'Pending', 'Failed', 'Unknown'].map((s, i) => [
            i ? s.toLowerCase() : 'all',
            s,
          ])}
          value={filter}
          onChange={setFilter}
        />
        <SegmentedControl
          aria-label="Agent view"
          value={view}
          size="sm"
          onChange={setView}
          options={[
            { value: 'canvas', label: 'Canvas', icon: <Network size={13} /> },
            { value: 'steps', label: 'Steps', icon: <Workflow size={13} /> },
          ]}
        />
      </PageTitle>
      {!recorded.length ? (
        <div className="pcx-scroll">
          <RunSetup />
        </div>
      ) : !active ? (
        <Missing query={query} />
      ) : (
        <>
          {view === 'canvas' ? (
            <RunCanvas key={recorded.indexOf(active)} run={active} data={data} onPull={onPull} />
          ) : (
            <div className="pcx-scroll">
              <div className="pcx-wrap">
                <div className="pcx-line">
                  <h2 className="pcx-grow">{active.agent}</h2>
                  <Status value={status(active.steps)} />
                </div>
                <RunFacts run={active} />
                <small>
                  {stamp(active.startedAt)} · {count(active.steps.length, 'step')}
                </small>
                <div className="pcx-panel">
                  <List
                    items={active.steps}
                    empty="No steps recorded."
                    render={(s, i) => (
                      <div key={i} className="pcx-row">
                        <small>{i + 1}</small>
                        <span className="pcx-grow">{s.name}</span>
                        {s.durationMs !== undefined && <small>{duration(s.durationMs)}</small>}
                        <Status value={s.status} />
                      </div>
                    )}
                  />
                </div>
                {active.pr && data.activity?.pulls.some((p) => p.number === active.pr) && (
                  <Button variant="secondary" size="sm" onClick={() => onPull(active.pr!)}>
                    Inspect #{active.pr}
                  </Button>
                )}
              </div>
            </div>
          )}
          <div className="pcx-trace">
            <div className="pcx-line">
              <Workflow size={15} />
              <strong className="pcx-grow">Agent runs</strong>
              <small>{count(runs.length, 'run')}</small>
            </div>
            <List
              items={runs}
              render={(r, i) => (
                <button
                  key={i}
                  aria-pressed={active === r}
                  className="pcx-row"
                  onClick={() => select(r)}
                >
                  <AgentMark index={names.indexOf(r.agent)} />
                  <span className="pcx-grow">
                    <strong>
                      {r.agent}
                      {r.pr != null ? ' · #' + r.pr : ''}
                    </strong>
                    <small>{stamp(r.startedAt)}</small>
                  </span>
                  <small>{count(r.steps.length, 'step')}</small>
                  <Status value={status(r.steps)} />
                </button>
              )}
            />
          </div>
        </>
      )}
    </>
  )
}

export function Workload({ data, query }: ViewProps) {
  const all = matchingRuns(data, query)
  const [inspected, setInspected] = useState<Run>()
  const [hourFilter, setHour] = useState('')
  const [period, pickDay] = useState('')
  const [inspect, focus] = useState('')
  const dates = [...new Set(all.map((r) => day(r.startedAt)))]
  const date = dates.includes(period) ? period : ''
  const runs = all.filter((r) => !date || day(r.startedAt) === date)
  const { agents, peak, totals, longest, scale } = workload(runs)
  const selected = agents.find((a) => a.name === inspect)
  const visible = runs.filter(
    (r) =>
      (!selected || r.agent === selected.name) &&
      (!hourFilter || hour(new Date(r.startedAt).getUTCHours()) === hourFilter),
  )
  const [shown, show] = useState(10)
  return (
    <>
      <PageTitle title="Workload" sample={data.demo}>
        {all.length > 0 && (
          <Pick
            value={date}
            label="Run dates"
            onChange={pickDay}
            choices={[['', 'All dates'], ...dates.map((d): [string, string] => [d, d])]}
          />
        )}
      </PageTitle>
      {!data.activity?.runs.length ? (
        <div className="pcx-scroll">
          <RunSetup />
        </div>
      ) : !runs.length ? (
        <Missing query={query} />
      ) : (
        <div className="pcx-scroll">
          <div className="pcx-wrap">
            <small>{date || 'All dates'} · UTC</small>
            <div className="pcx-stats">
              <Metric
                icon={<CirclePlay size={14} />}
                title="Runs"
                value={runs.length}
                note={count(agents.length, 'agent')}
              />
              <Metric
                icon={<Clock3 size={14} />}
                title="Busiest hour"
                value={hour(peak)}
                note={count(totals[peak], 'run')}
              />
              <Metric
                icon={<Timer size={14} />}
                title="Longest wait"
                value={duration(longest ? wait(longest) : null)}
                note={longest ? longest.agent : 'No queue times'}
              />
            </div>
            <div className="pcx-label">
              Activity<small>Runs by start hour · UTC</small>
            </div>
            <div className="pcx-panel pcx-heat">
              {agents.slice(0, shown).map((a, i) => (
                <button
                  key={a.name}
                  className="pcx-matrix"
                  onClick={() => focus(selected === a ? '' : a.name)}
                  aria-pressed={selected === a}
                  aria-label={a.name + ' · ' + count(a.runs, 'run')}
                >
                  <AgentMark index={i} />
                  {a.starts.map((num, h) => (
                    <span
                      key={h}
                      title={a.name + ' · ' + hour(h) + ' · ' + count(num, 'run')}
                      data-bin={Math.ceil((num / scale) * 4)}
                    />
                  ))}
                </button>
              ))}
              <div className="pcx-scale">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
              </div>
              <div className="pcx-line">
                <small className="pcx-grow">
                  {count(runs.length, 'run')} · {count(agents.length, 'agent')}
                </small>
                <small>0</small>
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} data-bin={i} />
                ))}
                <small>{scale}</small>
              </div>
            </div>
            <div className="pcx-label">
              Agents<small>Waits use recorded queue times</small>
            </div>
            <div className="pcx-panel">
              <div className="pcx-agent-line">
                <small>Agent</small>
                <small>Max wait</small>
                <small>Peak</small>
                <small>Runs</small>
              </div>
              {agents.slice(0, shown).map((a, i) => (
                <button
                  key={a.name}
                  className="pcx-agent-line"
                  aria-pressed={selected === a}
                  onClick={() => focus(selected === a ? '' : a.name)}
                >
                  <span>
                    <AgentMark index={i} />
                    <span className="pcx-grow">{a.name}</span>
                    <progress value={a.runs} max={runs.length} aria-label="Share of starts" />
                  </span>
                  <span>{duration(a.waits.length ? Math.max(...a.waits) : null)}</span>
                  <span>{hour(a.starts.indexOf(Math.max(...a.starts)))}</span>
                  <span>{a.runs}</span>
                </button>
              ))}
              {shown < agents.length && (
                <Button variant="ghost" size="sm" onClick={() => show(shown + 10)}>
                  Show more agents
                </Button>
              )}
            </div>
            {inspected && <InspectRun run={inspected} close={() => setInspected(undefined)} />}
            <div className="pcx-label run-time-filter">
              <Pick
                label="Start hour"
                value={hourFilter}
                onChange={setHour}
                choices={[
                  ['', 'All hours'],
                  ...totals.map((_, i): [string, string] => [hour(i), hour(i) + ' UTC']),
                ]}
              />
              {selected?.name ?? 'Recent runs'}
              {selected && (
                <Button size="sm" variant="ghost" onClick={() => focus('')}>
                  Clear filter
                </Button>
              )}
            </div>
            <div className="pcx-panel">
              <List
                items={visible}
                render={(r, i) => (
                  <button className="pcx-row" key={i} onClick={() => setInspected(r)}>
                    <span className="pcx-grow">
                      <strong>{r.agent}</strong>
                      <small>
                        {stamp(r.startedAt)}
                        {r.pr ? ' · #' + r.pr : ''}
                      </small>
                    </span>
                    <Badge>{wait(r) == null ? 'No queue time' : duration(wait(r)) + ' wait'}</Badge>
                    <Status value={status(r.steps)} />
                  </button>
                )}
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
