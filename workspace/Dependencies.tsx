import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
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
import { data, matches } from './data'
import './dependencies.css'

type Links = Map<string, Set<string>>
type Inputs = { query: string; onFile: (path: string) => void }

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
      if (imports.has(f.path) || users.has(f.path)) counts.set(f.path, (counts.get(f.path) ?? 0) + 1)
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

function LinksCard({
  title,
  paths,
  select,
}: {
  title: string
  paths?: Set<string>
  select: (path: string) => void
}) {
  const [limit, show] = useState(6)
  const list = Array.from(paths ?? [])
  return (
    <section className="local-linked">
      <h3>
        {title} <Badge count={list.length} max={2000} />
      </h3>
      {!list.length ? (
        <p className="muted">None listed</p>
      ) : (
        list.slice(0, limit).map((path) => (
          <button key={path} onClick={() => select(path)} title={path}>
            <FileCode2 size={15} />
            <bdi>{path}</bdi>
            <ChevronRight size={14} />
          </button>
        ))
      )}
      {list.length > limit && (
        <button className="local-more" onClick={() => show(limit + 20)}>
          Show more ({list.length - limit})
        </button>
      )}
    </section>
  )
}

function Graph({ query, onFile }: Inputs) {
  const { imports, users, files, counts } = useMemo(indexLinks, [])
  const options = useMemo(() => files.filter((f) => matches(f, query)), [files, query])
  const [selected, choose] = useState(() =>
    options.reduce(
      (best, f) => ((users.get(f)?.size ?? 0) > (users.get(best)?.size ?? 0) ? f : best),
      options[0],
    ),
  )
  const [simulate, toggle] = useState(false)
  const [limit, more] = useState(10)
  const select = useRef<HTMLSelectElement>(null)
  const affected = useMemo(() => (simulate ? impact(selected, users) : []), [simulate, selected, users])
  const count = counts.get(selected) ?? 0
  function show(path: string) {
    choose(path)
    more(10)
    select.current?.focus()
  }
  if (!files.length)
    return (
      <div className="empty">
        <Network />
        <h3>No dependency links imported</h3>
        <p>
          Include a dependencies list in your activity file. Each entry points from a file to the file it
          imports.
        </p>
        <code>{'{"dependencies":[{"from":"app.ts","to":"search.ts"}]}'}</code>
        <code>node cli.mjs "/path/to/repository" --activity activity.json --open</code>
      </div>
    )
  if (!options.length) return <div className="empty">No imported paths match your search.</div>
  return (
    <>
      <div className="local-links-bar">
        <label>
          <FileCode2 size={15} />
          <select
            ref={select}
            aria-label="Choose a file"
            title={selected}
            value={selected}
            onChange={(e) => show(e.target.value)}
          >
            {!options.includes(selected) && <option value={selected}>{selected}</option>}
            {options.map((path) => (
              <option key={path} value={path}>
                {path}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={simulate}
          icon={simulate ? <RotateCcw /> : <Zap />}
          onClick={() => toggle(!simulate)}
        >
          {simulate ? 'End simulation' : 'Simulate failure'}
        </Button>
      </div>
      <div className="local-links-scroll">
        <div className="local-links-inner">
          <div className="local-graph" data-failure={simulate}>
            <LinksCard
              title="Imports"
              paths={imports.get(selected)}
              key={'from' + selected}
              select={show}
            />
            <ArrowLeft className="local-arrow" aria-hidden="true" size={18} />
            <section className="local-pivot">
              <h3>
                {simulate ? (
                  <>
                    <TriangleAlert size={15} />
                    Simulated failure
                  </>
                ) : (
                  'Selected file'
                )}
              </h3>
              <bdi>{selected}</bdi>
              {count ? (
                <button onClick={() => onFile(selected)} aria-haspopup="dialog">
                  <GitCommitHorizontal size={15} />
                  {count} {count === 1 ? 'commit' : 'commits'}
                  <ChevronRight size={14} />
                </button>
              ) : (
                <small className="muted">No commits in this snapshot</small>
              )}
            </section>
            <ArrowLeft className="local-arrow" aria-hidden="true" size={18} />
            <LinksCard title="Used by" paths={users.get(selected)} key={'to' + selected} select={show} />
          </div>
          {simulate ? (
            <section className="local-risk">
              <h3 role="status">
                Files at risk{' '}
                <Badge
                  tone={affected.length ? 'warning' : 'neutral'}
                  count={affected.length}
                  max={2000}
                />
              </h3>
              <p>Only the listed imports are traced. This simulation changes nothing in your project.</p>
              {affected.slice(0, limit).map(([path, depth]) => (
                <button key={path} onClick={() => show(path)}>
                  <bdi>{path}</bdi>
                  <Badge tone={depth === 1 ? 'warning' : 'neutral'}>
                    {depth === 1 ? 'Direct' : depth + ' steps away'}
                  </Badge>
                  <ChevronRight size={14} />
                </button>
              ))}
              {affected.length > limit && (
                <button className="local-more" onClick={() => more(limit + 20)}>
                  Show more ({affected.length - limit})
                </button>
              )}
            </section>
          ) : (
            <p className="local-tip">
              Choose a file to trace its imports. Simulate a failure to see which files could be
              affected.
            </p>
          )}
        </div>
      </div>
    </>
  )
}

export function Dependencies({ query, onFile }: Inputs) {
  return (
    <section className="sheet local-links" aria-label="Dependencies">
      <header className="sheet-head">
        <h2>Dependencies</h2>
        <Badge tone={data.demo ? 'info' : 'neutral'}>
          {data.demo
            ? 'Sample data'
            : data.activity?.dependencies?.length
              ? 'Imported links'
              : 'Local Git'}
        </Badge>
      </header>
      <Graph key={query} query={query} onFile={onFile} />
    </section>
  )
}
