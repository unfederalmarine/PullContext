import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Activity,
  CalendarDays,
  Users,
  BookOpen,
  Workflow,
  ShieldCheck,
  Network,
  ChartNoAxesCombined,
  ListTree,
  Printer,
  SlidersHorizontal,
  ClipboardCheck,
  FileChartColumn,
  Files,
  GitPullRequest,
  Search,
} from 'lucide-react'
import { CommitList, List, Missing, Pick, Status } from './shared'
import { RunSetup } from './Agents'
import { distinct, linkedCommits } from './evidence'
import { AdditionalReport } from './AdditionalReport'
import './reports-local.css'
import {
  count,
  DAY,
  duration,
  matches,
  matchesCommit,
  matchesPull,
  matchingRuns,
  stamp,
  status,
  wait,
  type Pull,
  type ViewProps,
} from './model'

const pages = [
  {
    group: 'Delivery',
    name: 'Daily brief',
    icon: FileChartColumn,
    hint: 'Catch up on the 24 hours before this snapshot.',
  },
  {
    group: 'Delivery',
    name: 'Release gates',
    icon: GitPullRequest,
    hint: 'Review recorded checks by release. Passing checks alone cannot confirm a deployment.',
  },
  {
    group: 'Delivery',
    name: 'File overlap',
    icon: Files,
    hint: 'Find paths touched by multiple open or draft pull requests.',
  },
  {
    group: 'Delivery',
    name: 'Calendar',
    icon: CalendarDays,
    hint: 'Inspect a day of commits, pull requests, reviews and releases in UTC.',
  },
  {
    group: 'Team',
    name: 'Assignments',
    icon: Users,
    hint: 'Follow open work from an author to the requested reviewers.',
  },
  {
    group: 'Team',
    name: 'Review packet',
    icon: ClipboardCheck,
    hint: 'Review decisions and checks for open pull requests, drafts first.',
  },
  {
    group: 'Team',
    name: 'Research',
    icon: BookOpen,
    hint: 'Choose commits and pull requests to build a brief with references.',
  },
  {
    group: 'Agents',
    name: 'Run explorer',
    icon: Activity,
    hint: 'Inspect the recorded steps for each agent run.',
  },
  {
    group: 'Agents',
    name: 'Replay',
    icon: Workflow,
    hint: 'Step through a recorded run and prepare a follow-up.',
  },
  {
    group: 'Agents',
    name: 'Access review',
    icon: ShieldCheck,
    hint: 'See which tools appear in recorded agent runs.',
  },
  {
    group: 'Planning',
    name: 'Review rules',
    icon: Network,
    hint: 'Try a review rule against open work. Your choices stay in this tab.',
  },
  {
    group: 'Planning',
    name: 'Capacity',
    icon: ChartNoAxesCombined,
    hint: 'Explore how run volume and parallel jobs affect time and cost.',
  },
  {
    group: 'Workspace',
    name: 'Sources',
    icon: ListTree,
    hint: 'Check the coverage of this snapshot and see how to include more activity.',
  },
] as const
export function Reports({ data: snapshot, query, onCommit, onPull }: ViewProps) {
  const [view, choose] = useState(0)
  const [term, search] = useState('')
  const [filter, changeFilter] = useState('all')
  const { name, hint, group } = pages[view]
  const [showFilters, toggle] = useState(false)
  const [openOnly, limit] = useState(false)
  const [author, selectAuthor] = useState('')
  const original = snapshot.activity?.pulls ?? []
  const canFilter =
    original.length > 0 && group !== 'Agents' && group !== 'Workspace' && name !== 'Capacity'
  const activeFilter = canFilter && !!(openOnly || author)
  const rows = original.filter(
    (p) =>
      (!openOnly || p.state === 'open' || p.state === 'draft') && (!author || p.author === author),
  )
  const numbers = new Set(rows.map((p) => p.number))
  const data =
    activeFilter && snapshot.activity
      ? {
          ...snapshot,
          commits: linkedCommits(snapshot.commits, rows),
          activity: {
            ...snapshot.activity,
            pulls: rows,
            releases: snapshot.activity.releases.filter((r) => r.prs.some((id) => numbers.has(id))),
            runs: snapshot.activity.runs.filter((r) => r.pr != null && numbers.has(r.pr)),
          },
        }
      : snapshot
  const { pulls = [], releases = [] } = data.activity ?? {}
  const byPR = new Map(pulls.map((p) => [p.number, p]))
  const active = pulls.filter((p) => p.state === 'open' || p.state === 'draft')
  const recent = (ts: number) => ts >= data.created - DAY && ts <= data.created
  const recentCommits = data.commits.filter((c) => recent(c.time) && matchesCommit(query, c))
  const opened = pulls.filter((p) => recent(p.openedAt) && matchesPull(query, p))
  const queue = active
    .filter((p) => matchesPull(query, p))
    .sort(
      (a, b) =>
        Number(b.state === 'draft') - Number(a.state === 'draft') || b.openedAt - a.openedAt,
    )
  const blocked = queue.filter((p) => status(p.checks) === 'failed' || p.review === 'changes')
  const approved = queue.filter(
    (p) => p.state === 'open' && p.review === 'approved' && status(p.checks) === 'passed',
  )
  const runs = matchingRuns(data, query).filter(
    (r) => filter === 'all' || filter === status(r.steps),
  )
  const versions = releases.filter(
    (r) =>
      (filter === 'all' || r.stage === filter) &&
      (matches(query, r.stage, r.name, ...r.checks.map((c) => c.name)) ||
        r.prs.some((n) => matches(query, '#' + n, byPR.get(n)?.title ?? ''))),
  )
  function overlap() {
    const lookup = new Map<string, Pull[]>()
    for (const p of active)
      for (const id of p.commits) {
        if (!lookup.has(id)) lookup.set(id, [])
        lookup.get(id)!.push(p)
      }
    // Group by commit set to avoid expanding every path by every matching PR.
    const changes = new Map<string, string[]>()
    const comparable = new Set<Pull>()
    data.commits.forEach((c) => {
      const linked = lookup.get(c.id)
      if (!linked || !c.files.length) return
      linked.forEach((p) => comparable.add(p))
      c.files.forEach((f) => {
        if (!changes.has(f.path)) changes.set(f.path, [])
        changes.get(f.path)!.push(c.id)
      })
    })
    const groups = new Map<string, Pull[]>()
    const rows: { path: string; prs: Pull[] }[] = []
    for (const [path, ids] of changes) {
      const key = ids.join(',')
      if (!groups.has(key)) groups.set(key, [...new Set(ids.flatMap((id) => lookup.get(id)!))])
      const related = groups.get(key)!
      if (
        related.length >= 2 &&
        (matches(query, path) || related.some((p) => matchesPull(query, p)))
      )
        rows.push({ path, prs: related })
    }
    return { rows: rows.sort((a, b) => b.prs.length - a.prs.length), comparable: comparable.size }
  }
  const shared = name === 'File overlap' && pulls.length ? overlap() : undefined
  const links = (ids: number[]) => (
    <div className="pcx-line">
      {ids.map((n) =>
        byPR.has(n) ? (
          <Button
            key={n}
            variant="secondary"
            size="sm"
            title={byPR.get(n)?.title}
            onClick={() => onPull(n)}
          >
            #{n}
          </Button>
        ) : (
          <small key={n}>
            #{n} · {activeFilter ? 'Outside this selection' : 'Outside this import'}
          </small>
        ),
      )}
    </div>
  )
  const review = (p: Pull) =>
    p.review === 'changes'
      ? 'Changes requested'
      : p.review === 'approved'
        ? 'Approved'
        : 'Awaiting review'
  const prRows = (title: string, items: Pull[], details = false) => (
    <section className="pcx-block">
      <div className="pcx-line">
        <strong className="pcx-grow">{title}</strong>
        <small>{count(items.length, 'PR')}</small>
      </div>
      <div className="pcx-panel">
        <List
          items={items}
          empty="No matching pull requests."
          limit={6}
          render={(p) => (
            <div key={p.number} className="pcx-row">
              <GitPullRequest size={15} />
              <div className="pcx-grow">
                <strong>{p.title}</strong>
                <small>
                  #{p.number} · {p.state} · {review(p)}
                </small>
                <div className="pcx-line">
                  <small>Checks</small>
                  <Status value={status(p.checks)} />
                  {p.checks.length > 0 && (
                    <small>
                      {p.checks.filter((c) => c.status !== 'pending').length} of {p.checks.length}{' '}
                      finished
                    </small>
                  )}
                </div>
                {details && (
                  <>
                    <small>
                      {p.author ?? 'Author unavailable'} · {p.branch} →{' '}
                      {p.targetBranch ?? 'Target unavailable'}
                    </small>
                    <small>Reviewers · {p.reviewers?.join(', ') || 'None listed'}</small>
                    <small>
                      Opened {stamp(p.openedAt)}
                      {p.reviewedAt != null
                        ? ' · First review in ' + duration(p.reviewedAt - p.openedAt)
                        : ''}
                    </small>
                    {p.checks.map((c, i) => (
                      <div className="pcx-line" key={i}>
                        <Status value={c.status} />
                        {c.name}
                      </div>
                    ))}
                  </>
                )}
              </div>
              <Button size="sm" variant="secondary" onClick={() => onPull(p.number)}>
                Inspect
              </Button>
            </div>
          )}
        />
      </div>
    </section>
  )
  const choosePage = (n: number) => {
    choose(n)
    changeFilter('all')
  }
  const items = pages
    .map((p, i) => ({ ...p, i }))
    .filter((p) => matches(term.trim().toLowerCase(), p.name, p.group))
  return (
    <>
      <div className="pcx-side">
        <label>
          <Search size={15} />
          <input
            type="search"
            aria-label="Find a report"
            placeholder="Find a report"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {!items.length && <small>No matching report</small>}
        {items.map(({ i, name, group, icon: Icon }, index) => (
          <div key={i}>
            {group !== items[index - 1]?.group && (
              <small className="pcx-group-label">{group}</small>
            )}
            <button aria-pressed={view === i} onClick={() => choosePage(i)}>
              <Icon size={15} />
              {name}
            </button>
          </div>
        ))}
      </div>
      <div className="pcx-scroll" key={view}>
        <div className="pcx-report">
          <div className="pcx-mobile">
            <Pick
              label="Report"
              choices={pages.map((p, i) => [String(i), p.name])}
              value={String(view)}
              onChange={(v) => choosePage(Number(v))}
            />
          </div>
          <div className="pcx-line pcx-heading">
            <div className="pcx-grow">
              <h2>{name}</h2>
              <small>{hint}</small>
              <small className="pcx-run-scope">
                {group === 'Agents' || name === 'Capacity'
                  ? count(data.activity?.runs.length ?? 0, 'run')
                  : count(pulls.length, 'PR') + ' · ' + count(data.commits.length, 'commit')}{' '}
                loaded
              </small>
            </div>
            <Badge>{data.demo ? 'Sample' : 'Local'}</Badge>
            {canFilter && (
              <Button
                size="sm"
                variant="secondary"
                aria-expanded={showFilters}
                aria-label="Report filters"
                title="Report filters"
                onClick={() => toggle(!showFilters)}
                icon={<SlidersHorizontal size={14} />}
              />
            )}
            <Button
              size="sm"
              variant="secondary"
              aria-label="Print current report"
              title="Print visible report"
              icon={<Printer size={14} />}
              onClick={() => window.print()}
            />
          </div>
          {canFilter && showFilters && (
            <div className="pcx-panel pcx-filter">
              <label>
                PR author
                <Pick
                  label="PR author"
                  value={author}
                  choices={[
                    ['', 'All authors'],
                    ...distinct(original.map((p) => p.author)).map((v): [string, string] => [v, v]),
                  ]}
                  onChange={selectAuthor}
                />
              </label>
              <label className="pcx-condition">
                <input
                  type="checkbox"
                  checked={openOnly}
                  onChange={(e) => limit(e.target.checked)}
                />
                Open pull requests only
              </label>
              <Button size="sm" variant="secondary" onClick={() => toggle(false)}>
                Done
              </Button>
            </div>
          )}
          {activeFilter && (
            <div className="pcx-line">
              <small className="pcx-grow">
                Showing linked records · {author || 'All authors'} ·{' '}
                {openOnly ? 'Open and draft PRs' : 'All PRs'}
              </small>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  limit(false)
                  selectAuthor('')
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
          {activeFilter && !rows.length ? (
            <Missing />
          ) : (
            <>
              {name !== 'Daily brief' &&
                name !== 'Run explorer' &&
                name !== 'Release gates' &&
                name !== 'File overlap' &&
                name !== 'Review packet' && (
                  <AdditionalReport
                    key={JSON.stringify([author, openOnly])}
                    {...{ name, data, query, onCommit, onPull }}
                  />
                )}
              {name === 'Daily brief' && (
                <>
                  {pulls.length > 0 && prRows('Last 24 hours', opened)}
                  {blocked.length > 0 &&
                    prRows('Failed checks or changes requested · all open and draft PRs', blocked)}
                  {approved.length > 0 &&
                    prRows('Approved with passing checks · all open PRs', approved)}
                  <div className="pcx-block">
                    <div className="pcx-line">
                      <strong className="pcx-grow">Recent commits</strong>
                      <small>{count(recentCommits.length, 'commit')}</small>
                    </div>
                    <div className="pcx-panel">
                      <CommitList items={recentCommits} onCommit={onCommit} data={data} />
                    </div>
                  </div>
                </>
              )}
              {name === 'Release gates' &&
                (!releases.length ? (
                  <Missing feed="releases" />
                ) : (
                  <>
                    <Pick
                      label="Release stage"
                      choices={[
                        ['all', 'All stages'],
                        ['staging', 'Staging'],
                        ['production', 'Production'],
                      ]}
                      onChange={changeFilter}
                      value={filter}
                    />
                    <List
                      items={versions}
                      render={(r, i) => (
                        <div key={i} className="pcx-block">
                          <div className="pcx-line">
                            <strong className="pcx-grow">
                              {r.name} · {r.stage}
                            </strong>
                            <Status value={status(r.checks)} />
                          </div>
                          <div className="pcx-panel pcx-content">
                            <small>{r.time != null ? stamp(r.time) : 'Date unavailable'}</small>
                            {r.checks.map((c, j) => (
                              <div className="pcx-line" key={j}>
                                <Status value={c.status} />
                                {c.name}
                              </div>
                            ))}
                            {links(r.prs)}
                          </div>
                        </div>
                      )}
                    />
                  </>
                ))}
              {name === 'File overlap' &&
                (!shared ? (
                  <Missing feed="pull requests" />
                ) : (
                  <div className="pcx-panel">
                    <div className="pcx-content">
                      <strong>
                        {shared.comparable} of {count(active.length, 'active PR')} with paths to
                        compare
                      </strong>
                      <small>
                        Only paths on linked commits in this snapshot are visible. A shared path
                        alone cannot establish a conflict.
                      </small>
                    </div>
                    <List
                      items={shared.rows}
                      empty={
                        shared.comparable < 2
                          ? 'At least two open or draft PRs need visible paths.'
                          : 'No shared paths found in the matching pull requests.'
                      }
                      render={(r) => (
                        <div className="pcx-content" key={r.path}>
                          <strong>{r.path}</strong>
                          {links(r.prs.map((p) => p.number))}
                        </div>
                      )}
                    />
                  </div>
                ))}
              {name === 'Review packet' &&
                (!pulls.length ? (
                  <Missing feed="pull requests" />
                ) : (
                  <>
                    <Pick
                      label="Review state"
                      choices={[
                        ['all', 'All reviews'],
                        ['approved', 'Approved'],
                        ['changes', 'Changes requested'],
                        ['waiting', 'Awaiting review'],
                      ]}
                      value={filter}
                      onChange={changeFilter}
                    />
                    {prRows(
                      'Open pull requests and drafts',
                      queue.filter((p) => filter === 'all' || p.review === filter),
                      true,
                    )}
                  </>
                ))}
              {name === 'Run explorer' &&
                (!data.activity?.runs.length ? (
                  <RunSetup />
                ) : (
                  <>
                    <Pick
                      label="Step results"
                      choices={[
                        ['all', 'All runs'],
                        ['passed', 'Passed'],
                        ['failed', 'Failed'],
                        ['pending', 'Pending'],
                        ['unknown', 'No results'],
                      ]}
                      value={filter}
                      onChange={changeFilter}
                    />
                    <List
                      items={runs}
                      render={(r, i) => (
                        <div key={i} className="pcx-block">
                          <div className="pcx-line">
                            <strong className="pcx-grow">{r.agent}</strong>
                            <Status value={status(r.steps)} />
                          </div>
                          <div className="pcx-panel pcx-content">
                            <small>
                              {stamp(r.startedAt)}
                              {r.tool && ' · ' + r.tool}
                              {r.finishedAt != null &&
                                ' · Ran for ' + duration(r.finishedAt - r.startedAt)}
                              {r.queuedAt != null ? ' · ' + duration(wait(r)) + ' wait' : ''}
                            </small>
                            {r.steps.map((s, j) => (
                              <div className="pcx-line" key={j}>
                                <Status value={s.status} />
                                {s.name}
                                {s.durationMs != null && <small>{duration(s.durationMs)}</small>}
                              </div>
                            ))}
                            {r.pr != null && links([r.pr])}
                          </div>
                        </div>
                      )}
                    />
                  </>
                ))}
            </>
          )}
        </div>
      </div>
    </>
  )
}
