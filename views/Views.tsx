import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  CircleDashed,
  CircleDot,
  CircleX,
  Clock3,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Inbox,
  Heart,
  MessageCircleMore,
  Search,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField } from '@/components/ui/text-field'
import { Portrait } from '../Portrait'
import {
  checkLabels,
  checks,
  elapsed,
  indexSnapshot,
  matches,
  open,
  reviewTime,
  signal,
  states,
  status,
  statuses,
  type Commit,
  type Pull,
  type Snapshot,
  type Status,
} from './model'
import { useBookmarks } from '../workspace/bookmarks'
import {
  PriorityButton,
  BookmarkButton,
  ReviewTools,
  useReviews,
  editReview,
  type Bucket,
} from './ReviewTools'
import { PullBrief } from './PullBrief'
import { Presets } from './Presets'
import { blockers, lastActivity, latestMerge, linkedCommits, fileCounts } from './pulls'
import './views.css'

const titles = {
  board: 'Board',
  list: 'List',
  people: 'People',
  reviews: 'Reviews',
  queue: 'Merge queue',
}
type Props = {
  mode: keyof typeof titles
  data: Snapshot
  query: string
  onCommit: (id: string) => void
  onPull: (number: number) => void
  onFile: (path: string) => void
  onQuery: (query: string) => void
}
type Context = Props & { index: ReturnType<typeof indexSnapshot> }

const icons = {
  review: GitPullRequest,
  changes: MessageCircleMore,
  approved: Check,
  draft: GitPullRequestDraft,
  merged: GitMerge,
  closed: GitPullRequestClosed,
}
const tones = {
  review: 'info',
  changes: 'warning',
  approved: 'success',
  draft: 'neutral',
  merged: 'purple',
  closed: 'danger',
} as const

function StatusBadge({ state }: { state: Status }) {
  const Icon = icons[state]
  return (
    <Badge size="md" tone={tones[state]} icon={<Icon size={14} />}>
      {statuses[state]}
    </Badge>
  )
}

function Checks({ pull }: { pull: Pull }) {
  const result = checks(pull)
  const Icon = { passed: Check, failed: CircleX, pending: CircleDot, none: CircleDashed }[result]
  return (
    <span className={'pv-check pv-' + result} title={checkLabels[result]}>
      <Icon size={15} strokeWidth={2.4} />
      {checkLabels[result]}
    </span>
  )
}

function Age({ start, now }: { start: number; now: number }) {
  const date = new Date(start)
  const ago = now - start
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {ago < 0 ? date.toLocaleDateString() : ago < 60000 ? 'now' : elapsed(ago).split(' ')[0]}
    </time>
  )
}

function count(n: number, label: string) {
  return n.toLocaleString() + ' ' + label + (n === 1 ? '' : 's')
}

function Batch<T>({
  items,
  children,
  amount = 40,
}: {
  items: T[]
  children: (item: T) => ReactNode
  amount?: number
}) {
  const [size, setSize] = useState(amount)
  return (
    <>
      {items.slice(0, size).map(children)}
      {items.length > size && (
        <Button
          variant="secondary"
          size="sm"
          className="pv-more"
          onClick={() => setSize(size + amount)}
        >
          Show {Math.min(amount, items.length - size)} more
        </Button>
      )}
    </>
  )
}

function NoPulls() {
  return (
    <div className="pv-empty">
      <EmptyState
        bare
        icon={<GitPullRequest />}
        title="No pull requests in this snapshot"
        text={
          <>
            Git history doesn’t include reviews or checks. Add a pull request export with{' '}
            <code>--activity activity.json</code> when you create the report.
          </>
        }
      />
    </div>
  )
}

function NoMatches({ reset }: { reset?: () => void }) {
  return (
    <EmptyState
      bare
      icon={<Inbox />}
      title="No matches"
      text="Try a different search or filter."
      action={
        reset && (
          <Button variant="secondary" size="sm" onClick={reset}>
            Clear filters
          </Button>
        )
      }
    />
  )
}

function SearchBox({
  value,
  set,
  label,
}: {
  value: string
  set: (v: string) => void
  label: string
}) {
  return (
    <TextField
      size="sm"
      type="search"
      autoComplete="off"
      spellCheck={false}
      value={value}
      onChange={(e) => set(e.target.value)}
      clearable
      onClear={() => set('')}
      prefix={<Search size={15} />}
      aria-label={label}
      placeholder={label}
    />
  )
}

