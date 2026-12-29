import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ChartNoAxesCombined, Files, GitCommitHorizontal, LayoutDashboard, Users } from 'lucide-react'
import { Portrait } from '../Portrait'
import {
  DAY,
  count,
  day,
  folder,
  matchesCommit,
  series,
  summarize,
  type ViewProps,
  type Commit,
} from './model'
import { CommitList, List, Metric, Missing, Pick } from './shared'

function ActivityChart({
  commits,
  churn,
  select,
}: {
  commits: Commit[]
  churn: boolean
  select: (from: number, to: number) => void
}) {
  const bins = series(commits)
  const peak = Math.max(1, ...bins.map((b) => (churn ? Math.max(b.added, b.removed) : b.commits)))
  const x = (i: number) => (100 * (i + 0.5)) / bins.length
  const y = (v: number) => 94 - (88 * v) / peak
  const [focus, setFocus] = useState<number>()
  const chart = churn ? (['added', 'removed'] as const) : (['commits'] as const)
  const label = (b: (typeof bins)[number]) =>
    (b.from === b.to ? day(b.from) : day(b.from) + ' – ' + day(b.to)) +
    ' · ' +
    (churn ? '+' + b.added + ' −' + b.removed : count(b.commits, 'commit'))
  return (
    <div className="pcx-chart">
      <div className="pcx-graph">
        <div className="pcx-ticks">
          <small>{peak.toLocaleString()}</small>
          <small>0</small>
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[6, 50, 94].map((v) => (
            <line
              key={v}
              x1="0"
              x2="100"
              y1={v}
              y2={v}
              stroke="var(--line)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {chart.map((key, i) => (
            <polyline
              key={key}
              fill="none"
              vectorEffect="non-scaling-stroke"
              stroke={i ? '#965fff' : '#367bff'}
              strokeWidth="2"
              points={bins.map((b, j) => x(j) + ',' + y(b[key])).join(' ')}
            />
          ))}
        </svg>
        {bins.map((b, i) => (
          <button
            type="button"
            key={b.from}
            title={label(b)}
            aria-label={label(b)}
            disabled={!b.commits}
            onFocus={() => setFocus(i)}
            onPointerEnter={() => setFocus(i)}
            onPointerLeave={() => setFocus(undefined)}
            onBlur={() => setFocus(undefined)}
            onClick={() => select(b.from, b.to)}
          >
            {chart.map((key, k) => (
              <svg key={key} width="8" viewBox="0 0 8 100" preserveAspectRatio="none" aria-hidden="true">
                <line
                  x1="4"
                  x2="4"
                  y1={y(b[key])}
                  y2={y(b[key]) + 0.01}
                  stroke={k ? '#965fff' : '#367bff'}
                  strokeLinecap="round"
                  strokeWidth={bins.length === 1 || i === focus ? 7 : 3}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ))}
          </button>
        ))}
      </div>
      <div className="pcx-axis">
        <small>{day(bins[0].from)}</small>
        {bins.length > 1 && <small>{day(bins[bins.length - 1].to)}</small>}
      </div>
      <small>
        {focus != null && bins[focus] ? label(bins[focus]) : 'Select a point to inspect commits.'}
      </small>
    </div>
  )
}

type Tile = { name: string; amount: number; color: number }
function Treemap({
  tiles,
  pick,
  depth = 0,
}: {
  tiles: Tile[]
  pick: (tile: Tile) => void
  depth?: number
}) {
  if (!tiles.length) return <small>No files recorded.</small>
  const total = tiles.reduce((n, t) => n + t.amount, 0)
  if (tiles.length === 1) {
    const t = tiles[0]
    return (
      <button
        className={'pcx-tile pcx-color-' + t.color}
        title={t.name + ' · ' + count(t.amount, 'change')}
        onClick={() => pick(t)}
      >
        <strong>{t.name}</strong>
        <span>{t.amount}</span>
      </button>
    )
  }
  let cut = 1
  let first = tiles[0].amount
  while (
    cut < tiles.length - 1 &&
    Math.abs(first + tiles[cut].amount - total / 2) < Math.abs(first - total / 2)
  )
    first += tiles[cut++].amount
  return (
    <div className={'pcx-pair' + (depth % 2 ? ' pcx-vertical' : '')}>
      {[tiles.slice(0, cut), tiles.slice(cut)].map((group, i) => (
        <div key={i} style={{ flexGrow: i ? total - first : first }}>
          <Treemap tiles={group} pick={pick} depth={depth + 1} />
        </div>
      ))}
    </div>
  )
}

