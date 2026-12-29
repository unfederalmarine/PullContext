import { useState, type CSSProperties } from 'react'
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
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/ui/icon-button'
import { Portrait } from '../Portrait'
import { signal, checks } from '../views/model'
import { changes, stamp, type Lane } from './model'
import type { Page } from './Worktree'
import './canvas.css'

// Independent local layout. Columns are vertical lists rooted at the source
// branch. The import does not include a base ref or deployment relationship.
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
      <div className="wt-source" data-ref={p ? 'Source branch' : 'Local branch'}>
        <span className="wt-source-icon">
          <GitBranch size={17} />
        </span>
        <span className="wt-copy">
          <strong className="ellipsis" title={row.branch}>
            {row.branch}
          </strong>
          <span className="ellipsis">{data.name}</span>
        </span>
        {row.head && <Badge tone="info">HEAD</Badge>}
      </div>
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
            {tip ? (
              <>
                <Portrait name={tip.author} demo={data.demo} size={23} />
                <span className="ellipsis" title="Latest commit author">
                  {tip.author}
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

export function BranchMap({ rows, feed, width, pager, onCommit, onPull, data }: Page) {
  const [scale, zoom] = useState(100)
  const spacing = 32
  const col = Math.max(
    215,
    Math.min(300, Math.floor((width - 36 + spacing) / Math.max(rows.length, 1) - spacing)),
  )
  return (
    <div className="branch-map">
      <div className="wt-viewport">
        {rows.length ? (
          <div
            className="wt-world"
            style={{
              zoom: scale / 100,
              gridTemplateColumns: 'repeat(' + rows.length + ', ' + col + 'px)',
            }}
          >
            {rows.map((row) => (
              <Column key={row.key} {...{ row, feed, onCommit, onPull, data }} />
            ))}
          </div>
        ) : (
          <div className="empty">
            No matching pull requests. Choose Branches to explore commits.
          </div>
        )}
      </div>
      <div className="wt-controls">
        {pager}
        <div className="wt-zoom">
          <IconButton label="Reset zoom" size="sm" icon={<Maximize />} onClick={() => zoom(100)} />
          <IconButton
            label="Zoom out"
            size="sm"
            icon={<Minus />}
            disabled={scale <= 60}
            onClick={() => zoom(scale - 10)}
          />
          <span aria-live="polite">{scale}%</span>
          <IconButton
            label="Zoom in"
            size="sm"
            icon={<Plus />}
            disabled={scale >= 160}
            onClick={() => zoom(scale + 10)}
          />
        </div>
      </div>
    </div>
  )
}
