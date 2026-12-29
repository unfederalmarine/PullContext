import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  ChartNoAxesCombined,
  Files,
  GitCommitHorizontal,
  LayoutDashboard,
  Users,
} from 'lucide-react'
import { SlidersHorizontal } from 'lucide-react'
import { initialSelection, type Selection } from './evidence'
import {
  Brief,
  Context,
  Filters,
  MergeFlow,
  periodLabel,
  PullOverview,
  ReviewQueue,
  useAnalysis,
} from './AnalysisPanels'
import { Portrait } from '../Portrait'
import {
  DAY,
  count,
  day,
  folder,
  folderTiles,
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
              strokeWidth={i ? 3 : 2}
              strokeDasharray={i ? '6 8' : undefined}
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
              <svg
                key={key}
                width="8"
                viewBox="0 0 8 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <line
                  x1="4"
                  x2="4"
                  y1={y(b[key])}
                  y2={y(b[key]) + 0.01}
                  stroke={k ? '#965fff' : '#367bff'}
                  strokeLinecap="round"
                  strokeWidth={bins.length === 1 || i === focus ? (k ? 4 : 8) : k ? 2 : 4}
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
        {focus != null && bins[focus]
          ? label(bins[focus])
          : churn && bins.every((b) => b.added === b.removed)
            ? 'Added and removed lines match in every interval.'
            : 'Select a point to inspect commits.'}
      </small>
    </div>
  )
}

type Tile = ReturnType<typeof folderTiles>[number]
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
        {t.color !== 6 && t.name !== t.folders[0] && <span>{t.folders[0]}</span>}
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

function FolderLabels({
  areas,
  labels,
  close,
}: {
  areas: [string, number][]
  labels: ReadonlyMap<string, string>
  close: (next?: Map<string, string>) => void
}) {
  const [source, setSource] = useState(areas[0][0])
  const [name, setName] = useState(labels.get(source) ?? '')
  function save(value: string) {
    const next = new Map(labels)
    if (value) next.set(source, value)
    else next.delete(source)
    close(next)
  }
  return (
    <form
      className="pcx-area-label"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) save(name.trim())
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <small>Labels appear in this map and its file rankings until you leave Analytics.</small>
      <Pick
        label="Folder to label"
        choices={areas.map(([key]) => [key, key])}
        value={source}
        onChange={(key) => {
          setSource(key)
          setName(labels.get(key) ?? '')
        }}
      />
      <input
        autoFocus
        aria-label="Local area name"
        placeholder="Area name"
        maxLength={60}
        className="pcx-select"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="pcx-line">
        <Button size="sm" type="submit" disabled={!name.trim()}>
          Apply label
        </Button>
        <Button size="sm" variant="secondary" type="button" onClick={() => close()}>
          Cancel
        </Button>
        {labels.has(source) && (
          <Button size="sm" variant="ghost" type="button" onClick={() => save('')}>
            Reset
          </Button>
        )}
      </div>
    </form>
  )
}

