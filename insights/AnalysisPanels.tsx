import { useMemo, useRef, useState } from 'react'
import { CheckCheck, Clock3, GitMerge, GitPullRequest } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  count,
  day,
  DAY,
  duration,
  folder,
  matches,
  matchesCommit,
  matchesPull,
  stamp,
  status,
  type Commit,
  type Pull,
  type ViewProps,
} from './model'
import {
  distinct,
  findPulls,
  grouped,
  inWindow,
  inside,
  linkedCommits,
  periods,
  pullSeries,
  pullStats,
  type Dates,
  type Selection,
} from './evidence'
import { CommitList, List, Metric, Missing, Pick, Status } from './shared'
import './analysis.css'

export function useAnalysis({ data, query }: ViewProps, selection: Selection) {
  return useMemo(() => {
    const dates = periods(data.created, selection)
    const all = data.activity?.pulls ?? []
    const { author, state, base } = selection
    const matchingIds = new Set(
      query ? data.commits.filter((c) => matchesCommit(query, c)).map((c) => c.id) : [],
    )
    const filtered = all.filter(
      (p) =>
        (!state || state === p.state) &&
        (!base || base === p.targetBranch) &&
        (!author || author === p.author) &&
        (matchesPull(query, p) ||
          p.commits.some((id) => matchingIds.has(id)) ||
          matches(
            query,
            p.author ?? '',
            p.targetBranch ?? '',
            p.mergedBy ?? '',
            ...(p.reviewers ?? []),
            ...(p.labels ?? []),
          )),
    )
    const pulls = filtered.filter((p) => inWindow(p, dates.current))
    const previous = dates.previous ? filtered.filter((p) => inWindow(p, dates.previous)) : []
    const included = linkedCommits(data.commits, pulls)
    const commitOnly = data.commits.filter(
      (c) =>
        (!author || c.author === author) &&
        inside(dates.current, c.time) &&
        matchesCommit(query, c),
    )
    const commits = state || base || (query && !commitOnly.length) ? included : commitOnly
    return { all, dates, pulls, previous, commits, included }
  }, [data, query, selection])
}

type Scope = ReturnType<typeof useAnalysis>
type Props = Scope & ViewProps
export const periodLabel = (d?: Dates) => (d ? day(d.from) + ' – ' + day(d.until - 1) : 'All dates')

export function Filters({
  data,
  all,
  selection,
  set,
}: Pick<Props, 'all' | 'data'> & {
  selection: Selection
  set: (change: Partial<Selection>) => void
}) {
  const values = (key: 'author' | 'base', label: string, choices: string[]) => (
    <label>
      {label}
      <Pick
        label={label}
        value={selection[key]}
        onChange={(v) => set({ [key]: v })}
        choices={[['', 'All'], ...choices.map((v): [string, string] => [v, v])]}
      />
    </label>
  )
  return (
    <div className="pcx-panel pcx-filter">
      {values(
        'author',
        'Author',
        distinct([...all.map((p) => p.author), ...data.commits.map((c) => c.author)]),
      )}
      {all.length > 0 && (
        <>
          {values('base', 'Target branch', distinct(all.map((p) => p.targetBranch)))}
          <label>
            PR status
            <Pick
              label="PR status"
              value={selection.state}
              onChange={(state) => set({ state })}
              choices={[
                ['', 'All'],
                ['open', 'Open'],
                ['draft', 'Draft'],
                ['merged', 'Merged'],
                ['closed', 'Closed'],
              ]}
            />
          </label>
        </>
      )}
      <Button
        size="sm"
        variant="secondary"
        onClick={() => set({ author: '', state: '', base: '', period: 'all' })}
      >
        Clear filters
      </Button>
      {all.length > 0 && (
        <small>
          PRs count once if opened or merged in the selected dates. Reviews and checks reflect the
          snapshot. Status and target filters show linked commits, including earlier work.
        </small>
      )}
    </div>
  )
}

