import { useLayoutEffect, useRef } from 'react'
import { GitCommitHorizontal, GitPullRequest, ListChecks } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Portrait } from '../Portrait'
import { changes, type Lane } from './model'

// The activity format includes commit IDs, not a patch, requester or base branch.
// Describe only the imported records and the matching local commits.
export function Review({
  row,
  demo,
  onPull,
  close,
}: {
  row: Lane
  demo: boolean
  onPull: (number: number) => void
  close: () => void
}) {
  const p = row.pull!
  const ref = useRef<HTMLDialogElement>(null)
  const tip = row.commits[0]
  const { files, added, removed } = changes(row.commits)
  const max = files[0] ? Math.max(files[0].added + files[0].removed, 1) : 1
  const count = row.commits.length
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    // Align the native modal with its trigger while retaining browser focus trapping.
    const button = el.closest('.worktree')?.querySelector('.selected .pull-trigger')
    const align = () => {
      const rect = button?.getBoundingClientRect()
      if (!rect || rect.width < 400) {
        el.removeAttribute('data-anchored')
        el.style.left = el.style.width = el.style.top = ''
        return
      }
      el.dataset.anchored = 'true'
      el.style.left = rect.left + 'px'
      el.style.width = Math.min(rect.width, 640) + 'px'
      el.style.top = Math.max(12, Math.min(rect.top, innerHeight - el.offsetHeight - 16)) + 'px'
    }
    align()
    window.addEventListener('resize', align)
    return () => {
      window.removeEventListener('resize', align)
      el.close()
    }
  }, [])
  return (
    <dialog
      className="review-panel"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      style={{ '--tone': row.tone } as React.CSSProperties}
      aria-label={row.title}
    >
      <div className="wt-review">
        <div className="review-heading">
          {tip ? (
            <Portrait name={tip.author} demo={demo} size={30} />
          ) : (
            <GitPullRequest size={21} />
          )}
          <div className="review-copy">
            <strong>{p.title}</strong>
            <span>
              #{p.number} · {p.branch}
            </span>
          </div>
          <Button size="sm" variant="secondary" className="btn" onClick={close}>
            Close
          </Button>
        </div>
        <div className="review-details">
          <div className="row">
            <Badge tone="info">{p.state}</Badge>
            <span>
              {p.review === 'changes'
                ? 'Changes requested'
                : p.review === 'waiting'
                  ? 'Awaiting review'
                  : 'Approved'}
            </span>
          </div>
          <p className="description">
            {tip
              ? 'Latest linked commit by ' + tip.author + ' · ' + tip.subject
              : 'No linked commits in this snapshot.'}
          </p>
          {files.length > 0 && (
            <div className="files">
              {files.slice(0, 5).map((f) => (
                <div className="file" key={f.path}>
                  <span className="ellipsis" title={f.path}>
                    {f.path}
                  </span>
                  <span className="stat-bar">
                    <i style={{ width: (100 * f.added) / max + '%' }} />
                    <i style={{ width: (100 * f.removed) / max + '%' }} />
                  </span>
                  {f.binary ? (
                    <span>Binary</span>
                  ) : (
                    <>
                      <span className="added">+{f.added}</span>
                      <span className="removed">−{f.removed}</span>
                    </>
                  )}
                </div>
              ))}
              {files.length > 5 && (
                <small className="muted">Preview · 5 of {files.length} files</small>
              )}
            </div>
          )}
          {count < p.commits.length && (
            <small className="muted">
              File and line totals cover only the linked commits in this snapshot.
            </small>
          )}
          <div className="stats">
            <span>Checks</span>
            <div>
              <ListChecks />
              {p.checks.length
                ? p.checks.filter((c) => c.status === 'passed').length + '/' + p.checks.length
                : '—'}
            </div>
            <span>Files</span>
            <div>{count ? files.length : '—'}</div>
            <span>Commits</span>
            <div>
              <GitCommitHorizontal />
              {count} of {p.commits.length}
            </div>
            <span>Lines</span>
            <div>
              {count ? (
                <>
                  <span className="added">+{added}</span>
                  <span className="removed">−{removed}</span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              ref.current?.close()
              close()
              onPull(p.number)
            }}
          >
            View pull request
          </Button>
        </div>
      </div>
    </dialog>
  )
}
