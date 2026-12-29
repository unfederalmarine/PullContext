import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  GitPullRequest,
  PanelRight,
  ChevronRight,
  FileCode2,
  GitCommitHorizontal,
  Network,
  RotateCcw,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { data, byId, byNumber, matches, type Request, type Action } from './data'
import { Checks, MapPanel, RelatedPull, pullText } from './MapPanel'
import './dependencies.css'

type Links = Map<string, Set<string>>
type Inputs = Pick<Action, 'onPull'> & { query: string; onFile: (path: string) => void }

function add(map: Links, source: string, target: string) {
  const links = map.get(source) ?? new Set<string>()
  links.add(target)
  map.set(source, links)
}

function indexLinks() {
  const imports: Links = new Map(),
    users: Links = new Map()
  for (const { from, to } of data.activity?.dependencies ?? []) {
    add(imports, from, to)
    add(users, to, from)
  }
  const files = Array.from(new Set([...imports.keys(), ...users.keys()])).sort()
  const counts = new Map<string, number>()
  for (const commit of data.commits)
    for (const f of commit.files) {
      if (imports.has(f.path) || users.has(f.path))
        counts.set(f.path, (counts.get(f.path) ?? 0) + 1)
    }
  return { imports, users, files, counts }
}

// Reverse breadth-first traversal yields the shortest path from each dependent
// to the file in question. Duplicate edges and cycles cannot inflate the count.
function impact(file: string, users: Links) {
  const depth = new Map([[file, 0]])
  for (const [source, distance] of depth) {
    for (const dependent of users.get(source) ?? []) {
      if (!depth.has(dependent)) depth.set(dependent, distance + 1)
    }
  }
  depth.delete(file)
  return Array.from(depth)
}

// Changes are sums of available Git events. Missing commits are never replaced
// with the tip of a branch or with the sample project's files.
function changes(pull: Request) {
  const paths = new Map<string, { added: number; removed: number; binary: boolean }>()
  let missing = 0
  for (const id of pull.commits) {
    const commit = byId.get(id)
    if (!commit) {
      missing++
      continue
    }
    for (const file of commit.files) {
      const old = paths.get(file.path)
      paths.set(file.path, {
        added: (old?.added ?? 0) + file.added,
        removed: (old?.removed ?? 0) + file.removed,
        binary: !!old?.binary || file.binary,
      })
    }
  }
  return { paths, missing }
}

function Neighbors({
  title,
  paths,
  incoming,
  focus,
  fail,
  changed,
}: {
  title: string
  paths?: Set<string>
  incoming?: boolean
  focus: (path: string) => void
  fail: boolean
  changed: Set<string>
}) {
  const [page, setPage] = useState(0)
  const list = Array.from(paths ?? [])
  const size = 4
  const shown = list.slice(page * size, (page + 1) * size)
  return (
    <section className="dep-side" data-incoming={!!incoming} data-risk={fail}>
      <h3>
        {title} <small>{list.length}</small>
      </h3>
      {shown.map((path, i) => {
        const y = (shown.length - 1 - 2 * i) * 43
        return (
          <button key={path} className="dep-node" onClick={() => focus(path)} title={path}>
            <svg
              className="dep-edge"
              viewBox={'0 ' + (Math.min(0, y) - 6) + ' 100 ' + (Math.abs(y) + 12)}
              style={{
                top: 'calc(50% + ' + (Math.min(0, y) - 6) + 'px)',
                height: Math.abs(y) + 12,
              }}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d={'M0 0 C50 0 50 ' + y + ' 100 ' + y}
                stroke="currentColor"
                fill="none"
                strokeWidth={1.6}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {fail ? <TriangleAlert size={16} /> : <FileCode2 size={16} />}
            <span>
              <bdi>{path.split('/').at(-1)}</bdi>
              <small>
                {fail
                  ? 'Direct'
                  : changed.has(path)
                    ? 'Changed in PR'
                    : path.includes('/')
                      ? path.slice(0, path.lastIndexOf('/'))
                      : 'Root'}
              </small>
            </span>
          </button>
        )
      })}
      {!shown.length && <p>None recorded</p>}
      {list.length > size && (
        <div className="dep-paging">
          <IconButton
            size="sm"
            label={'Previous ' + title}
            icon={<ChevronLeft />}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          />
          {page + 1} / {Math.ceil(list.length / size)}
          <IconButton
            size="sm"
            label={'Next ' + title}
            icon={<ChevronRight />}
            disabled={(page + 1) * size >= list.length}
            onClick={() => setPage(page + 1)}
          />
        </div>
      )}
    </section>
  )
}