export function PullRows({
  items,
  onPull,
  title,
  created,
}: {
  items: Pull[]
  onPull: ViewProps['onPull']
  title: string
  created?: number
}) {
  return (
    <section className="pcx-panel pcx-ranking">
      <div className="pcx-line">
        <strong className="pcx-grow">{title}</strong>
        <small>{count(items.length, 'PR')}</small>
      </div>
      <List
        items={items}
        limit={6}
        empty="No matching pull requests."
        render={(p) => (
          <button key={p.number} className="pcx-row" onClick={() => onPull(p.number)}>
            {p.state === 'merged' ? <GitMerge size={15} /> : <GitPullRequest size={15} />}
            <span className="pcx-grow">
              <strong>
                #{p.number} {p.title}
              </strong>
              <small>
                {p.author ?? p.branch} · {p.state} ·{' '}
                {p.review === 'waiting'
                  ? 'Awaiting review'
                  : p.review === 'changes'
                    ? 'Changes requested'
                    : 'Approved'}
              </small>
              {created != null && (
                <small>
                  {p.reviewedAt != null
                    ? 'First review in ' + duration(p.reviewedAt - p.openedAt)
                    : p.state === 'open' && p.review === 'waiting' && created >= p.openedAt
                      ? 'Open for ' + duration(created - p.openedAt)
                      : 'Review time unavailable'}
                </small>
              )}
            </span>
            <Status value={status(p.checks)} />
          </button>
        )}
      />
    </section>
  )
}

function PullChart({
  pulls,
  dates,
  pick,
}: {
  pulls: Pull[]
  dates?: Dates
  pick: (period: Dates) => void
}) {
  const bins = pullSeries(pulls, dates)
  const high = Math.max(1, ...bins.flatMap((b) => [b.opened, b.merged]))
  const [focus, set] = useState<number>()
  const x = (i: number) => (100 * (i + 0.5)) / bins.length
  const y = (n: number) => 94 - (88 * n) / high
  const label = (b: (typeof bins)[number]) =>
    (b.until - b.from === DAY ? day(b.from) : periodLabel(b)) +
    ' · ' +
    b.opened +
    ' opened · ' +
    b.merged +
    ' merged'
  return (
    <div className="pcx-panel pcx-plot">
      <div className="pcx-line">
        <strong className="pcx-grow">PR activity</strong>
        <small className="pcx-churn-legend">
          <i /> Opened <i /> Merged
        </small>
      </div>
      <h3>{count(pulls.length, 'distinct PR')}</h3>
      <div className="pcx-chart">
        <div className="pcx-graph">
          <div className="pcx-ticks">
            <small>{high}</small>
            <small>0</small>
          </div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[6, 50, 94].map((v) => (
              <line
                key={v}
                x1={0}
                x2={100}
                y1={v}
                y2={v}
                stroke="var(--line)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {(['opened', 'merged'] as const).map((key, n) => (
              <polyline
                key={key}
                fill="none"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                stroke={n ? '#965fff' : '#367bff'}
                strokeDasharray={n ? '5 5' : undefined}
                points={bins.map((b, i) => x(i) + ',' + y(b[key])).join(' ')}
              />
            ))}
          </svg>
          {bins.map((b, i) => (
            <button
              key={b.from}
              type="button"
              title={label(b)}
              aria-label={label(b)}
              onMouseEnter={() => set(i)}
              onMouseLeave={() => set(undefined)}
              onFocus={() => set(i)}
              onBlur={() => set(undefined)}
              disabled={!b.opened && !b.merged}
              onClick={() => pick(b)}
            >
              {(['opened', 'merged'] as const).map((key, j) => (
                <svg
                  key={key}
                  width="9"
                  viewBox="0 0 9 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <line
                    x1="4.5"
                    x2="4.5"
                    y1={y(b[key])}
                    y2={y(b[key]) + 0.01}
                    strokeLinecap="round"
                    stroke={j ? '#965fff' : '#367bff'}
                    strokeWidth={(focus === i || bins.length === 1 ? 8 : 5) - j * 2}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              ))}
            </button>
          ))}
        </div>
        <div className="pcx-axis">
          <small>{day(bins[0].from)}</small>
          {bins.length > 1 && <small>{day(bins.at(-1)!.until - 1)}</small>}
        </div>
        <small>
          {focus != null && bins[focus]
            ? label(bins[focus])
            : 'Select a point to inspect pull requests.'}
        </small>
      </div>
    </div>
  )
}

