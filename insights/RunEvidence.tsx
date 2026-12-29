import { useLayoutEffect, useRef, useState } from 'react'
import { Activity, GitBranch, GitPullRequest, Layers, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { List, Missing, PageTitle, Pick, Status } from './shared'
import {
  count,
  duration,
  matchesPull,
  stamp,
  status,
  wait,
  type Run,
  type ViewProps,
} from './model'
import './run-evidence.css'

function usage(r: Run) {
  return [
    r.tool,
    r.finishedAt !== undefined && duration(r.finishedAt - r.startedAt) + ' runtime',
    r.tokens !== undefined && count(r.tokens, 'token'),
    r.costUsd !== undefined &&
      r.costUsd.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 6,
      }) + ' USD',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function RunFacts({ run }: { run: Run }) {
  const text = usage(run)
  return text ? <small>{text}</small> : null
}

export function InspectRun({ run, close }: { run: Run; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = modal.current!
    el.showModal()
    return () => el.close()
  }, [])
  const timed = run.steps.flatMap((s) => (s.durationMs === undefined ? [] : [s.durationMs]))
  const peak = Math.max(1, ...timed)
  return (
    <dialog
      ref={modal}
      className="run-detail"
      aria-label="Run details"
      onCancel={close}
      onClick={(e) => {
        if (e.target === modal.current) close()
      }}
    >
      <article>
        <header className="pcx-line">
          <Activity size={17} />
          <h2 className="pcx-grow">{run.agent}</h2>
          <IconButton label="Close run" icon={<X />} size="sm" onClick={close} />
        </header>
        <div className="pcx-line">
          <Status value={status(run.steps)} />
          <small>
            {stamp(run.startedAt)} {run.pr && ' · #' + run.pr}
          </small>
        </div>
        <RunFacts run={run} />
        {run.queuedAt != null && (
          <div className="pcx-line">
            <Timer size={14} />
            Queued for {duration(wait(run))}
          </div>
        )}
        <h3>Step sequence</h3>
        {run.steps.map((s, i) => (
          <div className="run-step" key={i}>
            <div className="pcx-line">
              <strong className="pcx-grow">
                {i + 1} · {s.name}
              </strong>
              {s.durationMs !== undefined && <small>{duration(s.durationMs)}</small>}
              <Status value={s.status} />
            </div>
            {s.durationMs !== undefined && (
              <progress
                aria-label={'Duration of step ' + (i + 1)}
                value={s.durationMs}
                max={peak}
              />
            )}
          </div>
        ))}
        {!run.steps.length && <small>No steps recorded.</small>}
      </article>
    </dialog>
  )
}

export function PullEvidence({
  data,
  query,
  onPull,
  onCommit,
  back,
}: ViewProps & { back: () => void }) {
  const [tab, setTab] = useState('sequence')
  const [key, pick] = useState('')
  const all = data.activity?.pulls ?? []
  const pulls = all.filter((p) => matchesPull(query, p))
  const selected = pulls.find((p) => String(p.number) === key) ?? pulls[0]
  const ids = new Set(selected?.commits)
  const commits = data.commits.filter((c) => ids.has(c.id))
  const files = new Set(commits.flatMap((c) => c.files.map((f) => f.path)))
  const overlaps = new Map<number, string[]>()
  const commitFiles = new Map(data.commits.map((c) => [c.id, c.files]))
  if (tab === 'overlap') {
    for (const other of all) {
      if (selected === other) continue
      const shared = new Set<string>()
      for (const id of other.commits) {
        for (const f of commitFiles.get(id) ?? []) if (files.has(f.path)) shared.add(f.path)
      }
      if (shared.size) overlaps.set(other.number, [...shared])
    }
  }
  const others = all.filter(
    (p) =>
      p !== selected &&
      (tab === 'overlap'
        ? overlaps.has(p.number)
        : !!selected?.targetBranch && p.targetBranch === selected.targetBranch),
  )
  return (
    <>
      <PageTitle title="Agents" sample={data.demo}>
        <Button variant="secondary" size="sm" onClick={back}>
          Agent runs
        </Button>
        {selected && (
          <Pick
            label="Pull request"
            value={String(selected.number)}
            onChange={pick}
            choices={pulls.map((p) => [String(p.number), '#' + p.number + ' · ' + p.title])}
          />
        )}
      </PageTitle>
      {!selected ? (
        <Missing query={query} />
      ) : (
        <div className="pcx-scroll">
          <div className="pcx-wrap run-links">
            <div className="pcx-line">
              <GitPullRequest size={16} />
              <h2 className="pcx-grow">
                #{selected.number} · {selected.title}
              </h2>
              <Button size="sm" variant="secondary" onClick={() => onPull(selected.number)}>
                Open PR
              </Button>
            </div>
            <SegmentedControl
              aria-label="Diagram"
              size="sm"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'sequence', label: 'Sequence' },
                { value: 'branches', label: 'Branches' },
                { value: 'overlap', label: 'Shared files' },
              ]}
            />
            <div className="pcx-lane">
              <div className="pcx-node pcx-panel">
                <strong>
                  <GitBranch size={14} /> {selected.branch}
                  {selected.targetBranch && ' → ' + selected.targetBranch}
                </strong>
                <small>
                  {selected.author && selected.author + ' · '}
                  {stamp(selected.openedAt)}
                </small>
              </div>
              {tab === 'sequence' ? (
                <>
                  <div className="pcx-node pcx-panel">
                    <strong>
                      {commits.length} of {count(selected.commits.length, 'commit')} in snapshot
                    </strong>
                    {!!commits.length && (
                      <List
                        items={commits}
                        limit={4}
                        render={(c) => (
                          <button key={c.id} className="pcx-foot" onClick={() => onCommit(c.id)}>
                            {c.subject}
                          </button>
                        )}
                      />
                    )}
                  </div>
                  <div className="pcx-node pcx-panel">
                    <div className="pcx-line">
                      <strong className="pcx-grow">Checks</strong>
                      <Status value={status(selected.checks)} />
                    </div>
                    {selected.checks.map((c, i) => (
                      <small key={i}>
                        {c.name} · {c.status}
                      </small>
                    ))}
                  </div>
                  <div className="pcx-node pcx-panel">
                    <strong>
                      {selected.state} ·{' '}
                      {selected.review === 'changes' ? 'changes requested' : selected.review}
                    </strong>
                    {selected.reviewedAt != null && (
                      <small>First review · {stamp(selected.reviewedAt)}</small>
                    )}
                    {selected.mergedBy && <small>Merged by {selected.mergedBy}</small>}
                  </div>
                </>
              ) : (
                <div className="pcx-node pcx-panel">
                  <strong>{tab === 'overlap' ? 'Shared files' : 'Same target branch'}</strong>
                  <List
                    items={others}
                    empty={
                      tab === 'branches' && !selected.targetBranch
                        ? 'No target branch recorded.'
                        : 'No matches in the imported records.'
                    }
                    render={(p) => (
                      <button className="pcx-foot" key={p.number} onClick={() => onPull(p.number)}>
                        <Layers size={14} />
                        <span className="pcx-grow">
                          #{p.number} · {p.title}
                          <small>{overlaps.get(p.number)?.join(', ') ?? p.branch}</small>
                        </span>
                      </button>
                    )}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
