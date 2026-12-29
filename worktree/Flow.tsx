// PullContext's timeline, with immutable Git and activity-file data.
import { useContext, useState, type CSSProperties } from 'react'
import { GitBranch, GitCommitHorizontal, GitMerge, GitPullRequest } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Portrait } from '../Portrait'
import type { Page } from './Worktree'
import { Review } from './Review'
import { stamp, type Lane } from './model'
import { useBranches } from '../workspace/branches'
import { Display } from '../workspace/display'
import './flow.css'

export function Flow({
  data,
  settings,
  rows,
  scope,
  feed,
  count,
  width,
  pager,
  onPull,
  onCommit,
}: Page) {
  const [selected, select] = useState<Lane>()
  const [hover, highlight] = useState('')
  const small = width <= 570
  const main = small ? 23 : 96
  const end = small ? Math.min(126, Math.round(width * 0.29) - 3) : 221
  const { compact } = useContext(Display)
  const gap = compact ? 57 : 63,
    step = compact ? 40 : 46
  const nowY = rows.length ? rows.length * gap + 24 : 28
  const yFor = (index: number) => index * gap + gap / 2
  const position = (index: number) => nowY + 34 + index * step
  const height = position(feed.length) + 30
  const lane = (i: number) => main + ((end - main) * (i + 1)) / 4
  const roles = useBranches()
  const common = rows[0]?.pull?.targetBranch
  const base =
    common && rows.every((r) => r.pull?.targetBranch === common)
      ? common
      : rows.some((r) => r.pull?.targetBranch)
        ? 'Targets'
        : (data.branches.find((b) => b.current)?.name ?? roles.production ?? 'Git')
  const showPulls = scope !== 'branches'
  const title = showPulls ? (width < 460 ? 'PRs' : 'Pull requests') : 'Branches'
  const ids = rows.map((row) => new Set(row.commits.map((c) => c.id)))
  // Commits shared across lanes get a mark on each lane, without duplicating rows.
  const linked = feed.map((c) => rows.flatMap((_, i) => (ids[i].has(c.id) ? [i] : [])))
  const stampFor = (time: number) => stamp(time, data.created)
  return (
    <div
      className="flow"
      style={
        {
          '--main': main + 'px',
          '--end': end + 'px',
          '--row': gap + 'px',
          '--step': step + 'px',
        } as CSSProperties
      }
    >
      <div className="flow-head">
        <button
          className="base-tag"
          onClick={settings}
          title={base}
          aria-label="Configure branches"
        >
          <GitBranch size={13} />
          <span className="ellipsis">{base || 'Git'}</span>
        </button>
        <div className="flow-title">
          <span className="flow-scope">{count ? title : 'Commits'}</span>
          <Badge tone="info" className="flow-count" count={count || feed.length} max={9999} />
        </div>
        {pager}
      </div>
      <div className={'scroll-flow' + (selected ? ' dimming' : '')} aria-label="Commit history">
        <div className="world" style={{ height }}>
          <svg className="tracks" width="100%" height={height} aria-hidden="true">
            <path
              d={'M' + main + ' 0V' + nowY}
              stroke="var(--muted)"
              strokeWidth="1.15"
              strokeDasharray="4.5 6"
              opacity=".56"
            />
            <path
              d={'M' + main + ' ' + nowY + 'V' + height}
              stroke="var(--ink)"
              strokeWidth="1.8"
            />
            <path
              className="spark"
              d={'M' + main + ' ' + nowY + 'V' + height}
              stroke="var(--accent)"
              strokeDasharray="19 420"
              strokeWidth="1.9"
            />
            {rows.map((row, i) => {
              const hot = row === selected || row.key === hover
              const x = lane(i),
                y = yFor(i),
                tone = row.tone
              const radius = Math.min(11, (x - main) / 2)
              const turn =
                'q0 11 ' + radius + ' 11H' + (x - radius) + 'q' + radius + ' 0 ' + radius + ' 11'
              const events = linked.flatMap((links, j) => (links.includes(i) ? [position(j)] : []))
              return (
                <g
                  key={row.key}
                  opacity={selected && !hot ? 0.18 : 1}
                  stroke={tone}
                  fill="none"
                  strokeWidth={hot ? 2.6 : 1.7}
                >
                  <path
                    d={'M' + main + ' ' + y + 'H' + end}
                    opacity={hot ? 1 : 0.36}
                    strokeWidth={hot ? 1.7 : 1.1}
                  />
                  <circle cx={main} cy={y} r="4.15" strokeWidth="1.9" fill="var(--surface)" />
                  <circle cx={end} cy={y} r="3.3" strokeWidth="1" fill="var(--surface)" />
                  {events.length > 0 && (
                    <>
                      <path
                        d={'M' + main + ' ' + (y + 13) + turn + 'V' + events[0]}
                        strokeDasharray="3.4 7.1"
                        strokeDashoffset={i * -1.5}
                      />
                      <path
                        d={'M' + x + ' ' + events[0] + 'V' + events.at(-1)}
                        opacity={hot ? 1 : 0.56}
                      />
                      {events.map((top) => (
                        <circle
                          key={top}
                          cx={x}
                          cy={top}
                          r={small ? 2.8 : 4}
                          fill="var(--surface)"
                        />
                      ))}
                    </>
                  )}
                </g>
              )
            })}
          </svg>
          {rows.map((row, i) => {
            const p = row.pull,
              tip = row.commits[0]
            const time = p?.openedAt ?? tip.time
            const status = p?.checks.some((c) => c.status === 'failed')
              ? 'Failed'
              : p?.checks.some((c) => c.status === 'pending')
                ? 'Pending'
                : ''
            return (
              <div
                className={'pull-row' + (row === selected ? ' selected' : '')}
                key={row.key}
                style={{ top: i * gap }}
              >
                <span className="stamp">{stampFor(time)}</span>
                <button
                  className="pull-trigger"
                  title={row.title}
                  aria-haspopup="dialog"
                  onMouseEnter={() => highlight(row.key)}
                  onMouseLeave={() => highlight('')}
                  onFocus={() => highlight(row.key)}
                  onBlur={() => highlight('')}
                  onClick={() => (p ? select(row) : onCommit(tip.id))}
                >
                  {p?.author || tip ? (
                    <Portrait name={p?.author ?? tip.author} demo={data.demo} size={30} />
                  ) : (
                    <GitPullRequest size={21} />
                  )}
                  <span className="review-copy">
                    <strong className="ellipsis">{row.title}</strong>
                    <span className="ellipsis">
                      {p
                        ? '#' +
                          p.number +
                          ' · ' +
                          p.branch +
                          (p.targetBranch ? ' → ' + p.targetBranch : '') +
                          (p.author
                            ? ' · ' + p.author
                            : tip
                              ? ' · Latest commit by ' + tip.author
                              : '')
                        : (row.head ? 'HEAD · ' : '') + tip.author + ' · ' + tip.subject}
                    </span>
                  </span>
                  {p && status && <span className="checking">{status}</span>}
                  <span className="btn review-btn ready">{p ? 'Review' : 'View'}</span>
                </button>
              </div>
            )
          })}
          <div className="time-line" style={{ top: nowY }}>
            <Badge className="stamp" tone="info">
              {stampFor(data.created)}
            </Badge>
          </div>
          {feed.map((c, i) => {
            const matches = linked[i]
            const laneIndex = matches[0] ?? -1
            const source = rows[laneIndex]
            const x = source ? lane(laneIndex) : main
            const merge = c.parents.length > 1
            return (
              <button
                key={c.id}
                className={
                  'event' +
                  (hover === c.id ? ' highlight' : '') +
                  (selected?.commits.includes(c) ? ' related' : '')
                }
                style={
                  {
                    top: position(i) - step / 2,
                    '--tone': source?.tone ?? 'var(--muted)',
                  } as CSSProperties
                }
                onMouseEnter={() => highlight(c.id)}
                onMouseLeave={() => highlight('')}
                onFocus={() => highlight(c.id)}
                onBlur={() => highlight('')}
                title={c.subject}
                aria-haspopup="dialog"
                onClick={() => onCommit(c.id)}
              >
                <span className="stamp">{stampFor(c.time)}</span>
                <span style={{ left: x }} className="event-icon pushed">
                  <Portrait name={c.author} size={16} demo={data.demo} />
                </span>
                <span className="event-copy">
                  <strong className="ellipsis">{c.subject}</strong>
                  <span>
                    <span className="ellipsis">{c.author}</span>
                    {source && (
                      <Badge className="branch-tag" title={source.branch}>
                        <span className="ellipsis">
                          {source.branch}
                          {matches.length > 1 ? ' +' + (matches.length - 1) : ''}
                        </span>
                      </Badge>
                    )}
                  </span>
                </span>
                <span className="action">
                  {merge ? <GitMerge size={13} /> : <GitCommitHorizontal size={13} />}
                  {c.id.slice(0, 7)}
                </span>
              </button>
            )
          })}
          {!feed.length && (
            <div className="wt-absent" style={{ top: nowY + 16, left: end }}>
              No matching commits in this snapshot.
            </div>
          )}
        </div>
      </div>
      {selected && (
        <Review row={selected} demo={data.demo} onPull={onPull} close={() => select(undefined)} />
      )}
    </div>
  )
}
