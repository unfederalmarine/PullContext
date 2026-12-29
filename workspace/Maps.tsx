import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleDashed,
  CircleX,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/ui/icon-button'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField } from '@/components/ui/text-field'
import { Portrait } from '../Portrait'
import {
  data,
  byNumber,
  byId,
  date,
  matches,
  search,
  type Action,
  type Entry,
  type Release,
} from './data'
import './maps.css'

const releases = [...data.activity.releases].sort(
  (a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity),
)
const staged = releases.filter((r) => r.stage === 'staging')
const shipped = releases.filter((r) => r.stage === 'production')
const partial = data.excluded > 0 || data.commits.some((c) => c.parents.some((id) => !byId.has(id)))
const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's')

function ReleasePicker({
  options,
  value,
  select,
}: {
  options: Release[]
  value: Release
  select: (next: Release) => void
}) {
  const title = value.stage === 'staging' ? 'Staging' : 'Production'
  return (
    <div className="pc-map-release" data-stage={value.stage}>
      <div className="pc-map-rail">
        <GitBranch size={15} />
        {title}
        <span />
      </div>
      <div className="pc-map-line">
        {options.length > 1 ? (
          <label className="pc-map-select">
            <select
              aria-label={title + ' release'}
              value={options.indexOf(value)}
              onChange={(e) => select(options[Number(e.target.value)])}
            >
              {options.map((r, i) => (
                <option key={i} value={i}>
                  {r.name} · {date(r.time)}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        ) : (
          <>
            <strong>Release {value.name}</strong>
            <span>{date(value.time)}</span>
          </>
        )}
        <Badge tone={value.stage === 'staging' ? 'info' : 'success'}>
          {count(value.prs.length, 'PR')}
        </Badge>
        <div className="pc-map-checks">
          {!value.checks.length && 'No checks recorded'}
          {value.checks.map(({ name, status }, i) => {
            const Icon = { passed: Check, failed: CircleX, pending: CircleDashed }[status]
            return (
              <span data-status={status} key={i}>
                <Icon size={14} />
                {name} · {status}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// Pair only same-name records with the same PR set and a known staging date
// preceding production. The export contains no merge actor or branch names.
function releaseHistory() {
  const used = new Set<Release>()
  const history: { stage?: Release; prod?: Release }[] = []
  for (const prod of shipped) {
    const ids = new Set(prod.prs)
    const stage = staged.find(
      (s) =>
        !used.has(s) &&
        s.name === prod.name &&
        s.time != null &&
        prod.time != null &&
        s.time <= prod.time &&
        s.prs.length === ids.size &&
        s.prs.every((id) => ids.has(id)),
    )
    if (stage) used.add(stage)
    history.push({ stage, prod })
  }
  for (const stage of staged) if (!used.has(stage)) history.push({ stage })
  const time = (item: (typeof history)[number]) => item.prod?.time ?? item.stage?.time ?? -Infinity
  return history.sort((a, b) => time(a) - time(b))
}
const timeline = releaseHistory()

function ReleaseHistory({ filters, onPull }: { filters: string[]; onPull: Action['onPull'] }) {
  const scroll = useRef<HTMLDivElement>(null)
  const [query, term] = filters
  const visible = timeline.filter(({ stage, prod }) => {
    const release = (stage ?? prod)!
    return filters.every(
      (q) =>
        matches(release.name, q) ||
        release.prs.some((id) => {
          const p = byNumber.get(id)
          return matches('#' + id + ' ' + (p?.title ?? '') + ' ' + (p?.branch ?? ''), q)
        }),
    )
  })
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth
  }, [query, term])
  return (
    <div className="pc-map-grid">
      <div className="pc-map-summary">
        {data.demo && <Badge tone="purple">Sample history</Badge>}
        <span>{count(visible.length, 'release')}</span>
        <span>{visible.filter((v) => v.prod).length} in production</span>
        <span>{visible.filter((v) => !v.prod).length} staging only</span>
        <span>Environments from imported releases · Target branches unavailable</span>
      </div>
      {!visible.length ? (
        <EmptyState bare tall title="No matching releases" text="Try another PR or release name." />
      ) : (
        <div className="pc-map-canvas pc-map-history pc-rel" ref={scroll}>
          <div className="pc-rel-track">
            <div className="pc-rel-names">
              <span>
                <GitBranch size={14} />
                Staging
              </span>
              <span>
                <GitBranch size={14} />
                Production
              </span>
            </div>
            {visible.map(({ stage, prod }, i) => {
              const release = (stage ?? prod)!
              const names = new Set<string>()
              for (const id of release.prs)
                for (const cid of byNumber.get(id)?.commits ?? []) {
                  const author = byId.get(cid)?.author
                  if (author) names.add(author)
                }
              const paired = !!stage && !!prod
              return (
                <section key={i} className="pc-rel-col">
                  <time>{date(prod?.time ?? stage?.time ?? null)}</time>
                  <div className="pc-rel-top">
                    <div className="pc-map-line">
                      <GitPullRequest size={14} />
                      <strong>{count(release.prs.length, 'PR')}</strong>
                      <span
                        className="pc-map-authors"
                        title={'Commit authors · ' + [...names].join(', ')}
                      >
                        {[...names].slice(0, 4).map((name) => (
                          <Portrait key={name} name={name} size={22} demo={data.demo} />
                        ))}
                      </span>
                    </div>
                    <div className="pc-rel-pulls">
                      {release.prs.map((id) => {
                        const p = byNumber.get(id)
                        return (
                          <button key={id} disabled={!p} onClick={() => onPull(id)}>
                            <span>#{id}</span>
                            <span className="pc-map-cut">{p?.title ?? 'Details unavailable'}</span>
                          </button>
                        )
                      })}
                    </div>
                    <div className="pc-map-checks">
                      {release.checks.map((c, j) => (
                        <span key={j} data-status={c.status}>
                          {c.name} · {c.status}
                        </span>
                      ))}
                      {!release.checks.length && 'No checks recorded'}
                    </div>
                  </div>
                  <div className="pc-rel-bridge">
                    {stage && (
                      <svg aria-hidden="true" viewBox="0 0 220 200" preserveAspectRatio="none">
                        <path
                          d="M161 0 C161 46 110 45 110 100 S110 200 150 200"
                          fill="none"
                          stroke={paired ? '#259cc9' : 'var(--muted)'}
                          strokeWidth="2"
                          strokeDasharray={paired ? undefined : '5 5'}
                          vectorEffect="non-scaling-stroke"
                        />
                      </svg>
                    )}
                    <span>
                      {paired ? 'Both environments' : prod ? 'Production only' : 'Staging only'}
                    </span>
                  </div>
                  <div className="pc-rel-bottom" data-shipped={!!prod}>
                    <span>
                      {prod ? <Check size={14} /> : <CircleDashed size={14} />}
                      {prod ? 'In production' : 'No matching release'}
                    </span>
                    <strong className="pc-map-cut" title={release.name}>
                      Release {release.name}
                    </strong>
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      )}
      {!!visible.length && (
        <div className="pc-map-nav">
          <button onClick={() => scroll.current?.scrollTo({ left: 0 })}>
            <ChevronsLeft size={15} />
            First
          </button>
          <div className="pc-rel-overview">
            {visible.map(({ stage, prod }, i) => {
              const item = (stage ?? prod)!
              return (
                <button
                  key={i}
                  title={item.name}
                  aria-label={'Show release ' + item.name}
                  style={{ height: Math.min(30, 8 + item.prs.length * 4) }}
                  onClick={() =>
                    scroll.current
                      ?.querySelectorAll('.pc-rel-col')
                      [i]?.scrollIntoView({ inline: 'center', block: 'nearest' })
                  }
                />
              )
            })}
          </div>
          <button onClick={() => scroll.current?.scrollTo({ left: scroll.current.scrollWidth })}>
            Latest
            <ChevronsRight size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

function Comparison({ filters, onPull }: { filters: string[]; onPull: Action['onPull'] }) {
  const [stage, setStage] = useState(staged[0])
  const [prod, setProd] = useState(shipped[0])
  const [filter, setFilter] = useState<'all' | 'diff'>('all')
  const both = !!stage && !!prod
  const a = new Set(stage?.prs)
  const b = new Set(prod?.prs)
  const rows = [
    {
      key: 'staging',
      label: both ? 'Only in staging' : 'In staging',
      ids: [...a].filter((id) => !b.has(id)),
      visible: !!stage,
    },
    {
      key: 'shared',
      label: 'In both',
      ids: [...a].filter((id) => b.has(id)),
      visible: both && filter === 'all',
    },
    {
      key: 'production',
      label: both ? 'Only in production' : 'In production',
      ids: [...b].filter((id) => !a.has(id)),
      visible: !!prod,
    },
  ].filter((group) => group.visible)
  return (
    <div className="pc-map-grid">
      <div className="pc-map-summary">
        {data.demo && <Badge tone="purple">Sample history</Badge>}
        <span>{count(releases.length, 'release')}</span>
        {both ? (
          <SegmentedControl
            size="sm"
            aria-label="Compare releases"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All PRs' },
              { value: 'diff', label: 'Differences' },
            ]}
          />
        ) : (
          <span>Include both environments to compare releases.</span>
        )}
      </div>
      <div className="pc-map-canvas">
        {stage && <ReleasePicker options={staged} value={stage} select={setStage} />}
        <div className="pc-map-groups">
          {rows.map((group) => {
            const ids = group.ids.filter((id) => {
              const p = byNumber.get(id)
              return filters.every((q) =>
                matches('#' + id + ' ' + (p?.title ?? '') + ' ' + (p?.branch ?? ''), q),
              )
            })
            return (
              <section className="pc-map-group" key={group.key} data-stage={group.key}>
                <h2>
                  {group.label} <Badge>{ids.length}</Badge>
                </h2>
                {!ids.length && <p>{group.ids.length ? 'No matching PRs' : 'No PRs'}</p>}
                {ids.map((id) => {
                  const p = byNumber.get(id)
                  if (!p)
                    return (
                      <div className="pc-map-card" key={id}>
                        <strong>#{id}</strong>
                        <span>PR details unavailable</span>
                      </div>
                    )
                  const authors = [
                    ...new Set(p.commits.flatMap((cid) => byId.get(cid)?.author ?? [])),
                  ]
                  return (
                    <button className="pc-map-card" key={id} onClick={() => onPull(id)}>
                      <span className="pc-map-line">
                        <GitPullRequest size={15} />
                        <strong>#{id}</strong>
                        <span
                          className="pc-map-authors"
                          title={'Commit authors · ' + authors.join(', ')}
                        >
                          {authors.slice(0, 4).map((name) => (
                            <Portrait key={name} name={name} size={22} demo={data.demo} />
                          ))}
                        </span>
                        <ChevronRight size={14} />
                      </span>
                      <strong>{p.title}</strong>
                      <span className="pc-map-branch">{p.branch}</span>
                    </button>
                  )
                })}
              </section>
            )
          })}
        </div>
        {prod && <ReleasePicker options={shipped} value={prod} select={setProd} />}
      </div>
    </div>
  )
}

// The reader supplies child-before-parent history. Use an available lane for
// each unresolved parent and draw only edges with both ends in this snapshot.
function layout(commits: Entry[]) {
  const slots: (string | null)[] = []
  function lane(id: string) {
    const existing = slots.indexOf(id)
    if (existing >= 0) return existing
    const free = slots.indexOf(null)
    if (free < 0) return slots.push(id) - 1
    slots[free] = id
    return free
  }
  const included = new Set(commits.map((c) => c.id))
  const points = commits
    .map((commit, i) => {
      const row = lane(commit.id)
      slots[row] = null
      const parents = commit.parents.filter((id) => included.has(id))
      if (parents[0] && !slots.includes(parents[0])) slots[row] = parents[0]
      parents.forEach(lane)
      return { commit, row, x: (commits.length - i - 0.5) * 230, y: 170 + row * 45 }
    })
    .reverse()
  const byHash = new Map(points.map((p) => [p.commit.id, p]))
  return { points, byHash, height: 210 + slots.length * 45, width: 230 * points.length }
}

function History({ filters, onCommit }: { filters: string[]; onCommit: Action['onCommit'] }) {
  const [query, term] = filters
  const graph = useMemo(
    () => layout(data.commits.filter((c) => search(c, query) && search(c, term))),
    [query, term],
  )
  const { points, byHash, width, height } = graph
  const [center, setCenter] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const last = points.length - 1
  // First and last commits sit at the viewport edges. Interpolate between
  // them so small histories stay fully visible while scrubbing.
  function move(i: number) {
    const el = viewport.current
    if (el && points[i]) {
      el.scrollLeft = ((el.scrollWidth - el.clientWidth) * i) / Math.max(1, last)
      setCenter(i)
    }
  }
  useLayoutEffect(() => {
    move(last)
  }, [graph])
  if (!points.length)
    return <EmptyState bare tall title="No matching commits" text="Try a different search." />
  const tone = (n: number) =>
    ['var(--strong)', 'var(--green)', '#a46edd', '#d88829', '#dd6793'][n % 5]
  return (
    <div className="pc-map-grid">
      <div className="pc-map-summary">
        <Badge tone={partial ? 'warning' : 'neutral'}>
          {partial ? 'Partial history' : 'Snapshot'}
        </Badge>
        <span>
          {points.length < data.commits.length && points.length + ' of '}
          {count(data.commits.length, 'commit')}
        </span>
        {data.excluded > 0 && <span>{count(data.excluded, 'branch tip')} excluded</span>}
        <span>Only links between visible commits are shown.</span>
      </div>
      <div
        className="pc-map-canvas pc-map-history"
        ref={viewport}
        onScroll={(e) => {
          const el = e.currentTarget
          const range = el.scrollWidth - el.clientWidth
          if (range > 0)
            setCenter(Math.min(last, Math.max(0, Math.round((last * el.scrollLeft) / range))))
        }}
      >
        <div className="pc-map-track" style={{ width, height }}>
          <svg aria-hidden="true" width={width} height={height} className="pc-map-paths">
            {points.map(({ commit, row, x, y }) => (
              <g key={commit.id}>
                {commit.parents.map((pid) => {
                  const p = byHash.get(pid)
                  if (!p) return null
                  return (
                    <path
                      key={pid}
                      d={
                        'M' +
                        p.x +
                        ' ' +
                        p.y +
                        ' C' +
                        (p.x + 90) +
                        ' ' +
                        p.y +
                        ' ' +
                        (x - 90) +
                        ' ' +
                        y +
                        ' ' +
                        x +
                        ' ' +
                        y
                      }
                      stroke={tone(row || p.row)}
                      strokeWidth={2}
                      fill="none"
                    />
                  )
                })}
                <path
                  d={'M' + x + ' 132V' + y}
                  stroke={tone(row)}
                  opacity=".65"
                  strokeDasharray="3 3"
                />
              </g>
            ))}
            {points.map((p) => (
              <circle
                key={p.commit.id}
                cx={p.x}
                cy={p.y}
                r={5}
                strokeWidth={2}
                stroke={tone(p.row)}
                fill="var(--surface)"
              />
            ))}
          </svg>
          {points.map(({ commit, x }, i) => (
            <div key={commit.id} className="pc-map-point" style={{ left: x - 103 }}>
              <time>{date(commit.time)}</time>
              <button
                className="pc-map-card"
                aria-current={center === i || undefined}
                onFocus={() => setCenter(i)}
                onClick={() => onCommit(commit.id)}
                title={commit.subject}
              >
                <span className="pc-map-line">
                  <Portrait name={commit.author} size={22} demo={data.demo} />
                  <span className="pc-map-cut">{commit.author}</span>
                  <code>{commit.id.slice(0, 7)}</code>
                </span>
                <strong className="pc-map-cut">{commit.subject}</strong>
                <span className="pc-map-cut">
                  {count(commit.files.length, 'file')} · {count(commit.parents.length, 'parent')}
                </span>
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="pc-map-nav">
        <IconButton
          size="sm"
          icon={<ChevronsLeft />}
          label="Oldest loaded"
          onClick={() => move(0)}
        />
        <IconButton
          size="sm"
          icon={<ChevronLeft />}
          label="Previous commit"
          disabled={center <= 0}
          onClick={() => move(center - 1)}
        />
        <input
          type="range"
          aria-label="Commit position"
          min={0}
          max={last}
          value={Math.min(center, last)}
          disabled={!last}
          onChange={(e) => move(Number(e.target.value))}
        />
        <span>
          {Math.min(center, last) + 1} / {points.length}
        </span>
        <IconButton
          size="sm"
          icon={<ChevronRight />}
          label="Next commit"
          disabled={center >= last}
          onClick={() => move(center + 1)}
        />
        <IconButton
          size="sm"
          icon={<ChevronsRight />}
          label="Latest commit"
          onClick={() => move(last)}
        />
      </div>
    </div>
  )
}

export function Roadmap({ query, onPull, onCommit }: Action & { query: string }) {
  const [mode, setMode] = useState<'releases' | 'commits'>(releases.length ? 'releases' : 'commits')
  const [term, setTerm] = useState('')
  const [compare, setCompare] = useState(false)
  const filters = [query, term]
  return (
    <section className="pc-map" aria-label="Roadmap">
      <header className="pc-map-header">
        <h1>Roadmap</h1>
        <SegmentedControl
          size="sm"
          aria-label="Roadmap history"
          value={mode}
          onChange={(next) => {
            setMode(next)
            setTerm('')
          }}
          options={[
            { value: 'releases', label: 'Releases' },
            { value: 'commits', label: 'Commits' },
          ]}
        />
        {mode === 'releases' && !!releases.length && (
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? 'History' : 'Compare'}
          </Button>
        )}
        <TextField
          size="sm"
          type="search"
          autoComplete="off"
          spellCheck={false}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          clearable
          onClear={() => setTerm('')}
          prefix={<Search size={15} />}
          aria-label="Search history"
          placeholder={mode === 'commits' ? 'Search commits' : 'Search PRs'}
        />
      </header>
      {mode === 'commits' ? (
        <History {...{ filters, onCommit }} />
      ) : releases.length ? (
        compare ? (
          <Comparison {...{ filters, onPull }} />
        ) : (
          <ReleaseHistory {...{ filters, onPull }} />
        )
      ) : (
        <EmptyState
          bare
          tall
          icon={<GitCommitHorizontal />}
          title="No releases imported"
          text="Add release data with --activity activity.json, or switch to Commits to explore Git history."
        />
      )}
    </section>
  )
}