type Focus = { title: string; test: (c: Commit) => boolean }
const tabs = [
  { value: 'overview', label: 'Overview' },
  { value: 'context', label: 'Context' },
  { value: 'churn', label: 'Code churn' },
  { value: 'flow', label: 'Merge flow' },
  { value: 'map', label: 'Feature map' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'brief', label: 'Brief' },
]
export function Analytics(props: ViewProps) {
  const { data, query, onCommit } = props
  const [selection, choose] = useState(() =>
    initialSelection(
      data.created,
      data.activity?.pulls.some((p) => p.openedAt >= data.created - 6 * DAY) ? '7' : 'all',
    ),
  )
  const [expanded, toggle] = useState(false)
  const [mode, change] = useState('overview')
  const [sort, rank] = useState('lines')
  const [choice, focus] = useState<Focus & { query: string }>()
  const filter = choice?.query === query ? choice : undefined
  const [editing, setEditing] = useState(false)
  const [labels, setLabels] = useState(() => new Map<string, string>())
  const scope = useAnalysis(props, selection)
  const { commits, pulls, dates, all } = scope
  const panels = { ...props, ...scope }
  const update = (fields: Partial<Selection>) => {
    focus(undefined)
    setEditing(false)
    choose({ ...selection, ...fields })
  }
  const tab = (v: string) => {
    focus(undefined)
    setEditing(false)
    change(v)
  }
  const pullView = mode === 'overview' && all.length > 0 && (pulls.length > 0 || !commits.length)
  const sources = pullView ? scope.included : commits
  const stats = useMemo(() => summarize(sources), [sources])
  const { authors, files, areas, added, removed, touches, withPaths, skippedMerges, binaries } =
    stats
  const churn = mode === 'churn' && sort === 'lines'
  const tiles = folderTiles(areas, labels)
  const coverage = [
    withPaths + ' of ' + count(sources.length, 'commit') + ' with file paths',
    count(touches, 'file change'),
    skippedMerges ? count(skippedMerges, 'merge diff') + ' omitted' : '',
    binaries ? count(binaries, 'binary change') + ' without line counts' : '',
    data.excluded ? count(data.excluded, 'branch tip') + ' outside the snapshot' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const drill = filter ? sources.filter(filter.test) : sources
  const show = (f: Focus) => {
    focus({ ...f, query })
    requestAnimationFrame(() => document.getElementById('pcx-commits')?.focus())
  }
  const rankings = (
    <div className="pcx-panel pcx-ranking">
      <div className="pcx-line">
        <strong className="pcx-grow">{churn ? 'Lines changed' : 'File hotspots'}</strong>
        {mode === 'churn' ? (
          <Pick
            label="Rank files by"
            value={sort}
            onChange={rank}
            choices={[
              ['lines', 'Lines changed'],
              ['touches', 'Commits'],
            ]}
          />
        ) : (
          <small>Commits</small>
        )}
      </div>
      <small className="pcx-file-coverage">{coverage}</small>
      <List
        items={churn ? [...files].sort((a, b) => b.added + b.removed - a.added - a.removed) : files}
        limit={mode === 'overview' ? 6 : 12}
        render={(f) => (
          <button
            key={f.path}
            className="pcx-row"
            onClick={() =>
              show({ title: f.path, test: (c) => c.files.some((x) => x.path === f.path) })
            }
          >
            <span className="pcx-grow">
              {f.path}
              {labels.has(folder(f.path)) && <small>{labels.get(folder(f.path))}</small>}
            </span>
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
            <progress max={sources.length} value={n} aria-label="Share of commits" />
            {n}
          </button>
        )}
      />
    </div>
  )
  const map = (
    <div className="pcx-map">
      <div className="pcx-line">
        <LayoutDashboard size={15} />
        <strong className="pcx-grow">
          {pullView ? 'Feature distribution' : 'Changes by folder'}
        </strong>
        <small>{count(touches, 'file change')}</small>
        {!!areas.length && !editing && (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Label area
          </Button>
        )}
      </div>
      {!!areas.length && editing && (
        <FolderLabels
          key={query}
          areas={areas}
          labels={labels}
          close={(next) => {
            if (next) {
              setLabels(next)
              focus(undefined)
            }
            setEditing(false)
          }}
        />
      )}
      <div className="pcx-panel">
        <Treemap
          tiles={tiles}
          pick={(tile) => {
            const included = new Set(tile.folders)
            show({
              title: tile.name,
              test: (c) => c.files.some((f) => included.has(folder(f.path))),
            })
          }}
        />
      </div>
    </div>
  )
  const metrics = (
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
        note={withPaths + ' of ' + count(commits.length, 'commit') + ' with paths'}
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
  )
  const plot = (
    <div className="pcx-panel pcx-plot">
      <div className="pcx-line">
        <strong className="pcx-grow">{mode === 'churn' ? 'Code churn' : 'Commit activity'}</strong>
        <small className={mode === 'churn' ? 'pcx-churn-legend' : undefined}>
          {mode === 'churn' ? (
            <>
              <i /> Added <i /> Removed
            </>
          ) : (
            'UTC'
          )}
        </small>
      </div>
      <h3>{mode === 'churn' ? count(added + removed, 'line') : count(commits.length, 'commit')}</h3>
      <ActivityChart
        commits={commits}
        churn={mode === 'churn'}
        select={(from, to) =>
          show({
            title: day(from) + (from === to ? '' : ' – ' + day(to)),
            test: (c) => c.time >= from && c.time < to + DAY,
          })
        }
      />
    </div>
  )
  const evidence = (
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
  )
  const active = selection.author || selection.state || selection.base
  return (
    <div className="pcx-scroll">
      <div className="pcx-dashboard">
        <div className="pcx-line pcx-heading">
          <h2>Analytics</h2>
          <Badge>
            {data.demo ? 'Sample' : 'Local'} ·{' '}
            {all.length ? count(all.length, 'loaded PR') : count(data.commits.length, 'commit')}
          </Badge>
          <div className="pcx-grow" />
          <div className="pcx-line pcx-range">
            <Button
              size="sm"
              icon={<SlidersHorizontal size={14} />}
              variant="secondary"
              aria-expanded={expanded}
              onClick={() => toggle(!expanded)}
            >
              Filters{active ? ' · On' : ''}
            </Button>
            <Pick
              label="Commit dates"
              choices={[
                ['all', 'All dates'],
                ['7', 'Last 7 days'],
                ['30', 'Last 30 days'],
                ['90', 'Last 90 days'],
                ['custom', 'Custom dates'],
              ]}
              value={selection.period}
              onChange={(period) => update({ period })}
            />
          </div>
        </div>
        {selection.period === 'custom' && (
          <div className="pcx-line pcx-filter">
            <label>
              From
              <input
                type="date"
                value={selection.start}
                onChange={(e) => update({ start: e.target.value })}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                value={selection.end}
                onChange={(e) => update({ end: e.target.value })}
              />
            </label>
            <small>UTC · Both dates included</small>
          </div>
        )}
        {expanded && <Filters data={data} all={all} selection={selection} set={update} />}
        <div className="pcx-line pcx-view-switch">
          <div className="pcx-tabs">
            <SegmentedControl
              aria-label="Analytics views"
              variant="underline"
              value={mode}
              onChange={tab}
              options={tabs}
            />
          </div>
          <div className="pcx-mobile">
            <Pick
              label="Analytics view"
              value={mode}
              choices={tabs.map((t) => [t.value, t.label])}
              onChange={tab}
            />
          </div>
          <small>{dates.invalid ? '' : periodLabel(dates.current) + ' · UTC'}</small>
        </div>
        <div className="pcx-analysis-body" key={JSON.stringify([selection, query, mode])}>
          {dates.invalid ? (
            <div role="alert" className="pcx-panel pcx-content">
              Choose a start date on or before the end date.
            </div>
          ) : mode === 'flow' ? (
            <MergeFlow {...panels} />
          ) : mode === 'reviews' ? (
            <ReviewQueue {...panels} />
          ) : mode === 'brief' ? (
            <Brief {...panels} />
          ) : mode === 'context' ? (
            <Context {...panels} />
          ) : pullView ? (
            <>
              <PullOverview {...panels} map={map} />
              {pulls.length > 0 && (
                <small>
                  Feature distribution counts file changes in linked commits, grouped by folder.{' '}
                  {coverage}
                </small>
              )}
              {sources.length > 0 && (
                <>
                  <div className="pcx-duo">
                    {rankings}
                    {people}
                  </div>
                  {evidence}
                </>
              )}
            </>
          ) : !commits.length ? (
            <Missing query={query} />
          ) : (
            <>
              {metrics}
              {mode === 'map' ? (
                <div className="pcx-duo">
                  {map}
                  {rankings}
                </div>
              ) : (
                <>
                  <div className="pcx-duo">
                    {plot}
                    {map}
                  </div>
                  <div className="pcx-duo">
                    {rankings}
                    {people}
                  </div>
                </>
              )}
              {evidence}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