export function PullOverview(props: Props & { map: React.ReactNode }) {
  const { data, all, dates, pulls, previous, onPull, map } = props
  const now = pullStats(pulls, data.created, dates.current)
  const past = pullStats(previous, data.created, dates.previous)
  const [point, select] = useState<Dates>()
  const target = useRef<HTMLDivElement>(null)
  const inspect = () => requestAnimationFrame(() => target.current?.focus())
  const reviewers = grouped(now.waiting, (p) => p.reviewers ?? [])
  const [reviewer, filter] = useState('')
  const [prior, compare] = useState(false)
  const unknown = all.filter((p) => p.state === 'merged' && p.mergedAt == null).length
  if (!pulls.length) return <Missing />
  return (
    <>
      <div className="pcx-stats">
        <Metric
          title="Opened"
          value={now.opened.length}
          note={count(distinct(now.opened.map((p) => p.author)).length, 'known author')}
          icon={<GitPullRequest size={16} />}
        />
        <Metric
          title="Merged"
          value={now.merged.length}
          note={
            now.mergeTime == null
              ? 'Merge time unavailable'
              : duration(now.mergeTime) + ' median to merge'
          }
          icon={<GitMerge size={16} />}
        />
        <Metric
          title="Median open age"
          value={duration(now.age)}
          note={now.open.length + ' still open'}
          icon={<Clock3 size={16} />}
        />
        <Metric
          title="Review requests"
          value={now.waiting.length}
          note={count(reviewers.length, 'listed reviewer')}
          icon={<CheckCheck size={16} />}
        />
      </div>
      {unknown > 0 && (
        <small>
          {count(unknown, 'merged PR')} in the import without a merge date. The chart only counts
          dated merges.
        </small>
      )}
      <div className="pcx-duo">
        <PullChart
          pulls={pulls}
          dates={dates.current}
          pick={(d) => {
            inspect()
            select(d)
            filter('')
            compare(false)
          }}
        />
        {map}
      </div>
      <div className="pcx-duo">
        <section className="pcx-panel pcx-ranking">
          <div className="pcx-line">
            <strong className="pcx-grow">Previous → selected</strong>
            {dates.previous && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  inspect()
                  compare(!prior)
                  filter('')
                  select(undefined)
                }}
              >
                {prior ? 'Show selected' : 'Inspect previous'}
              </Button>
            )}
          </div>
          {dates.previous ? (
            <>
              <small className="pcx-file-coverage">
                {periodLabel(dates.previous)} · Imported records only
              </small>
              {[
                ['Opened', past.opened.length, now.opened.length],
                ['Merged', past.merged.length, now.merged.length],
                [
                  'With failed checks',
                  previous.filter((p) => status(p.checks) === 'failed').length,
                  pulls.filter((p) => status(p.checks) === 'failed').length,
                ],
              ].map(([label, a, b]) => (
                <div key={label} className="pcx-row">
                  <span className="pcx-grow">{label}</span>
                  {a} → {b}
                </div>
              ))}
            </>
          ) : (
            <small className="pcx-file-coverage">
              Choose a date range to compare the preceding period.
            </small>
          )}
        </section>
        <section className="pcx-panel pcx-ranking">
          <div className="pcx-line">
            <strong>Review concentration</strong>
          </div>
          <small className="pcx-file-coverage">
            {count(now.waiting.length, 'open PR')} awaiting review. A PR can list several reviewers.
          </small>
          <List
            items={reviewers}
            limit={4}
            empty="No reviewers listed for pending requests."
            render={([name, items]) => (
              <button
                className="pcx-row"
                key={name}
                aria-pressed={name === reviewer}
                onClick={() => {
                  inspect()
                  filter(name === reviewer ? '' : name)
                  compare(false)
                  select(undefined)
                }}
              >
                <span className="pcx-grow">{name}</span>
                <progress max={now.waiting.length} value={items.length} />
                {items.length}
              </button>
            )}
          />
        </section>
      </div>
      <div ref={target} tabIndex={-1} className="pcx-evidence-target">
        {(point || reviewer) && (
          <div className="pcx-line">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                select(undefined)
                filter('')
              }}
            >
              Clear selection
            </Button>
          </div>
        )}
        <PullRows
          items={
            prior
              ? previous
              : reviewer
                ? now.waiting.filter((p) => p.reviewers?.includes(reviewer))
                : point
                  ? pulls.filter((p) => inWindow(p, point))
                  : pulls
          }
          title={
            prior ? 'Previous period' : reviewer || (point ? periodLabel(point) : 'Pull requests')
          }
          onPull={onPull}
        />
      </div>
    </>
  )
}

