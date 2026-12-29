import { useRef, useState, type CSSProperties } from 'react'
import {
  ChevronDown,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Check,
  CircleX,
  Maximize,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/ui/icon-button'
import { Portrait } from '../Portrait'
import { signal, checks } from '../views/model'
import { changes, stamp, type Lane } from './model'
import type { Page } from './Worktree'
import { useBranches } from '../workspace/branches'
import './canvas.css'

function Column({
  row,
  data,
  feed,
  onPull,
  onCommit,
}: Pick<Page, 'data' | 'feed' | 'onPull' | 'onCommit'> & { row: Lane }) {
  const p = row.pull,
    tip = row.commits[0]
  const [limit, more] = useState(2)
  const review = p && signal(p)
  const outcome = p && checks(p)
  const visible = row.commits.filter((c) => feed.includes(c))
  const { added, removed } = changes(row.commits)
  const show = visible.slice(0, limit)
  return (
    <section
      className="wt-column"
      aria-label={row.branch}
      style={{ '--lane': row.tone } as CSSProperties}
    >
      {p && (
        <button
          className="wt-pull"
          onClick={() => onPull(p.number)}
          aria-haspopup="dialog"
          data-number={'PR #' + p.number}
          aria-label={'PR #' + p.number + ' ' + p.title}
          title={p.title}
        >
          <span className="wt-pull-head">
            {p.author || tip ? (
              <>
                <Portrait name={p.author ?? tip.author} demo={data.demo} size={23} />
                <span
                  className="ellipsis"
                  title={p.author ? 'Pull request author' : 'Latest commit author'}
                >
                  {p.author ?? tip.author}
                </span>
              </>
            ) : (
              <span>#{p.number}</span>
            )}
            <Badge
              tone={
                p.state === 'merged'
                  ? 'purple'
                  : p.state !== 'open'
                    ? 'neutral'
                    : outcome === 'failed'
                      ? 'danger'
                      : p.review === 'approved' && outcome === 'passed'
                        ? 'success'
                        : p.review === 'changes'
                          ? 'warning'
                          : 'info'
              }
            >
              {review?.label}
            </Badge>
          </span>
          <strong className="wt-subject">{p.title}</strong>
          <span className="wt-diff">
            {outcome === 'passed' ? (
              <Check className="added" size={14} />
            ) : outcome === 'failed' ? (
              <CircleX className="removed" size={14} />
            ) : (
              <GitCommitHorizontal size={14} />
            )}
            {row.commits.length === p.commits.length
              ? row.commits.length
              : row.commits.length + ' of ' + p.commits.length}{' '}
            {p.commits.length === 1 ? 'commit' : 'commits'}
            {tip && (
              <>
                <span className="added">+{added}</span>
                <span className="removed">−{removed}</span>
              </>
            )}
          </span>
        </button>
      )}
      {show.map((c) => (
        <button
          key={c.id}
          className="wt-commit"
          title={c.subject}
          aria-haspopup="dialog"
          onClick={() => onCommit(c.id)}
        >
          <span className="wt-commit-head">
            {c.parents.length > 1 ? <GitMerge size={13} /> : <GitCommitHorizontal size={13} />}
            {c.id.slice(0, 7)} <span>{stamp(c.time, data.created)}</span>
            <Portrait name={c.author} demo={data.demo} size={16} />
            <span className="ellipsis">{c.author}</span>
          </span>
          <strong className="wt-subject">{c.subject}</strong>
        </button>
      ))}
      {!show.length && <span className="wt-none">No linked commits in this snapshot.</span>}
      {visible.length > limit && (
        <button className="wt-more" onClick={() => more(limit + 10)}>
          Show more ({visible.length - limit}) <ChevronDown size={14} />
        </button>
      )}
    </section>
  )
}

// A target appears once, with a separate connector to each incoming pull.
// The source ref stays visible when a snapshot has no target metadata.
export function BranchMap({
  rows,
  feed,
  width,
  pager,
  onCommit,
  onPull,
  data,
  settings,
  count,
}: Page) {
  const roles = useBranches()
  const [scale, zoom] = useState(100)
  const viewport = useRef<HTMLDivElement>(null)
  const spacing = 38
  const col = Math.max(
    215,
    Math.min(318, Math.floor((width - 36 + spacing) / Math.max(rows.length, 1) - spacing)),
  )
  const groups = new Map<string, Lane[]>()
  for (const row of rows) {
    const key = row.pull?.targetBranch ? 'base-' + row.pull.targetBranch : row.key
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  const roots = [...groups.values()].sort(([a], [b]) => {
    const rank = (lane: Lane) => {
      const ref = lane.pull?.targetBranch ?? lane.branch
      return roles.production === ref ? 0 : roles.staging === ref ? 1 : 2
    }
    return rank(a) - rank(b)
  })
  function fit() {
    const frame = viewport.current
    const world = frame?.querySelector<HTMLElement>('.wt-world')
    if (!frame || !world) return
    zoom(
      Math.max(
        60,
        Math.min(
          150,
          Math.floor(
            100 *
              Math.min(
                frame.clientWidth / world.offsetWidth,
                frame.clientHeight / world.offsetHeight,
              ),
          ),
        ),
      ),
    )
    frame.scrollTo(0, 0)
  }
  return (
    <div className="branch-map">
      <div className="wt-viewport" ref={viewport}>
        {rows.length ? (
          <div className="wt-world" style={{ zoom: scale / 100, columnGap: spacing }}>
            {roots.map((group) => {
              const row = group[0]
              const target = row.pull?.targetBranch
              const ref = target ?? row.branch
              const role =
                row.pull && !target
                  ? 'Source branch'
                  : ref === roles.production
                    ? 'Production'
                    : ref === roles.staging
                      ? 'Staging'
                      : target
                        ? 'Base branch'
                        : 'Local branch'
              const span = group.length * col + (group.length - 1) * spacing
              return (
                <div className="wt-root" key={row.key} style={{ width: span }}>
                  <div className="wt-source" data-ref={role} style={{ width: col }}>
                    <span className="wt-source-icon">
                      <GitBranch size={17} />
                    </span>
                    <span className="wt-copy">
                      <strong className="ellipsis" title={ref}>
                        {ref}
                      </strong>
                      <span className="ellipsis">{data.name}</span>
                    </span>
                    {row.head && <Badge tone="info">HEAD</Badge>}
                    <IconButton
                      size="sm"
                      icon={<SlidersHorizontal />}
                      label={'Configure ' + ref}
                      onClick={settings}
                    />
                  </div>
                  {row.pull && (
                    <svg width={span} height="78" className="wt-fork" aria-hidden="true">
                      {group.map((child, i) => {
                        const x = col / 2 + i * (col + spacing)
                        const mid = span / 2
                        const sign = Math.sign(x - mid)
                        return (
                          <path
                            key={child.key}
                            stroke={child.tone}
                            strokeWidth="1.45"
                            fill="none"
                            d={
                              x === mid
                                ? 'M' + mid + ' 0V78'
                                : 'M' +
                                  mid +
                                  ' 0V16q0 12 ' +
                                  sign * 12 +
                                  ' 12H' +
                                  (x - sign * 12) +
                                  'q' +
                                  sign * 12 +
                                  ' 0 ' +
                                  sign * 12 +
                                  ' 12V78'
                            }
                          />
                        )
                      })}
                      <circle
                        cx={span / 2}
                        cy={2}
                        r={3}
                        fill="var(--surface)"
                        stroke="var(--accent)"
                        strokeWidth="1.5"
                      />
                    </svg>
                  )}
                  <div
                    className="wt-leaves"
                    style={{
                      gap: spacing,
                      gridTemplateColumns: 'repeat(' + group.length + ', ' + col + 'px)',
                    }}
                  >
                    {group.map((child) => (
                      <Column key={child.key} row={child} {...{ feed, onCommit, onPull, data }} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="empty">
            No matching pull requests. Choose Branches to explore commits.
          </div>
        )}
      </div>
      <div className="wt-controls">
        {pager || (
          <div className="pager">
            {count}{' '}
            {rows[0]?.pull ? (count === 1 ? 'PR' : 'PRs') : count === 1 ? 'branch' : 'branches'}
          </div>
        )}
        <div className="wt-zoom">
          <IconButton label="Fit to screen" size="sm" icon={<Maximize />} onClick={fit} />
          <IconButton
            label="Zoom out"
            size="sm"
            icon={<Minus />}
            disabled={scale <= 60}
            onClick={() => zoom(Math.max(60, scale - 10))}
          />
          <button aria-label="Reset zoom" onClick={() => zoom(100)}>
            <span aria-live="polite">{scale}%</span>
          </button>
          <IconButton
            label="Zoom in"
            size="sm"
            icon={<Plus />}
            disabled={scale >= 160}
            onClick={() => zoom(Math.min(160, scale + 10))}
          />
        </div>
      </div>
    </div>
  )
}