function MapContent({ query, onFile, onPull }: Inputs) {
  const { imports, users, files, counts } = useMemo(indexLinks, [])
  const pulls = data.activity.pulls
  const [scope, setScope] = useState<number>()
  const [selected, select] = useState('')
  const [failure, simulate] = useState(false)
  const [limit, more] = useState(10)
  const [details, inspect] = useState(false)
  const [fileLimit, expand] = useState(25)
  const pull = scope ? byNumber.get(scope) : undefined
  const change = useMemo(() => (pull ? changes(pull) : undefined), [pull])
  const changed = useMemo(() => new Set(change?.paths.keys()), [change])
  const available = useMemo(() => {
    const candidates = new Set<string>()
    if (pull) {
      for (const path of changed) {
        candidates.add(path)
        for (const x of imports.get(path) ?? []) candidates.add(x)
        for (const x of users.get(path) ?? []) candidates.add(x)
      }
    } else if (query) {
      const ids = new Set(
        pulls.filter((p) => matches(pullText(p.number), query)).flatMap((p) => p.commits),
      )
      for (const commit of data.commits)
        if (ids.has(commit.id)) {
          for (const { path } of commit.files)
            if (imports.has(path) || users.has(path)) candidates.add(path)
        }
    }
    const paths = pull ? [...candidates] : files
    return paths.filter(
      (f) =>
        matches(f, query) ||
        (!pull && candidates.has(f)) ||
        !!(pull && matches(pullText(pull.number), query)),
    )
  }, [changed, pull, query, imports, users, files])
  const root = useMemo(() => {
    const rank = (path: string) =>
      (users.get(path)?.size ?? 0) * 3 +
      (imports.get(path)?.size ?? 0) +
      (changed.has(path) ? 1 : 0)
    return available.reduce((best, f) => (rank(f) > rank(best) ? f : best), available[0])
  }, [available, users, imports, changed])
  const pivot = selected || root
  const paths = useMemo(
    () => (failure && pivot ? impact(pivot, users) : []),
    [failure, pivot, users],
  )
  const related = useMemo(() => {
    if (!pivot) return []
    const affected = new Set([pivot, ...paths.map(([file]) => file)])
    const affectedCommits = new Set(
      data.commits.filter((c) => c.files.some((f) => affected.has(f.path))).map((c) => c.id),
    )
    return pulls.filter((p) => p.commits.some((c) => affectedCommits.has(c)))
  }, [pivot, paths, pulls])
  const idx = pulls.findIndex((p) => p.number === scope)
  const incoming = users.get(pivot)
  const outgoing = imports.get(pivot)
  const connections = (incoming?.size ?? 0) + (outgoing?.size ?? 0)
  function focus(path: string) {
    select(path)
    simulate(false)
    more(10)
  }
  function choose(n: number | undefined) {
    setScope(n)
    focus('')
    expand(25)
  }
  return (
    <>
      <header className="dep-head">
        <h2>Dependencies</h2>
        {pulls.length > 0 && (
          <>
            <label className="dep-select">
              <GitPullRequest size={14} />
              <select
                aria-label="Pull request"
                value={scope ?? ''}
                onChange={(e) => choose(Number(e.target.value) || undefined)}
              >
                <option value="">All linked files</option>
                {pulls.map((p) => (
                  <option key={p.number} value={p.number}>
                    #{p.number} · {p.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="dep-paging">
              <IconButton
                size="sm"
                label="Previous pull request"
                icon={<ChevronLeft />}
                disabled={idx < 0}
                onClick={() => choose(pulls[idx - 1]?.number)}
              />
              {idx < 0 ? 'All' : idx + 1 + ' / ' + pulls.length}
              <IconButton
                size="sm"
                label="Next pull request"
                icon={<ChevronRight />}
                disabled={idx >= pulls.length - 1}
                onClick={() => choose(pulls[idx + 1]?.number)}
              />
              {pull && (
                <button className="dep-review" onClick={() => onPull(pull.number)}>
                  Review
                </button>
              )}
            </div>
          </>
        )}
      </header>
      <div className="dep-tools">
        {(pivot || pull) && (
          <Button size="sm" variant="secondary" icon={<PanelRight />} onClick={() => inspect(true)}>
            Details
          </Button>
        )}
        <span>
          {pull && change && (
            <>
              {change.paths.size} changed {change.paths.size === 1 ? 'file' : 'files'} ·{' '}
            </>
          )}
          {connections} {connections === 1 ? 'connection' : 'connections'}
        </span>
        {data.demo && <Badge tone="purple">Sample</Badge>}
        {pivot && connections > 0 && (
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={failure}
            icon={failure ? <RotateCcw /> : <Zap />}
            onClick={() => simulate(!failure)}
          >
            {failure ? 'Restore' : 'Simulate failure'}
          </Button>
        )}
      </div>
      {!!pivot && (
        <div className="dep-controls">
          <label className="dep-select">
            <FileCode2 size={14} />
            <select
              aria-label="Choose a file"
              value={pivot}
              title={pivot}
              onChange={(e) => focus(e.target.value)}
            >
              {!available.includes(pivot) && <option>{pivot}</option>}
              {available.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))}
            </select>
          </label>
          {pull && (
            <span className="pc-map-cut" title={pull.branch}>
              {pull.branch}
              {pull.targetBranch && ' → ' + pull.targetBranch}
            </span>
          )}
        </div>
      )}
      {!pivot ? (
        <div className="empty">
          <Network />
          {query ? (
            <p>No matching paths or pull requests.</p>
          ) : pull ? (
            <>
              <h3>No linked changes in this snapshot</h3>
              <p>Open Details for recorded checks and pull request dependencies.</p>
            </>
          ) : (
            <>
              <h3>No dependency links imported</h3>
              <p>
                Include file imports in your activity file. Each link points from a file to the file
                it uses.
              </p>
              <code>{'{"dependencies":[{"from":"app.ts","to":"search.ts"}]}'}</code>
              <code>node cli.mjs "/path/to/repository" --activity activity.json --open</code>
            </>
          )}
        </div>
      ) : (
        <div className="dep-scroll" key={pivot}>
          <div className="dep-stage" data-failure={failure}>
            <Neighbors
              key={'in' + pivot}
              title="Used by"
              paths={incoming}
              incoming
              focus={focus}
              fail={failure}
              changed={changed}
            />
            <button className="dep-node dep-focus" title={pivot} onClick={() => inspect(true)}>
              {failure ? <TriangleAlert /> : <Network />}
              <span>
                <bdi>
                  {pivot.split('/').map((part, i, all) => (
                    <span key={i}>
                      {part}
                      {i < all.length - 1 && (
                        <>
                          /<wbr />
                        </>
                      )}
                    </span>
                  ))}
                </bdi>
                <small>
                  {failure
                    ? 'Simulated failure'
                    : changed.has(pivot)
                      ? 'Changed in PR'
                      : 'Selected file'}
                </small>
              </span>
            </button>
            <Neighbors
              key={'out' + pivot}
              title="Imports"
              paths={outgoing}
              focus={focus}
              fail={false}
              changed={changed}
            />
          </div>
          {failure ? (
            <section className="dep-risk">
              <h3 role="status">
                <TriangleAlert size={15} /> Files at risk · {paths.length}
              </h3>
              <p>Following recorded imports only. No files are changed.</p>
              {paths.slice(0, limit).map(([path, depth]) => (
                <button key={path} className="dep-risk-row" onClick={() => focus(path)}>
                  <bdi>{path}</bdi>
                  <Badge tone={depth === 1 ? 'warning' : 'neutral'}>
                    {depth === 1 ? 'Direct' : depth + ' steps away'}
                  </Badge>
                  <ChevronRight size={14} />
                </button>
              ))}
              {paths.length > limit && (
                <button className="dep-review" onClick={() => more(limit + 20)}>
                  Show more ({paths.length - limit})
                </button>
              )}
              <button className="pc-map-path" onClick={() => inspect(true)}>
                PRs touching these files · {related.length}
                <ChevronRight size={14} />
              </button>
            </section>
          ) : (
            <p className="dep-tip">
              Select a linked file to trace its imports. Open Details for Git history and related
              PRs.
            </p>
          )}
        </div>
      )}
      {details && (
        <MapPanel title="Dependency details" close={() => inspect(false)}>
          {pivot && (
            <>
              <h2>
                <bdi>{pivot}</bdi>
              </h2>
              {counts.has(pivot) ? (
                <button className="pc-map-path" onClick={() => onFile(pivot)}>
                  <GitCommitHorizontal size={16} /> File history · {counts.get(pivot)}{' '}
                  {counts.get(pivot) === 1 ? 'commit' : 'commits'} <ChevronRight size={15} />
                </button>
              ) : (
                <p>No commits in this snapshot</p>
              )}
              <p>
                {incoming?.size ?? 0} direct dependents · {outgoing?.size ?? 0} imports
              </p>
            </>
          )}
          {pull && change && (
            <>
              <h3>Pull request</h3>
              <RelatedPull id={pull.number} onPull={onPull} />
              <h3>Changed files · {change.paths.size}</h3>
              {change.missing > 0 && (
                <p>{change.missing} linked commits are outside this snapshot.</p>
              )}
              {change.paths.size > 0 && <p>Line changes summed across available commits</p>}
              {[...change.paths].slice(0, fileLimit).map(([file, changes]) => (
                <button key={file} className="dep-file" onClick={() => onFile(file)}>
                  <FileCode2 size={14} />
                  <bdi>{file}</bdi>
                  {changes.binary ? (
                    'Binary'
                  ) : (
                    <>
                      <span>+{changes.added}</span>
                      <em>−{changes.removed}</em>
                    </>
                  )}
                </button>
              ))}
              {change.paths.size > fileLimit && (
                <button className="dep-review" onClick={() => expand(fileLimit + 25)}>
                  Show more files
                </button>
              )}
              <h3>Pull request checks</h3>
              <Checks checks={pull.checks} />
              {!!pull.dependsOn?.length && (
                <>
                  <h3>Depends on</h3>
                  {pull.dependsOn.map((id) => (
                    <RelatedPull key={id} id={id} onPull={onPull} />
                  ))}
                </>
              )}
            </>
          )}
          {pivot && (
            <>
              <h3>
                {failure
                  ? 'PRs touching the simulated failure or affected files'
                  : 'PRs touching this file'}{' '}
                · {related.length}
              </h3>
              {related.map((p) =>
                p === pull ? (
                  <p key={p.number}>Includes the selected PR #{p.number}</p>
                ) : (
                  <RelatedPull key={p.number} id={p.number} onPull={onPull} />
                ),
              )}
              {!related.length && <p>No linked pull requests in this snapshot.</p>}
            </>
          )}
        </MapPanel>
      )}
    </>
  )
}

export function Dependencies(props: Inputs) {
  return (
    <section className="local-links" aria-label="Dependencies">
      <MapContent key={props.query} {...props} />
    </section>
  )
}