export function Context({ commits, pulls, included, data, onCommit, onPull }: Props) {
  const [lens, set] = useState('context')
  const [area, pickArea] = useState('')
  const [file, pickFile] = useState('')
  const [who, pickWho] = useState('')
  const patterns = lens !== 'context'
  const source =
    lens === 'failures'
      ? linkedCommits(
          included,
          pulls.filter((p) => status(p.checks) === 'failed'),
        )
      : commits
  const areas = grouped(source, (c) => c.files.map((f) => folder(f.path)))
  const scoped = area ? (areas.find(([key]) => key === area)?.[1] ?? []) : source
  const files = grouped(scoped, (c) =>
    c.files.filter((f) => !area || folder(f.path) === area).map((f) => f.path),
  ).filter(([, items]) => !patterns || items.length > 1)
  const paths = file ? (files.find(([key]) => key === file)?.[1] ?? []) : scoped
  const authors = grouped(paths, (c) => [c.author])
  const selected = who ? paths.filter((c) => c.author === who) : paths
  const reset = () => {
    pickArea('')
    pickFile('')
    pickWho('')
  }
  function column(
    title: string,
    items: [string, Commit[]][],
    value: string,
    pick: (v: string) => void,
  ) {
    return (
      <section className="pcx-panel pcx-ranking">
        <div className="pcx-line">
          <strong>{title}</strong>
          <small>{items.length}</small>
        </div>
        <List
          items={items}
          limit={6}
          empty="No matching paths."
          render={([key, list]) => (
            <button
              className="pcx-row"
              key={key}
              aria-pressed={value === key}
              onClick={() => pick(value === key ? '' : key)}
            >
              <span className="pcx-grow">{key}</span>
              <progress max={items[0][1].length} value={list.length} />
              {list.length}
            </button>
          )}
        />
      </section>
    )
  }
  return (
    <>
      <div className="pcx-line">
        <Pick
          label="Context view"
          choices={[
            ['context', 'Context'],
            ['patterns', 'Patterns'],
            ['failures', 'Failures'],
          ]}
          value={lens}
          onChange={(v) => {
            set(v)
            reset()
          }}
        />
        <small className="pcx-grow">
          {lens === 'failures'
            ? 'Repeated paths in commits linked to failed PR checks. The check applies to the whole PR.'
            : patterns
              ? 'Files changed in at least two commits. Choose a file to see its authors.'
              : 'Follow a folder to its files and authors. Counts show distinct commits.'}
        </small>
        <Button size="sm" variant="secondary" onClick={reset}>
          Reset
        </Button>
      </div>
      {lens === 'failures' && !data.activity?.pulls.length ? (
        <Missing feed="pull requests" />
      ) : !files.length && patterns ? (
        <div className="pcx-panel pcx-content">No repeated paths in this selection.</div>
      ) : (
        <>
          <div className="pcx-trail">
            {column('Areas', areas, area, (v) => {
              pickArea(v)
              pickFile('')
              pickWho('')
            })}
            {column('Files', files, file, (v) => {
              pickFile(v)
              pickWho('')
            })}
            {column('Authors', authors, who, pickWho)}
          </div>
          <div className="pcx-duo">
            <section className="pcx-panel pcx-ranking">
              <div className="pcx-line">
                <strong>Matching commits</strong>
              </div>
              <CommitList items={selected} data={data} onCommit={onCommit} />
            </section>
            <PullRows
              title="Linked pull requests"
              items={findPulls(pulls, selected)}
              onPull={onPull}
            />
          </div>
        </>
      )}
    </>
  )
}