type Focus = { title: string; test: (c: Commit) => boolean }
export function Analytics({ data, query, onCommit }: ViewProps) {
  const [range, setRange] = useState('all')
  const [mode, change] = useState<'overview' | 'churn' | 'files' | 'authors'>('overview')
  const [filter, focus] = useState<Focus>()
  const commits = useMemo(
    () =>
      data.commits.filter(
        (c) =>
          (range === 'all' ||
            (c.time >= data.created - DAY * Number(range) && c.time <= data.created)) &&
          matchesCommit(query, c),
      ),
    [data, query, range],
  )
  const stats = useMemo(() => summarize(commits), [commits])
  const { authors, files, areas, added, removed, touches } = stats
  const churn = mode === 'churn'
  const tiles = areas.slice(0, 6).map(([name, amount], i) => ({ name, amount, color: i }))
  if (areas.length > 6)
    tiles.push({ name: 'Other folders', amount: areas.slice(6).reduce((n, t) => n + t[1], 0), color: 6 })
  const drill = filter ? commits.filter(filter.test) : commits
  const show = (f: Focus) => {
    focus(f)
    requestAnimationFrame(() => document.getElementById('pcx-commits')?.focus())
  }
  const rankings = (
    <div className="pcx-panel pcx-ranking">
      <div className="pcx-line">
        <strong className="pcx-grow">{churn ? 'Lines changed' : 'File hotspots'}</strong>
        <small>{churn ? 'Added / removed' : 'Commits'}</small>
      </div>
      <List
        items={churn ? [...files].sort((a, b) => b.added + b.removed - a.added - a.removed) : files}
        limit={mode === 'overview' ? 6 : 12}
        render={(f) => (
          <button
            key={f.path}
            className="pcx-row"
            onClick={() => show({ title: f.path, test: (c) => c.files.some((x) => x.path === f.path) })}
          >
            <span className="pcx-grow">{f.path}</span>
            {churn ? (
              <span>
                <span className="pcx-added">+{f.added}</span>{' '}
                <span className="pcx-removed">−{f.removed}</span>
              </span>
            ) : (
              <>
                <progress max={files[0].touches} value={f.touches} aria-label="Relative activity" />
                <span>{f.touches}</span>
              </>
            )}
          </button>
        )}
      />
    </div>
  )
  const people = (
    <div className="pcx-panel pcx-ranking">
      <div className="pcx-line">
        <strong className="pcx-grow">Contributors</strong>
        <small>Commits</small>
      </div>
      <List
        items={authors}
        limit={mode === 'overview' ? 6 : 12}
        render={([name, n]) => (
          <button
            key={name}
            className="pcx-row"
            onClick={() => show({ title: name, test: (c) => c.author === name })}
          >
            <Portrait name={name} size={24} demo={data.demo} />
            <span className="pcx-grow">{name}</span>
            <progress max={commits.length} value={n} aria-label="Share of commits" />
            {n}
          </button>
        )}
      />
    </div>
  )
  return (
    <div className="pcx-scroll">
      <div className="pcx-dashboard">
        <div className="pcx-line pcx-heading">
          <h2>Analytics</h2>
          <Badge>
            {data.demo ? 'Sample' : 'Local'} · {count(commits.length, 'commit')}
          </Badge>
          <div className="pcx-grow" />
          <Pick
            label="Commit dates"
            choices={[
              ['all', 'All dates'],
              ['7', 'Last 7 days'],
              ['30', 'Last 30 days'],
              ['90', 'Last 90 days'],
            ]}
            value={range}
            onChange={(v) => {
              focus(undefined)
              setRange(v)
            }}
          />
        </div>
        <div className="pcx-tabs">
          <SegmentedControl
            aria-label="Analytics view"
            variant="underline"
            value={mode}
            onChange={(v) => {
              focus(undefined)
              change(v)
            }}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'churn', label: 'Code churn' },
              { value: 'files', label: 'Files' },
              { value: 'authors', label: 'Contributors' },
            ]}
          />
        </div>
        {!commits.length ? (
          <Missing query={query} />
        ) : (
          <>
            <div className="pcx-stats">
              <Metric
                icon={<GitCommitHorizontal size={16} />}
                title="Commits"
                value={commits.length}
                note={count(authors.length, 'author')}
              />
              <Metric
                icon={<Files size={16} />}
                title="Changed files"
                value={files.length.toLocaleString()}
                note={count(touches, 'file change')}
              />
              <Metric
                icon={<ChartNoAxesCombined size={16} />}
                title="Lines changed"
                value={(added + removed).toLocaleString()}
                note={'+' + added.toLocaleString() + '  −' + removed.toLocaleString()}
              />
              <Metric
                icon={<Users size={16} />}
                title="Contributors"
                value={authors.length}
                note="By display name"
              />
            </div>
            {(mode === 'overview' || churn) && (
              <div className="pcx-duo">
                <div className="pcx-panel pcx-plot">
                  <div className="pcx-line">
                    <strong className="pcx-grow">{churn ? 'Code churn' : 'Commit activity'}</strong>
                    <small>{churn ? 'Added · Removed' : 'UTC'}</small>
                  </div>
                  <h3>{churn ? count(added + removed, 'line') : count(commits.length, 'commit')}</h3>
                  <ActivityChart
                    commits={commits}
                    churn={churn}
                    select={(from, to) =>
                      show({
                        title: day(from) + (from === to ? '' : ' – ' + day(to)),
                        test: (c) => c.time >= from && c.time < to + DAY,
                      })
                    }
                  />
                </div>
                <div className="pcx-map">
                  <div className="pcx-line">
                    <LayoutDashboard size={15} />
                    <strong className="pcx-grow">Changes by folder</strong>
                    <small>{count(touches, 'change')}</small>
                  </div>
                  <div className="pcx-panel">
                    <Treemap
                      tiles={tiles}
                      pick={(tile) =>
                        show({
                          title: tile.name,
                          test: (c) =>
                            c.files.some((f) =>
                              tile.color === 6
                                ? !tiles.slice(0, 6).some((t) => t.name === folder(f.path))
                                : folder(f.path) === tile.name,
                            ),
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )}
            <div className={mode === 'overview' ? 'pcx-duo' : ''}>
              {mode !== 'authors' && rankings}
              {(mode === 'overview' || mode === 'authors') && people}
            </div>
            <section id="pcx-commits" className="pcx-panel pcx-ranking" tabIndex={-1}>
              <div className="pcx-line">
                <strong className="pcx-grow">{filter?.title ?? 'Commits'}</strong>
                <small>{count(drill.length, 'commit')}</small>
                {filter && (
                  <Button size="sm" variant="secondary" onClick={() => focus(undefined)}>
                    Clear filter
                  </Button>
                )}
              </div>
              <CommitList items={drill} data={data} onCommit={onCommit} />
            </section>
          </>
        )}
      </div>
    </div>
  )
}
