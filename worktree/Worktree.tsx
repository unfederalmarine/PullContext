import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, GitFork, Rows3, SlidersHorizontal } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { IconButton } from '@/components/ui/icon-button'
import { Flow } from './Flow'
import { BranchMap } from './BranchMap'
import { filterWorktree, indexSnapshot, type Lane, type Scope, type Snapshot } from './model'
import './worktree.css'

type Layout = 'timeline' | 'canvas'
export type Props = {
  data: Snapshot
  query: string
  settings: () => void
  view: Layout
  onView: (value: Layout) => void
  onCommit: (id: string) => void
  onPull: (number: number) => void
}

export type Page = Pick<Props, 'settings' | 'data' | 'onCommit' | 'onPull'> & {
  rows: Lane[]
  feed: Snapshot['commits']
  width: number
  scope: Scope
  count: number
  pager: React.ReactNode
}

export function Worktree({ data, settings, query, view, onView, onCommit, onPull }: Props) {
  const indexed = useMemo(() => indexSnapshot(data), [data])
  const start: Scope = indexed.active.length
    ? 'active'
    : indexed.pulls.length
      ? 'pulls'
      : 'branches'
  const [filter, setFilter] = useState<Scope>(start)
  const scope = indexed[filter].length ? filter : start
  const [width, resize] = useState(0)
  const [page, setPage] = useState(0)
  const el = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const panel = el.current!
    const observer = new ResizeObserver(() => resize(panel.clientWidth))
    resize(panel.clientWidth)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])
  const { lanes, feed } = useMemo(
    () => filterWorktree(data, indexed[scope], query),
    [data, indexed, scope, query],
  )
  const capacity = view === 'timeline' ? 3 : width < 560 ? 1 : width < 830 ? 2 : 3
  const pages = Math.ceil(lanes.length / capacity)
  const current = Math.max(0, Math.min(page, pages - 1))
  const offset = current * capacity
  const rows = lanes.slice(offset, offset + capacity)
  useLayoutEffect(() => setPage(0), [query, scope, data, capacity])
  const pager = pages > 1 && (
    <div className="row pager">
      <IconButton
        size="sm"
        icon={<ChevronLeft />}
        label="Previous page"
        disabled={!current}
        onClick={() => setPage(current - 1)}
      />
      <span aria-live="polite">
        {offset + 1}
        {rows.length > 1 ? '–' + (offset + rows.length) : ''} of {lanes.length}
      </span>
      <IconButton
        size="sm"
        icon={<ChevronRight />}
        label="Next page"
        disabled={current + 1 >= pages}
        onClick={() => setPage(current + 1)}
      />
    </div>
  )
  const props = {
    data,
    settings,
    rows,
    scope,
    width,
    feed,
    count: lanes.length,
    pager,
    onPull,
    onCommit,
  }
  const id = scope + ':' + current + ':' + query
  return (
    <section className="sheet flow-sheet worktree" ref={el} aria-label="Worktree">
      <header className="sheet-head">
        <span className="shell-title">Worktree</span>
        <SegmentedControl<Layout>
          className="layout-options"
          aria-label="Worktree layout"
          size="sm"
          value={view}
          onChange={onView}
          options={[
            { value: 'timeline', label: 'Timeline', icon: width > 440 ? <Rows3 /> : undefined },
            { value: 'canvas', label: 'Canvas', icon: width > 440 ? <GitFork /> : undefined },
          ]}
        />
        {indexed.pulls.length > 0 && (
          <label className="wt-filter" title="Choose worktree content">
            <SlidersHorizontal size={15} />
            <select
              value={scope}
              onChange={(e) => setFilter(e.target.value as Scope)}
              aria-label="Worktree content"
            >
              {indexed.active.length > 0 && (
                <option value="active">Open PRs ({indexed.active.length})</option>
              )}
              <option value="pulls">All PRs ({indexed.pulls.length})</option>
              <option value="branches">Branches ({indexed.branches.length})</option>
            </select>
          </label>
        )}
      </header>
      {!rows.length && !feed.length ? (
        <div className="empty">No matching branches, pull requests or commits.</div>
      ) : view === 'timeline' ? (
        <Flow {...props} key={id} />
      ) : (
        <BranchMap {...props} key={id} />
      )}
    </section>
  )
}