export function Views(props: Props) {
  const index = useMemo(() => indexSnapshot(props.data), [props.data])
  const ctx = { ...props, index }
  const { mode } = props
  const needsPulls = mode === 'reviews' || mode === 'queue'
  return (
    <section className="pv-views" aria-label={titles[mode]}>
      {needsPulls && !index.pulls.length ? (
        <>
          <header className="pv-toolbar">
            <h1>{titles[mode]}</h1>
          </header>
          <NoPulls />
        </>
      ) : mode === 'people' ? (
        <Directory {...ctx} />
      ) : mode === 'reviews' ? (
        <Reviews {...ctx} />
      ) : mode === 'queue' ? (
        <Queue {...ctx} />
      ) : (
        <Work {...ctx} />
      )}
    </section>
  )
}

let commitBookmarks = new Set<string>()
function Work(ctx: Context) {
  const { index, mode, query } = ctx
  const [source, setSource] = useState<'pulls' | 'commits'>(
    index.pulls.length ? 'pulls' : 'commits',
  )
  const [filter, setFilter] = useState<'all' | 'open' | 'merged' | 'saved'>('all')
  const board = useRef<HTMLDivElement>(null)
  const [saved, setSaved] = useState(commitBookmarks)
  const bookmarked = useBookmarks()
  const [showEmpty, setShowEmpty] = useState(false)
  const [member, chooseMember] = useState('')
  const [label, chooseLabel] = useState('')
  const labels = [...new Set(index.pulls.flatMap((p) => p.labels ?? []))].sort()
  const reset = () => {
    setFilter('all')
    chooseMember('')
    chooseLabel('')
  }
  const isPR = source === 'pulls'
  const card = mode === 'board'
  const filtered = isPR ? index.findPulls(query) : index.findCommits(query)
  const key = (item: Commit | Pull) => ('id' in item ? item.id : '#' + item.number)
  const items = filtered.filter((item) => {
    if (
      member &&
      ('state' in item
        ? item.author !== member &&
          !item.reviewers?.includes(member) &&
          item.mergedBy !== member &&
          !index.authors.get(item.number)?.includes(member)
        : item.author !== member)
    )
      return false
    if (label && 'state' in item && !item.labels?.includes(label)) return false
    if (filter === 'saved')
      return 'state' in item ? bookmarked.includes(item.number) : saved.has(item.id)
    if (filter === 'merged') return 'state' in item && item.state === 'merged'
    return filter === 'all' || ('state' in item ? open(item) : item.parents.length > 1)
  })
  if (isPR)
    (items as Pull[]).sort(
      filter === 'merged' ? latestMerge : (a, b) => lastActivity(b) - lastActivity(a),
    )
  function render(item: Commit | Pull) {
    const id = key(item)
    const pinned = saved.has(id)
    return (
      <WorkItem
        {...{ ctx, card, item, pinned }}
        key={id}
        toggle={() => {
          const next = new Set(saved)
          if (pinned) next.delete(id)
          else next.add(id)
          commitBookmarks = next
          setSaved(next)
        }}
      />
    )
  }
  const lanes = new Map<string, (Commit | Pull)[]>()
  if (card) {
    if (isPR) for (const state of states) lanes.set(state, [])
    for (const item of items) {
      const lane =
        'state' in item
          ? status(item)
          : new Date(item.time).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      if (!lanes.has(lane)) lanes.set(lane, [])
      lanes.get(lane)!.push(item)
    }
  }
  const populated = [...lanes].filter(([, stack]) => stack.length)
  const empty = [...lanes].filter(
    ([lane, stack]) =>
      !stack.length &&
      filter !== 'merged' &&
      (filter !== 'open' || (lane !== 'closed' && lane !== 'merged')),
  )
  const columns = showEmpty ? populated.concat(empty) : populated
  const columnTitle = (lane: string) => (isPR ? statuses[lane as Status] : lane)
  const groupKey = JSON.stringify([source, filter, query, member, label])
  return (
    <>
      <header className="pv-toolbar">
        <h1>{titles[mode]}</h1>
        {index.pulls.length ? (
          <label className="pv-select">
            <select
              aria-label="Show activity"
              value={source}
              onChange={(e) => {
                setSource(e.target.value === 'commits' ? 'commits' : 'pulls')
                reset()
              }}
            >
              <option value="pulls">Pull requests</option>
              <option value="commits">Commits</option>
            </select>
            <ChevronDown size={14} />
          </label>
        ) : (
          <span>Git commits</span>
        )}
        <Badge tone="info">{items.length}</Badge>
        <Presets
          current={{ source, filter, member, label, query }}
          apply={(preset) => {
            setSource(preset.source)
            setFilter(preset.filter)
            chooseMember(preset.member)
            chooseLabel(preset.label)
            ctx.onQuery(preset.query)
          }}
        />
        {index.people.length > 1 && (
          <label className="pv-select">
            <select
              aria-label="Filter by person"
              value={member}
              onChange={(e) => chooseMember(e.target.value)}
            >
              <option value="">All people</option>
              {index.people
                .filter((person) => isPR || person.commits.length)
                .map((person) => (
                  <option key={person.name} value={person.name}>
                    {person.name}
                  </option>
                ))}
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        {isPR && labels.length > 0 && (
          <label className="pv-select">
            <select
              aria-label="Filter by label"
              value={label}
              onChange={(e) => chooseLabel(e.target.value)}
            >
              <option value="">All labels</option>
              {labels.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        {columns.length > 1 && (
          <label className="pv-select">
            <select
              aria-label="Jump to column"
              value=""
              onChange={(e) => {
                board.current?.children[Number(e.target.value)]?.scrollIntoView({
                  block: 'start',
                  inline: 'start',
                })
              }}
            >
              <option value="" disabled>
                Jump to column
              </option>
              {columns.map(([lane, stack], i) => (
                <option key={lane} value={i}>
                  {columnTitle(lane)} · {stack.length}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        {empty.length > 0 && items.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={showEmpty}
            onClick={() => setShowEmpty(!showEmpty)}
          >
            {showEmpty ? 'Hide empty columns' : 'Show ' + count(empty.length, 'empty column')}
          </Button>
        )}
        <SegmentedControl
          size="sm"
          aria-label="Filter work"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'open', label: isPR ? 'Open' : 'Merges' },
            ...(isPR ? [{ value: 'merged' as const, label: 'Merged' }] : []),
            { value: 'saved', label: 'Saved', icon: <Bookmark size={13} /> },
          ]}
        />
      </header>
      {!items.length ? (
        <div className="pv-empty">
          {filter === 'saved' && !(isPR ? bookmarked.length : saved.size) ? (
            <EmptyState
              bare
              icon={<Bookmark />}
              title="No bookmarks"
              text="Bookmark an item to find it here."
            />
          ) : (
            <NoMatches reset={filter !== 'all' || member || label ? reset : undefined} />
          )}
        </div>
      ) : card ? (
        <div key={groupKey} className="pv-board" ref={board}>
          {columns.map(([lane, stack]) => {
            const state = lane as Status
            const Icon = isPR ? icons[state] : GitCommitHorizontal
            const title = columnTitle(lane)
            return (
              <section key={lane} className="pv-column" aria-label={title}>
                <h3 data-state={isPR ? state : undefined}>
                  <Icon size={15} />
                  {title}
                  <Badge tone={isPR ? tones[state] : 'neutral'}>{stack.length}</Badge>
                </h3>
                <Batch items={stack}>{render}</Batch>
                {!stack.length && <p className="pv-vacant">No pull requests</p>}
              </section>
            )
          })}
        </div>
      ) : (
        <div key={groupKey} className="pv-list">
          {filter === 'merged' && items.some((p) => 'state' in p && p.mergedAt == null) && (
            <p className="pv-note">PRs without a merge date appear last, by opening date.</p>
          )}
          <Batch items={items}>{render}</Batch>
        </div>
      )}
    </>
  )
}

function WorkItem({
  item,
  ctx,
  card,
  pinned,
  toggle,
}: {
  item: Commit | Pull
  ctx: Context
  card: boolean
  pinned: boolean
  toggle: () => void
}) {
  const { data, onCommit, onPull, index } = ctx
  const commit = 'id' in item ? item : null
  const p = 'number' in item ? item : null
  const title = 'title' in item ? item.title : item.subject
  const id = 'id' in item ? item.id.slice(0, 7) : '#' + item.number
  const authorNames = p ? (p.author ? [p.author] : index.authors.get(p.number)!) : [commit!.author]
  const changes = useMemo(
    () => fileCounts(p ? linkedCommits(p, index.byId) : [commit!]),
    [item, index],
  )
  const diff =
    changes.text > 0 ? (
      <span className="pv-diff" title="Lines in linked commits">
        <span>+{changes.added}</span> <span>−{changes.removed}</span>
      </span>
    ) : null
  const date = 'time' in item ? item.time : (item.mergedAt ?? lastActivity(item))
  const byline = p ? (p.author ?? p.branch) : commit!.author
  const portraits = authorNames.length ? (
    <span
      className="pv-portraits"
      title={(p?.author ? 'PR author · ' : 'Commit authors · ') + authorNames.join(', ')}
    >
      {authorNames.slice(0, card ? 3 : 1).map((name) => (
        <Portrait key={name} name={name} size={card ? 24 : 33} demo={data.demo} />
      ))}
    </span>
  ) : (
    <GitBranch size={18} />
  )
  const age = <Age start={date} now={data.created} />
  return (
    <div className={card ? 'pv-card' : 'pv-entry'}>
      <button
        className="pv-details"
        onClick={() => (p ? onPull(p.number) : onCommit(commit!.id))}
        aria-label={id + ' · ' + title + (p ? ', ' + statuses[status(p)] : '')}
      >
        {card ? (
          <span className="pv-meta">
            <span className="pv-cut">
              {data.name} {id}
            </span>
            {age}
          </span>
        ) : (
          portraits
        )}
        <span className="pv-summary">
          <span className="pv-title">{title}</span>
          <span className="pv-byline">
            {card && portraits}
            <span className="pv-cut" title={byline}>
              {byline}
            </span>
            {!card && <span>· {id}</span>}
          </span>
        </span>
        {p && card && (
          <span className="pv-labels">
            <span className="pv-cut" title={p.branch}>
              {p.branch}
              {p.targetBranch && ' → ' + p.targetBranch}
            </span>
            {p.labels?.map((name, i) => (
              <span className="pb-label" key={i}>
                {name}
              </span>
            ))}
          </span>
        )}
        {p && !card && <StatusBadge state={status(p)} />}
        <span className="pv-stats">
          {p ? (
            <>
              <Checks pull={p} />
              {diff ?? <span>{count(p.commits.length, 'commit')}</span>}
              {!!p.reviewers?.length && (
                <span className="pv-portraits" title={'Reviewers · ' + p.reviewers.join(', ')}>
                  {p.reviewers.slice(0, 3).map((name) => (
                    <Portrait key={name} name={name} demo={data.demo} size={21} />
                  ))}
                  {p.reviewers.length > 3 && <span>+{p.reviewers.length - 3}</span>}
                </span>
              )}
            </>
          ) : (
            commit && (
              <>
                <span>{changes.merges ? 'Merge commit' : count(commit.files.length, 'file')}</span>
                {diff}
              </>
            )
          )}
        </span>
        {!card && age}
      </button>
      {p ? (
        <BookmarkButton number={p.number} />
      ) : (
        <IconButton
          size="sm"
          className="pv-pin"
          icon={<Bookmark size={15} fill={pinned ? 'currentColor' : 'none'} />}
          label={(pinned ? 'Remove bookmark ' : 'Bookmark ') + id}
          title={pinned ? 'Remove bookmark' : 'Bookmark'}
          pressed={pinned}
          onClick={toggle}
        />
      )}
    </div>
  )
}

function CommitRows({ commits, onCommit }: { commits: Commit[]; onCommit: Props['onCommit'] }) {
  return (
    <div className="pv-commits">
      <Batch items={commits} amount={8}>
        {(commit) => (
          <button
            key={commit.id}
            className="pv-commit"
            onClick={() => onCommit(commit.id)}
            title={commit.subject}
          >
            <GitCommitHorizontal size={15} />
            <span className="pv-cut">{commit.subject}</span>
            <code>{commit.id.slice(0, 7)}</code>
          </button>
        )}
      </Batch>
    </div>
  )
}

function Directory({ query, data, index, onCommit, onPull }: Context) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState('')
  const [role, setRole] = useState('all')
  const people = index.people.filter(
    (person) =>
      matches(query, person.name) &&
      matches(search, person.name) &&
      (role === 'all' ||
        (role === 'open' ? person.authored.some(open) : person.reviewing.some(open))),
  )
  return (
    <>
      <header className="pv-toolbar">
        <h1>People</h1>
        <span role="status">{count(people.length, 'contributor')}</span>
        {index.pulls.some((p) => p.author || p.reviewers?.length) && (
          <label className="pv-select">
            <select
              aria-label="Filter by role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="all">All roles</option>
              <option value="open">Open PR authors</option>
              <option value="review">Open PR reviewers</option>
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        <SearchBox label="Find a contributor" value={search} set={setSearch} />
      </header>
      <div className="pv-directory">
        <Batch items={people} key={search + query}>
          {(member) => {
            const { name, commits, pulls } = member
            const showing = expanded === name
            const toggle = () => setExpanded(showing ? '' : name)
            return (
              <section className="pv-member" key={name}>
                <div className="pv-member-row">
                  <button className="pv-person" onClick={toggle} aria-expanded={showing}>
                    <Portrait name={name} size={36} demo={data.demo} />
                    <span className="pv-summary">
                      <span className="pv-title pv-cut" title={name}>
                        {name}
                      </span>
                      <span>
                        {commits.length ? (
                          <>
                            Last commit <Age start={commits[0].time} now={data.created} />
                          </>
                        ) : (
                          'Imported activity'
                        )}
                      </span>
                    </span>
                  </button>
                  <div className="pv-work">
                    <span>{count(commits.length, 'commit')}</span>
                    {pulls.length > 0 && (
                      <span>
                        {pulls.some((p) => p.author || p.reviewers?.length) ? (
                          <>
                            Author on {member.authored.filter(open).length} open · Reviewer on{' '}
                            {member.reviewing.filter(open).length}
                          </>
                        ) : (
                          count(pulls.length, 'linked PR')
                        )}
                      </span>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-expanded={showing}
                    aria-label={(showing ? 'Hide activity for ' : 'View activity for ') + name}
                    onClick={toggle}
                    iconRight={showing ? <ChevronDown size={14} /> : <ArrowRight size={14} />}
                  >
                    {showing ? 'Hide' : 'Activity'}
                  </Button>
                </div>
                {showing && (
                  <div className="pv-member-activity">
                    <Batch items={pulls} amount={6}>
                      {(p) => (
                        <button
                          key={p.number}
                          className="pv-linked"
                          onClick={() => onPull(p.number)}
                        >
                          <GitPullRequest size={15} />#{p.number}
                          <span className="pv-cut">{p.title}</span>
                          <small>
                            {[
                              p.author === name && 'Author',
                              p.reviewers?.includes(name) && 'Reviewer',
                              p.mergedBy === name && 'Merged',
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Contributor'}
                          </small>
                        </button>
                      )}
                    </Batch>
                    <CommitRows {...{ commits, onCommit }} />
                  </div>
                )}
              </section>
            )
          }}
        </Batch>
        {!people.length && (
          <NoMatches
            reset={
              search || role !== 'all'
                ? () => {
                    setSearch('')
                    setRole('all')
                  }
                : undefined
            }
          />
        )}
      </div>
    </>
  )
}

const bucketLabels = { inbox: 'Return to inbox', later: 'Review later', done: 'Mark done' }

function PullSummary({ ctx, pull }: { ctx: Context; pull: Pull }) {
  const commits = linkedCommits(pull, ctx.index.byId)
  return (
    <>
      <PullBrief pull={pull} onPull={ctx.onPull} onFile={ctx.onFile} />
      <div className="pv-tools">
        <strong>
          {pull.commits.length ? count(pull.commits.length, 'linked commit') : 'No commits linked'}
        </strong>
        <CommitRows commits={commits} onCommit={ctx.onCommit} />
      </div>
    </>
  )
}

function Reviews(ctx: Context) {
  const { query, index, onPull, data } = ctx
  const records = useReviews()
  const draftCount = Array.from(records.values()).filter((item) => item.handoff.trim()).length
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'triage' | 'waits' | 'drafts'>('triage')
  const [scope, setScope] = useState<Bucket | 'all'>(index.pulls.some(open) ? 'inbox' : 'all')
  const [selected, choose] = useState<number>()
  const [detail, setDetail] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const bucket = (p: Pull) => (open(p) ? (records.get(p.number)?.bucket ?? 'inbox') : 'done')
  const matchesQuery = new Set(index.findPulls(query))
  const candidates = new Set(index.findPulls(search))
  const rows = index.pulls
    .filter((p) => candidates.has(p) || matches(search, ...(records.get(p.number)?.tags ?? [])))
    .filter((p) => matchesQuery.has(p))
    .filter((p) =>
      tab === 'drafts'
        ? !!records.get(p.number)?.handoff.trim() || (selected === p.number && detail)
        : scope === 'all' || bucket(p) === scope,
    )
    .sort(
      (a, b) =>
        Number(!!records.get(b.number)?.priority) - Number(!!records.get(a.number)?.priority) ||
        (tab === 'drafts'
          ? (records.get(a.number)?.confidence ?? 0) - (records.get(b.number)?.confidence ?? 0)
          : 0) ||
        signal(a).rank - signal(b).rank ||
        a.openedAt - b.openedAt,
    )
  const active = rows.find((p) => p.number === selected) ?? rows[0]
  // Keep the current editor stable when priority or confidence changes reorder the queue.
  useEffect(() => {
    if (active && selected !== active.number) choose(active.number)
  }, [active, selected])
  const show = (p: Pull) => {
    choose(p.number)
    setDetail(true)
    requestAnimationFrame(() => backRef.current?.focus())
  }
  const back = () => {
    setDetail(false)
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus(),
    )
  }
  function move(p: Pull, target: Bucket) {
    editReview(p.number, { bucket: target })
    if (scope !== 'all') back()
  }
  const reset = () => {
    setScope('all')
    setSearch('')
    setTab('triage')
    setDetail(false)
  }
  return (
    <>
      <header className="pv-toolbar">
        <h1>Reviews</h1>
        <SegmentedControl
          size="sm"
          aria-label="Review workspace"
          value={tab}
          onChange={(value) => {
            setTab(value)
            setDetail(false)
            setSearch('')
          }}
          options={[
            { value: 'triage', label: 'Triage' },
            { value: 'waits', label: 'Review waits' },
            { value: 'drafts', label: 'Draft review', count: draftCount || undefined },
          ]}
        />
      </header>
      {tab === 'waits' ? (
        <ReviewWaits
          pulls={[...matchesQuery]}
          now={data.created}
          onSelect={(p) => {
            reset()
            show(p)
          }}
        />
      ) : (
        <div
          className={'pv-panels' + (detail && active ? ' pv-show-detail' : '')}
          onKeyDown={(e) => {
            if (detail && e.key === 'Escape' && backRef.current?.offsetWidth) back()
          }}
        >
          <div ref={listRef} className="pv-inbox">
            <div className="pv-filters">
              <SearchBox
                label="PR, author, branch or tag"
                value={search}
                set={(value) => {
                  setSearch(value)
                  setDetail(false)
                }}
              />
              {tab === 'triage' && (
                <SegmentedControl
                  fullWidth
                  size="sm"
                  aria-label="Review queue"
                  value={scope}
                  onChange={(value) => {
                    setScope(value)
                    setDetail(false)
                  }}
                  options={[
                    { value: 'inbox', label: 'Inbox' },
                    { value: 'later', label: 'Later' },
                    { value: 'done', label: 'Done' },
                    { value: 'all', label: 'All' },
                  ]}
                />
              )}
            </div>
            <div className="pv-review-list" key={scope + search + query + tab}>
              {!rows.length &&
                (tab === 'drafts' && !draftCount ? (
                  <EmptyState
                    bare
                    icon={<MessageCircleMore />}
                    title="No drafts yet"
                    text="Open a PR and choose Handoff to write a private draft."
                  />
                ) : (
                  <NoMatches
                    reset={scope !== 'all' || search || tab !== 'triage' ? reset : undefined}
                  />
                ))}
              {rows.map((p) => {
                const info = signal(p)
                const author = p.author ?? index.authors.get(p.number)?.[0]
                const record = records.get(p.number)
                return (
                  <button
                    key={p.number}
                    className="pv-review-row"
                    aria-current={active === p || undefined}
                    onClick={() => show(p)}
                  >
                    {author ? (
                      <span title={(p.author ? 'PR author · ' : 'Commit author · ') + author}>
                        <Portrait name={author} demo={data.demo} size={27} />
                      </span>
                    ) : (
                      <GitPullRequest />
                    )}
                    <span className="pv-summary">
                      <span className="pv-line">
                        <span className="pv-cut">
                          {p.author ?? data.name} #{p.number}
                        </span>
                        {record?.priority && (
                          <Heart aria-label="Priority" size={13} fill="currentColor" />
                        )}
                        <Age start={lastActivity(p)} now={data.created} />
                      </span>
                      <strong className="pv-cut" title={p.title}>
                        {p.title}
                      </strong>
                      <span className={info.rank < 2 ? 'pv-failed' : ''}>
                        {info.label}
                        {record?.notes.trim() && ' · Note'}
                        {record?.handoff.trim() && ' · Draft'}
                        {tab === 'drafts' &&
                          !!record?.confidence &&
                          ' · ' + record.confidence + '/5'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="pv-review-count">{count(rows.length, 'pull request')}</p>
          </div>
          <div className="pv-review-main" key={tab + active?.number}>
            {active && (
              <article className="pv-content">
                <div className="pv-line pv-wrap pv-review-actions">
                  <button
                    className="pv-back"
                    aria-label="Back to review queue"
                    ref={backRef}
                    onClick={back}
                  >
                    <ArrowLeft />
                  </button>
                  <StatusBadge state={status(active)} />
                  <span className="pv-cut">#{active.number}</span>
                  <PriorityButton number={active.number} />
                  <BookmarkButton number={active.number} />
                  <Button
                    size="sm"
                    variant="secondary"
                    iconRight={<ArrowRight size={14} />}
                    onClick={() => onPull(active.number)}
                  >
                    Details
                  </Button>
                </div>
                <h2>{active.title}</h2>
                {open(active) && tab === 'triage' && (
                  <div className="pv-actions">
                    {(['inbox', 'later', 'done'] as const)
                      .filter((target) => target !== bucket(active))
                      .map((target) => (
                        <Button
                          key={target}
                          variant="secondary"
                          size="sm"
                          onClick={() => move(active, target)}
                        >
                          {bucketLabels[target]}
                        </Button>
                      ))}
                  </div>
                )}
                <ReviewTools pull={active} draft={tab === 'drafts'}>
                  <PullSummary ctx={ctx} pull={active} />
                </ReviewTools>
              </article>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function ReviewWaits({
  pulls,
  now,
  onSelect,
}: {
  pulls: Pull[]
  now: number
  onSelect: (pull: Pull) => void
}) {
  const [showDrafts, setShowDrafts] = useState(false)
  const drafts = pulls.filter((p) => p.state === 'draft')
  const pending = pulls
    .filter(
      (p) =>
        p.state === 'open' && p.review === 'waiting' && p.reviewedAt == null && p.openedAt <= now,
    )
    .sort((a, b) => a.openedAt - b.openedAt)
  const measured = pulls
    .filter((p) => p.state !== 'draft' && p.reviewedAt != null)
    .sort((a, b) => b.reviewedAt! - b.openedAt - (a.reviewedAt! - a.openedAt))
  const avg =
    measured.length &&
    measured.reduce((n, p) => n + p.reviewedAt! - p.openedAt, 0) / measured.length
  return (
    <div className="pv-scroll">
      <div className="pv-center">
        <div className="pv-line pv-wrap">
          <strong>Average time to first review</strong>
          <span>
            {measured.length ? elapsed(avg) + ' · ' + count(measured.length, 'PR') : 'Unavailable'}
          </span>
        </div>
        <p className="pv-note">
          Waits start when a PR opens. {drafts.length}{' '}
          {drafts.length === 1 ? 'draft PR is' : 'draft PRs are'} excluded.
        </p>
        {drafts.length > 0 && (
          <section className="pv-waits pv-drafts">
            <Button
              size="sm"
              variant="secondary"
              aria-expanded={showDrafts}
              onClick={() => setShowDrafts(!showDrafts)}
            >
              {showDrafts ? 'Hide draft PRs' : 'View draft PRs'}
            </Button>
            {showDrafts && (
              <Batch items={drafts}>
                {(p) => (
                  <button className="pv-wait" key={p.number} onClick={() => onSelect(p)}>
                    <GitPullRequestDraft size={15} />
                    <span className="pv-cut">
                      #{p.number} · {p.title}
                    </span>
                    <span>Open brief</span>
                  </button>
                )}
              </Batch>
            )}
          </section>
        )}
        {(
          [
            ['Waiting for a first review', pending],
            ['First review recorded', measured],
          ] as const
        ).map(([label, list]) => (
          <section key={label} className="pv-waits">
            <h2>
              {label}
              <Badge>{list.length}</Badge>
            </h2>
            <Batch items={list}>
              {(p) => (
                <button key={p.number} className="pv-wait" onClick={() => onSelect(p)}>
                  <Clock3 size={15} />
                  <span className="pv-cut">
                    #{p.number} · {p.title}
                  </span>
                  <span>{reviewTime(p, now)}</span>
                </button>
              )}
            </Batch>
          </section>
        ))}
        {measured.length + pending.length + drafts.length < pulls.length && (
          <p className="pv-note">PRs without review timing are excluded.</p>
        )}
      </div>
    </div>
  )
}

function Queue(ctx: Context) {
  const { index, data, query, onPull } = ctx
  const pulls = index.findPulls(query)
  const [tab, setTab] = useState<'open' | 'queued' | 'merged'>(
    index.pulls.some(open) ? 'open' : 'merged',
  )
  const [target, setTarget] = useState<string>()
  const [chosen, choose] = useState<number>()
  const targets = [...new Set(index.pulls.map((p) => p.targetBranch ?? ''))].sort()
  const filtered = pulls.filter((p) => target === undefined || (p.targetBranch ?? '') === target)
  const groups = {
    open: filtered.filter(open),
    queued: filtered.filter((p) => p.state === 'open' && p.queuedAt != null),
    merged: filtered.filter((p) => p.state === 'merged'),
  }
  const items = groups[tab].map((p) => ({ p, reasons: blockers(p, index.byNumber) }))
  items.sort(({ p: a, reasons: x }, { p: b, reasons: y }) => {
    if (tab === 'merged') return latestMerge(a, b)
    if (tab === 'queued') return a.queuedAt! - b.queuedAt!
    return Number(!!x.length) - Number(!!y.length) || a.openedAt - b.openedAt
  })
  const current = items.find(({ p }) => p.number === chosen) ?? items[0]
  const readyCount = items.filter(({ reasons }) => !reasons.length).length
  return (
    <>
      <header className="pv-toolbar">
        <h1>Merge queue</h1>
        {targets.some(Boolean) && (
          <label className="pv-select">
            <select
              aria-label="Queue target"
              value={target === undefined ? '' : String(targets.indexOf(target))}
              onChange={(e) => {
                setTarget(e.target.value === '' ? undefined : targets[Number(e.target.value)])
                choose(undefined)
              }}
            >
              <option value="">All targets</option>
              {targets.map((name, i) => (
                <option key={name} value={i}>
                  {name || 'Unknown target'}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        <SegmentedControl
          size="sm"
          aria-label="Merge status"
          value={tab}
          onChange={(value) => {
            setTab(value)
            choose(undefined)
          }}
          options={[
            { value: 'open', label: 'Open', count: groups.open.length },
            { value: 'queued', label: 'Queued', count: groups.queued.length },
            { value: 'merged', label: 'Merged', count: groups.merged.length },
          ]}
        />
      </header>
      <div className="pv-scroll" key={JSON.stringify([tab, query, target])}>
        <div className="pv-center">
          <div className="pv-line pv-wrap">
            <GitBranch size={15} />
            <strong className="pv-full-branch">
              {data.name}
              {target && ' → ' + target}
            </strong>
            {tab !== 'merged' && <Badge tone="success">{readyCount} ready</Badge>}
            <Badge>{count(items.length, 'PR')}</Badge>
          </div>
          <p className="pv-note">
            {tab === 'merged' ? (
              'Newest merges first. PRs without merge dates appear last.'
            ) : (
              <>
                Target branch and queue membership come from imported activity.{' '}
                {tab === 'queued'
                  ? 'Sorted by queue entry time. GitHub queue positions are unavailable.'
                  : 'Ready means approved, with all recorded checks passing and listed dependencies merged.'}
              </>
            )}
          </p>
          {current ? (
            <>
              <div className="pv-queue">
                <h2>
                  <GitMerge size={16} />
                  {tab === 'open'
                    ? 'Merge readiness'
                    : tab === 'queued'
                      ? 'Recorded queue entries'
                      : 'Merged pull requests'}
                </h2>
                <Batch items={items}>
                  {({ p, reasons }) => (
                    <button
                      className="pv-queue-row"
                      key={p.number}
                      aria-pressed={current.p === p}
                      onClick={() => choose(p.number)}
                    >
                      <span
                        className="pv-dot"
                        data-tone={
                          tab === 'merged'
                            ? 'merged'
                            : !reasons.length
                              ? 'passed'
                              : signal(p).rank < 2
                                ? 'failed'
                                : 'pending'
                        }
                      />
                      <span className="pv-summary">
                        <strong className="pv-cut" title={p.title}>
                          #{p.number} · {p.title}
                        </strong>
                        <span className="pv-cut" title={p.branch}>
                          {p.branch}
                          {p.targetBranch && ' → ' + p.targetBranch}
                        </span>
                      </span>
                      <span className="pv-commit-count">
                        {tab === 'queued'
                          ? elapsed(data.created - p.queuedAt!) + ' in queue'
                          : count(p.commits.length, 'commit')}
                      </span>
                      <span className="pv-queue-status">
                        {tab === 'merged' ? (
                          p.mergedAt != null ? (
                            <Age start={p.mergedAt} now={data.created} />
                          ) : (
                            'Date unknown'
                          )
                        ) : !reasons.length ? (
                          'Ready'
                        ) : signal(p).rank === 4 ? (
                          'Dependency'
                        ) : (
                          signal(p).label
                        )}
                      </span>
                    </button>
                  )}
                </Batch>
              </div>
              <article className="pv-queue-summary" key={current.p.number}>
                <div className="pv-line pv-wrap">
                  <h2>
                    #{current.p.number} · {current.p.title}
                  </h2>
                  <Button size="sm" variant="secondary" onClick={() => onPull(current.p.number)}>
                    Open PR
                  </Button>
                </div>
                {!!current.reasons.length && (
                  <div className="pv-blockers">
                    <strong>Needs attention</strong>
                    {current.reasons.map((reason, i) => (
                      <span key={i}>{reason}</span>
                    ))}
                  </div>
                )}
                <PullSummary ctx={ctx} pull={current.p} />
              </article>
            </>
          ) : (
            <EmptyState
              bare
              icon={<GitMerge />}
              title={'No ' + tab + ' pull requests'}
              text={
                query || target !== undefined
                  ? 'Try a different filter.'
                  : tab === 'queued'
                    ? 'Only open pull requests with a queue entry time appear here.'
                    : 'Only imported pull requests appear here.'
              }
            />
          )}
        </div>
      </div>
    </>
  )
}
