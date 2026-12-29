import { useMemo, useRef, useState, type ReactNode } from 'react'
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
  LockKeyhole,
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
  ready,
  reviews,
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

function Work(ctx: Context) {
  const { index, mode, query } = ctx
  const [source, setSource] = useState<'pulls' | 'commits'>(
    index.pulls.length ? 'pulls' : 'commits',
  )
  const [filter, setFilter] = useState<'all' | 'open' | 'merged' | 'saved'>('all')
  const board = useRef<HTMLDivElement>(null)
  const [saved, setSaved] = useState(session(ctx.data).bookmarks)
  const isPR = source === 'pulls'
  const card = mode === 'board'
  const filtered = isPR ? index.findPulls(query) : index.findCommits(query)
  const key = (item: Commit | Pull) => ('id' in item ? item.id : '#' + item.number)
  const items = filtered.filter((item) => {
    if (filter === 'saved') return saved.has(key(item))
    if (filter === 'merged') return 'state' in item && item.state === 'merged'
    return filter === 'all' || ('state' in item ? open(item) : item.parents.length > 1)
  })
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
          session(ctx.data).bookmarks = next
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
  const columns = [...lanes].filter(([, stack]) => stack.length)
  const columnTitle = (lane: string) => (isPR ? statuses[lane as Status] : lane)
  const groupKey = source + filter + query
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
                setFilter('all')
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
          {filter === 'saved' && !saved.size ? (
            <EmptyState
              bare
              icon={<Bookmark />}
              title="No bookmarks"
              text="Bookmark an item to find it here."
            />
          ) : (
            <NoMatches reset={filter !== 'all' ? () => setFilter('all') : undefined} />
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
              </section>
            )
          })}
        </div>
      ) : (
        <div key={groupKey} className="pv-list">
          {filter === 'merged' && (
            <p className="pv-note">Newest opened first. Merge dates are unavailable.</p>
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
  const authorNames = p ? index.authors.get(p.number)! : [commit!.author]
  const date = 'time' in item ? item.time : item.openedAt
  const byline = p ? p.branch : commit!.author
  const portraits = authorNames.length ? (
    <span className="pv-portraits" title={'Commit authors · ' + authorNames.join(', ')}>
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
        {p && !card && <StatusBadge state={status(p)} />}
        <span className="pv-stats">
          {p ? (
            <>
              <Checks pull={p} />
              <span>{count(p.commits.length, 'commit')}</span>
            </>
          ) : (
            commit && (
              <>
                <span>{count(commit.files.length, 'file')}</span>
                {!!commit.files.length && (
                  <span className="pv-diff">
                    <span>+{commit.files.reduce((total, f) => total + f.added, 0)}</span>{' '}
                    <span>−{commit.files.reduce((total, f) => total + f.removed, 0)}</span>
                  </span>
                )}
              </>
            )
          )}
        </span>
        {!card && age}
      </button>
      <IconButton
        size="sm"
        className="pv-pin"
        icon={<Bookmark size={15} fill={pinned ? 'currentColor' : 'none'} />}
        label={(pinned ? 'Remove bookmark ' : 'Bookmark ') + id}
        title={pinned ? 'Remove bookmark' : 'Bookmark'}
        pressed={pinned}
        onClick={toggle}
      />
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
  const people = index.people.filter(
    (person) => matches(query, person.name) && matches(search, person.name),
  )
  return (
    <>
      <header className="pv-toolbar">
        <h1>People</h1>
        <span role="status">{count(people.length, 'author')}</span>
        <SearchBox label="Find an author" value={search} set={setSearch} />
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
                        Last commit <Age start={commits[0].time} now={data.created} />
                      </span>
                    </span>
                  </button>
                  <div className="pv-work">
                    <span>{count(commits.length, 'commit')}</span>
                    {!!index.pulls.length && (
                      <span>
                        {count(pulls.length, 'linked PR')} · {pulls.filter(open).length} open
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
        {!people.length && <NoMatches reset={search ? () => setSearch('') : undefined} />}
      </div>
    </>
  )
}

type Bucket = 'inbox' | 'later' | 'done'
const bucketLabels = { inbox: 'Return to inbox', later: 'Review later', done: 'Mark done' }

// Retain private UI choices across navigation in this document. No storage APIs.
type Session = { bookmarks: Set<string>; triage: Map<number, Bucket>; notes: Map<number, string> }
const sessions = new WeakMap<Snapshot, Session>()
function session(data: Snapshot) {
  let current = sessions.get(data)
  if (!current) {
    current = { bookmarks: new Set(), triage: new Map(), notes: new Map() }
    sessions.set(data, current)
  }
  return current
}

function PullSummary({ ctx, pull }: { ctx: Context; pull: Pull }) {
  const commits = pull.commits
    .flatMap((id) => ctx.index.byId.get(id) ?? [])
    .sort((a, b) => b.time - a.time)
  const missing = pull.commits.length - commits.length
  const authors = ctx.index.authors.get(pull.number)!
  return (
    <>
      <div className="pv-line pv-wrap">
        <GitBranch size={15} />
        <span className="pv-full-branch">{pull.branch}</span>
        <span>Opened {new Date(pull.openedAt).toLocaleDateString()}</span>
      </div>
      <div className="pv-tools">
        <div className="pv-line pv-wrap">
          <strong>{reviews[pull.review]}</strong>
          <span>{reviewTime(pull, ctx.data.created)}</span>
        </div>
        <div className="pv-line">
          <strong>Checks</strong>
          <Checks pull={pull} />
        </div>
        {pull.checks.map((check, i) => (
          <div key={i} className="pv-line">
            <span>{check.name}</span>
            <Badge
              tone={
                check.status === 'failed'
                  ? 'danger'
                  : check.status === 'passed'
                    ? 'success'
                    : 'warning'
              }
            >
              {check.status === 'failed'
                ? 'Failed'
                : check.status === 'passed'
                  ? 'Passed'
                  : 'Pending'}
            </Badge>
          </div>
        ))}
      </div>
      <div className="pv-tools">
        <div className="pv-line">
          <strong>
            {pull.commits.length ? count(pull.commits.length, 'commit') : 'No commits linked'}
          </strong>
          <span className="pv-portraits" title={'Commit authors · ' + authors.join(', ')}>
            {authors.slice(0, 5).map((name) => (
              <Portrait key={name} name={name} demo={ctx.data.demo} />
            ))}
            {authors.length > 5 && <span>+{authors.length - 5}</span>}
          </span>
        </div>
        {missing > 0 && <p>{count(missing, 'commit')} outside this snapshot</p>}
        <CommitRows commits={commits} onCommit={ctx.onCommit} />
      </div>
    </>
  )
}

function Reviews(ctx: Context) {
  const { query, index, onPull, data } = ctx
  const preferences = session(data)
  const [triage, setTriage] = useState(preferences.triage)
  const [notes, setNotes] = useState(preferences.notes)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'triage' | 'waits' | 'drafts'>('triage')
  const [scope, setScope] = useState<Bucket | 'all'>(index.pulls.some(open) ? 'inbox' : 'all')
  const [selected, choose] = useState<number>()
  const [detail, setDetail] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const bucket = (p: Pull) => (open(p) ? (triage.get(p.number) ?? 'inbox') : 'done')
  const matchesQuery = new Set(index.findPulls(query))
  const rows = index
    .findPulls(search)
    .filter((p) => matchesQuery.has(p))
    .filter((p) =>
      tab === 'drafts' ? !!notes.get(p.number)?.trim() : scope === 'all' || bucket(p) === scope,
    )
    .sort((a, b) => signal(a).rank - signal(b).rank || a.openedAt - b.openedAt)
  const active = rows.find((p) => p.number === selected) ?? rows[0]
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
    preferences.triage = new Map(triage).set(p.number, target)
    setTriage(preferences.triage)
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
            { value: 'drafts', label: 'Drafts', count: notes.size || undefined },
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
                label="PR, branch or contributor"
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
                (tab === 'drafts' && !notes.size ? (
                  <EmptyState
                    bare
                    icon={<MessageCircleMore />}
                    title="No drafts yet"
                    text="Write a private draft in Triage."
                  />
                ) : (
                  <NoMatches
                    reset={scope !== 'all' || search || tab !== 'triage' ? reset : undefined}
                  />
                ))}
              {rows.map((p) => {
                const info = signal(p)
                const author = index.authors.get(p.number)?.[0]
                return (
                  <button
                    key={p.number}
                    className="pv-review-row"
                    aria-current={active === p || undefined}
                    onClick={() => show(p)}
                  >
                    {author ? (
                      <span title={'Commit author · ' + author}>
                        <Portrait name={author} demo={data.demo} size={27} />
                      </span>
                    ) : (
                      <GitPullRequest />
                    )}
                    <span className="pv-summary">
                      <span className="pv-line">
                        <span className="pv-cut">
                          {data.name} #{p.number}
                        </span>
                        <Age start={p.openedAt} now={data.created} />
                      </span>
                      <strong className="pv-cut" title={p.title}>
                        {p.title}
                      </strong>
                      <span className={info.rank < 2 ? 'pv-failed' : ''}>{info.label}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="pv-review-count">{count(rows.length, 'pull request')}</p>
          </div>
          <div className="pv-review-main" key={active?.number}>
            {active && (
              <article className="pv-content">
                <div className="pv-line">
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
                <PullSummary ctx={ctx} pull={active} />
                <p className="pv-note">
                  Review status comes from imported activity. Individual review requests are
                  unavailable.
                </p>
                <div className="pv-tools">
                  <label htmlFor="pv-draft">
                    <strong>Private review draft</strong>
                  </label>
                  <textarea
                    id="pv-draft"
                    rows={3}
                    maxLength={4000}
                    placeholder="Write a private note…"
                    autoComplete="off"
                    spellCheck={false}
                    value={notes.get(active.number) ?? ''}
                    onChange={(e) => {
                      const next = new Map(notes)
                      if (e.target.value) next.set(active.number, e.target.value)
                      else next.delete(active.number)
                      preferences.notes = next
                      setNotes(next)
                    }}
                  />
                  <span className="pv-privacy">
                    <LockKeyhole size={13} />
                    Only in this tab. Reloading clears drafts and triage.
                  </span>
                </div>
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
    .filter((p) => p.state === 'open' && p.review === 'waiting' && p.reviewedAt == null)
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
  const [tab, setTab] = useState<'open' | 'merged'>(
    index.pulls.some((p) => p.state === 'open') ? 'open' : 'merged',
  )
  const [chosen, choose] = useState<number>()
  const items = pulls
    .filter((p) => p.state === tab)
    .sort((a, b) =>
      tab === 'merged'
        ? b.openedAt - a.openedAt
        : Number(ready(b)) - Number(ready(a)) || a.openedAt - b.openedAt,
    )
  const current = items.find((p) => p.number === chosen) ?? items[0]
  const readyCount = items.filter(ready).length
  return (
    <>
      <header className="pv-toolbar">
        <h1>Merge queue</h1>
        <SegmentedControl
          size="sm"
          aria-label="Merge status"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'open', label: 'Open', count: pulls.filter((p) => p.state === 'open').length },
            {
              value: 'merged',
              label: 'Merged',
              count: pulls.filter((p) => p.state === 'merged').length,
            },
          ]}
        />
      </header>
      <div className="pv-scroll" key={tab + query}>
        <div className="pv-center">
          <div className="pv-line">
            <GitBranch size={15} />
            <span className="pv-full-branch">{data.name}</span>
            {tab === 'open' && <Badge tone="success">{readyCount} ready</Badge>}
            <Badge>{count(items.length, 'PR')}</Badge>
          </div>
          <p className="pv-note">
            Target branch and queue membership are unavailable in this snapshot.{' '}
            {tab === 'open'
              ? 'Ready means approved with all recorded checks passing.'
              : 'Merged PRs are ordered by when they opened.'}
          </p>
          {current ? (
            <>
              <div className="pv-queue">
                <h2>
                  <GitMerge size={16} />
                  {tab === 'open' ? 'Merge readiness' : 'Merged pull requests'}
                </h2>
                <Batch items={items}>
                  {(p) => (
                    <button
                      className="pv-queue-row"
                      key={p.number}
                      aria-pressed={current === p}
                      onClick={() => choose(p.number)}
                    >
                      <span
                        className="pv-dot"
                        data-tone={
                          ready(p)
                            ? 'passed'
                            : tab === 'merged'
                              ? 'merged'
                              : signal(p).rank < 2
                                ? 'failed'
                                : 'pending'
                        }
                      />
                      <span className="pv-cut" title={p.branch}>
                        #{p.number} · {p.branch}
                      </span>
                      <span className="pv-commit-count">{count(p.commits.length, 'commit')}</span>
                      <span className="pv-queue-status">
                        {ready(p) ? 'Ready' : signal(p).label}
                      </span>
                    </button>
                  )}
                </Batch>
              </div>
              <article className="pv-queue-summary" key={current.number}>
                <div className="pv-line">
                  <h2>
                    #{current.number} · {current.title}
                  </h2>
                  <Button size="sm" variant="secondary" onClick={() => onPull(current.number)}>
                    Open PR
                  </Button>
                </div>
                <PullSummary ctx={ctx} pull={current} />
              </article>
            </>
          ) : (
            <EmptyState
              bare
              icon={<GitMerge />}
              title={'No ' + tab + ' pull requests'}
              text={query ? 'Try a different search.' : 'Only imported pull requests appear here.'}
            />
          )}
        </div>
      </div>
    </>
  )
}