export function MergeFlow({ pulls, all, data, onPull }: Props) {
  const [stage, pick] = useState('all')
  if (!all.length) return <Missing feed="pull requests" />
  const find = (id: number) => data.activity?.releases.filter((r) => r.prs.includes(id)) ?? []
  const rows = pulls
    .map((p) => ({ p, releases: find(p.number) }))
    .filter(
      ({ p, releases }) =>
        stage === 'all' ||
        (stage === 'unlinked'
          ? !releases.length
          : stage === 'open'
            ? p.state === 'open'
            : releases.some((r) => r.stage === stage)),
    )
  return (
    <>
      <div className="pcx-line">
        <Pick
          label="Merge stage"
          value={stage}
          choices={[
            ['all', 'All PRs'],
            ['open', 'Open'],
            ['staging', 'Staging'],
            ['production', 'Production'],
            ['unlinked', 'No linked release'],
          ]}
          onChange={pick}
        />
        <small className="pcx-grow">
          Release links come from imported PR numbers. They don’t confirm deployment.
        </small>
      </div>
      <div className="pcx-panel">
        <List
          items={rows}
          render={({ p, releases }) => (
            <div className="pcx-content" key={p.number}>
              <button className="pcx-row" onClick={() => onPull(p.number)}>
                <GitMerge size={16} />
                <span className="pcx-grow">
                  <strong>
                    #{p.number} {p.title}
                  </strong>
                  <small>
                    {p.branch} → {p.targetBranch ?? 'Target unavailable'} · {p.state}
                    {p.mergedBy ? ' by ' + p.mergedBy : ''}
                    {p.mergedAt != null ? ' · ' + stamp(p.mergedAt) : ''}
                  </small>
                </span>
                <Status value={status(p.checks)} />
              </button>
              <div className="pcx-duo">
                {['staging', 'production'].map((key) => (
                  <div key={key} className="pcx-lane">
                    <strong>{key === 'staging' ? 'Staging' : 'Production'}</strong>
                    {releases.some((r) => r.stage === key) ? (
                      releases
                        .filter((r) => r.stage === key)
                        .map((r, i) => (
                          <div className="pcx-line" key={i}>
                            {r.name} · {r.time != null ? day(r.time) : 'Date unknown'}
                            <Status value={status(r.checks)} />
                          </div>
                        ))
                    ) : (
                      <small>No release linked</small>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        />
      </div>
    </>
  )
}

export function ReviewQueue({ data, pulls, all, onPull }: Props) {
  const [state, pick] = useState('all')
  const [reviewer, select] = useState('')
  if (!all.length) return <Missing feed="pull requests" />
  const rows = pulls
    .filter(
      (p) =>
        (state === 'all' || p.review === state) && (!reviewer || p.reviewers?.includes(reviewer)),
    )
    .sort((a, b) => a.openedAt - b.openedAt)
  return (
    <>
      <div className="pcx-line">
        <Pick
          label="Review state"
          choices={[
            ['all', 'All decisions'],
            ['waiting', 'Awaiting review'],
            ['changes', 'Changes requested'],
            ['approved', 'Approved'],
          ]}
          value={state}
          onChange={pick}
        />
        <Pick
          label="Reviewer"
          choices={[
            ['', 'All reviewers'],
            ...distinct(pulls.flatMap((p) => p.reviewers ?? [])).map((v): [string, string] => [
              v,
              v,
            ]),
          ]}
          value={reviewer}
          onChange={select}
        />
        <small>Oldest first · Open age starts when the PR was created.</small>
      </div>
      <PullRows items={rows} title="Review queue" created={data.created} onPull={onPull} />
    </>
  )
}

export function Brief({ data, pulls, commits, dates, onCommit, onPull }: Props) {
  const pending = pulls.filter((p) => p.state === 'open' && p.review === 'waiting')
  const failures = pulls.filter((p) => status(p.checks) === 'failed')
  const lines = [
    data.name + ' · ' + periodLabel(dates.current),
    count(commits.length, 'commit') +
      ' · ' +
      count(pulls.length, 'PR') +
      ' · ' +
      pending.length +
      ' awaiting review · ' +
      failures.length +
      ' with failed checks',
    ...pulls.map(
      (p) => '#' + p.number + ' ' + p.title + ' · ' + p.state + ' · ' + status(p.checks),
    ),
    ...commits.map((c) => c.id.slice(0, 8) + ' ' + c.subject),
  ]
  return (
    <>
      <section className="pcx-panel pcx-content">
        <div className="pcx-line">
          <strong className="pcx-grow">Team activity</strong>
          <small>{stamp(data.created)}</small>
        </div>
        <textarea
          className="pcx-summary"
          aria-label="Team activity brief"
          value={lines.join('\n')}
          readOnly
          rows={8}
          onFocus={(e) => e.target.select()}
        />
        <small>Select the brief to copy it. Review names and commit titles before sharing.</small>
      </section>
      {pulls.length > 0 && <PullRows items={pulls} title="Pull requests" onPull={onPull} />}
      <section className="pcx-panel pcx-ranking">
        <div className="pcx-line">
          <strong>Commit evidence</strong>
        </div>
        <CommitList items={commits} data={data} onCommit={onCommit} />
      </section>
    </>
  )
}
