import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  FileCode2,
  GitCommitHorizontal,
  GitPullRequest,
  X,
} from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import {
  data,
  byId,
  byNumber,
  date,
  reachable,
  matches,
  type Action,
  type Request,
  type Entry,
} from './data'
import { changes } from '../worktree/model'
import { BranchControls } from './BranchControls'
import { Portrait } from '../Portrait'
import { useBookmarks } from './bookmarks'
import { BookmarkButton, PriorityButton, ReviewTools } from '../views/ReviewTools'
import { PullBrief } from '../views/PullBrief'

import plane from '../brand/plane.png'

export type Panel =
  | { kind: 'commit'; id: string }
  | { kind: 'file'; path: string }
  | { kind: 'pull'; number: number }
  | { kind: 'branches' }
  | { kind: 'group'; label: string; rows: Request[] }
  | { kind: 'guide' }
  | { kind: 'credits' }
type Controls = Action & { onFile: (path: string) => void }
function CommitRow({ id, onCommit }: Pick<Action, 'onCommit'> & { id: string }) {
  const c = byId.get(id)
  return (
    <button className="ls-row" disabled={!c} onClick={() => onCommit(id)}>
      <GitCommitHorizontal />
      <span>
        {c?.subject ?? 'Outside this snapshot'}
        <small>
          {id.slice(0, 8)} {c && ' · ' + c.author + ' · ' + date(c.time)}
        </small>
      </span>
      {c && <ChevronRight />}
    </button>
  )
}
function PullRow({ n, onPull }: Pick<Action, 'onPull'> & { n: number }) {
  const p = byNumber.get(n)
  return (
    <button className="ls-row" disabled={!p} onClick={() => onPull(n)}>
      <GitPullRequest />
      <span>
        #{n} {p?.title ?? 'Outside this snapshot'}
        <small>{p?.branch}</small>
      </span>
      <ChevronRight />
    </button>
  )
}
function Credits() {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const template = document.querySelector<HTMLTemplateElement>('#licenses')!
    host.current!.replaceChildren(template.content.cloneNode(true))
  }, [])
  return <div className="ls-credits" ref={host} />
}
function Branches({ onCommit }: Action) {
  const [index, select] = useState(0)
  const branch = data.branches[index]
  const [against, compare] = useState('')
  const base = data.branches.find((b) => b.name === against && b.name !== branch.name)
  const ids = reachable(branch.id)
  const excluded = base && reachable(base.id)
  const selected = data.commits.filter((c) => ids.has(c.id) && !excluded?.has(c.id))
  const shared = ids.size - selected.length
  const totals = base && changes(selected)
  return (
    <>
      <BranchControls />
      <label>
        History for{' '}
        <select
          aria-label="Branch"
          value={index}
          onChange={(e) => {
            select(+e.target.value)
            compare('')
          }}
        >
          {data.branches.map((b, i) => (
            <option key={b.name} value={i}>
              {b.name}
              {b.current ? ' · HEAD' : ''}
            </option>
          ))}
        </select>
      </label>
      {data.branches.length > 1 && (
        <label>
          Compare with{' '}
          <select
            aria-label="Compare with"
            value={against}
            onChange={(e) => compare(e.target.value)}
          >
            <option value="">Full history</option>
            {data.branches
              .filter((b) => b !== branch)
              .map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {base && totals && (
        <div className="ls-compare">
          <strong>
            {selected.length} unique to {branch.name} · {shared} shared
          </strong>
          <small>
            {totals.files.length} files touched · +{totals.added} −{totals.removed} across these
            commits
          </small>
          {!shared && <small>No common ancestor in this snapshot.</small>}
          <small>Only loaded history counts. Merge diffs are excluded.</small>
        </div>
      )}
      <p>
        {selected.length} {selected.length === 1 ? 'commit' : 'commits'} in this snapshot
        {data.excluded ? ' · ' + data.excluded + ' branches outside the history window' : ''}
      </p>
      {selected.map((c) => (
        <CommitRow key={c.id} id={c.id} onCommit={onCommit} />
      ))}
    </>
  )
}
type DetailsProps = Controls & {
  panel: Panel
  inspect: (p: Panel) => void
  back?: () => void
  close: () => void
}
export function Details({ panel, inspect, onCommit, onFile, onPull, back, close }: DetailsProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    ref.current!.scrollTop = 0
    ref.current!.focus()
  }, [panel])
  const saved = useBookmarks()
  const p = panel.kind === 'pull' ? byNumber.get(panel.number) : null
  const c = panel.kind === 'commit' ? byId.get(panel.id) : null
  const title = {
    guide: 'PullContext Local',
    branches: data.name,
    credits: 'Licenses and notices',
    file: 'File history',
    pull: 'Pull request',
    commit: 'Commit',
    group: '',
  }[panel.kind]
  return (
    <dialog
      className="ls-detail"
      ref={ref}
      onCancel={close}
      aria-labelledby="ls-title"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          {back && (
            <IconButton label="Previous detail" size="sm" onClick={back} icon={<ArrowLeft />} />
          )}
          <strong id="ls-title">{panel.kind === 'group' ? panel.label : title}</strong>
          {p && (
            <>
              <PriorityButton number={p.number} />
              <BookmarkButton number={p.number} />
            </>
          )}
          <IconButton label="Close details" size="sm" icon={<X />} onClick={close} />
        </header>
        <section>
          {panel.kind === 'guide' && (
            <>
              <div className="ls-sky">
                <img src={plane} alt="" />
              </div>
              <h2>Explore your own repository</h2>
              <p>
                {data.demo ? 'My-App is a fictional project. ' : ''}This report works offline. To
                open your own Git history, run this in the PullContext Local folder.
              </p>
              <pre>node cli.mjs "/path/to/repo" --open</pre>
              <h3>Add pull requests and agent runs</h3>
              <p>Use an activity file in the format shown in examples/activity.json.</p>
              <pre>node cli.mjs "/path/to/repo" --activity activity.json --open</pre>
              <p>
                Run the command again for a fresh snapshot. Keep reports private. They include
                names, paths, commit messages and any imported activity.
              </p>
              <button className="ls-row" onClick={() => inspect({ kind: 'credits' })}>
                Licenses and notices
                <ChevronRight />
              </button>
            </>
          )}
          {panel.kind === 'credits' && <Credits />}
          {panel.kind === 'branches' && <Branches onCommit={onCommit} onPull={onPull} />}
          {panel.kind === 'group' && panel.label === 'Bookmarks' && (
            <>
              {panel.rows
                .filter((r) => saved.includes(r.number))
                .map((r) => (
                  <PullRow key={r.number} n={r.number} onPull={onPull} />
                ))}
              {!panel.rows.some((r) => saved.includes(r.number)) && (
                <p>Bookmark a pull request to find it here.</p>
              )}
            </>
          )}
          {panel.kind === 'group' &&
            panel.label !== 'Bookmarks' &&
            (panel.rows.length ? (
              panel.rows.map((r) => <PullRow key={r.number} n={r.number} onPull={onPull} />)
            ) : (
              <p>
                {data.activity.pulls.length
                  ? 'No matching pull requests.'
                  : 'Add pull requests with --activity activity.json.'}
              </p>
            ))}
          {panel.kind === 'file' && (
            <>
              <h2>{panel.path}</h2>
              {data.commits.some((item) => item.files.some((f) => f.path === panel.path)) ? (
                data.commits
                  .filter((item) => item.files.some((f) => f.path === panel.path))
                  .map((item) => <CommitRow key={item.id} id={item.id} onCommit={onCommit} />)
              ) : (
                <p>No edits in the selected history.</p>
              )}
            </>
          )}
          {p && (
            <>
              <h2>
                #{p.number} {p.title}
              </h2>
              <ReviewTools pull={p} key={p.number}>
                <PullBrief pull={p} onPull={onPull} onFile={onFile} />
                <h3>Commits · {p.commits.length}</h3>
                {p.commits.map((id) => (
                  <CommitRow key={id} id={id} onCommit={onCommit} />
                ))}
              </ReviewTools>
            </>
          )}
          {c && (
            <>
              <h2>{c.subject}</h2>
              <div className="row">
                <Portrait name={c.author} demo={data.demo} />
                {c.author} · {date(c.time)}
              </div>
              <pre>{c.id}</pre>
              {c.parents.length > 0 && <h3>Parents</h3>}
              {c.parents.map((id, i) => (
                <CommitRow key={i} id={id} onCommit={onCommit} />
              ))}
              {data.activity.pulls
                .filter((row) => row.commits.includes(c.id))
                .map((row) => (
                  <PullRow key={row.number} n={row.number} onPull={onPull} />
                ))}
              <h3>Files · {c.files.length}</h3>
              {c.files.map((f, i) => (
                <button key={i} className="ls-row" onClick={() => onFile(f.path)}>
                  <FileCode2 />
                  <span>{f.path}</span>
                  {f.binary ? (
                    'Binary'
                  ) : (
                    <>
                      <strong className="ls-passed">+{f.added}</strong>
                      <strong className="ls-failed">−{f.removed}</strong>
                    </>
                  )}
                </button>
              ))}
              {!c.files.length && (
                <p>
                  {c.parents.length > 1
                    ? 'Merge commits have no file totals in this snapshot.'
                    : 'No files changed.'}
                </p>
              )}
            </>
          )}
          {!c && !p && (panel.kind === 'commit' || panel.kind === 'pull') && (
            <p>Outside this snapshot.</p>
          )}
        </section>
      </div>
    </dialog>
  )
}

function fileIndex() {
  const files = new Map<string, Entry[]>()
  let omitted = 0
  for (const c of data.commits) {
    if (
      c.files.length > 250 ||
      files.size + c.files.filter((f) => !files.has(f.path)).length > 5000
    ) {
      omitted++
      continue
    }
    for (const f of c.files) {
      const list = files.get(f.path) ?? []
      list.push(c)
      files.set(f.path, list)
    }
  }
  return { files, omitted }
}
export function Patterns({ query, onFile, onCommit, onPull }: Controls & { query: string }) {
  const { files, omitted } = useMemo(fileIndex, [])
  const [chosen, choose] = useState('')
  const [other, pick] = useState('')
  const names = [...files.keys()]
    .filter((path) => matches(path, query))
    .sort((a, b) => files.get(b)!.length - files.get(a)!.length)
  const file = names.includes(chosen) ? chosen : names[0]
  const edits = files.get(file) ?? []
  const pairs = new Map<string, Entry[]>()
  for (const edit of edits)
    for (const f of edit.files)
      if (f.path !== file) {
        const list = pairs.get(f.path) ?? []
        list.push(edit)
        pairs.set(f.path, list)
      }
  const ranked = [...pairs.keys()].sort((a, b) => pairs.get(b)!.length - pairs.get(a)!.length)
  const pair = pairs.has(other) ? other : ranked[0]
  const left = new Set(edits.map((c) => c.id)),
    right = new Set(files.get(pair)?.map((c) => c.id))
  const pulls = data.activity.pulls.filter(
    (p) => p.commits.some((id) => left.has(id)) && p.commits.some((id) => right.has(id)),
  )
  return (
    <section className="ls-pattern">
      <header>File patterns</header>
      {omitted > 0 && (
        <p>
          {omitted} commits omitted. Patterns compare up to 250 files per commit and 5,000 paths.
        </p>
      )}
      {!file ? (
        <p>No matching files in this history.</p>
      ) : (
        <>
          <div className="ls-panes">
            <article>
              <h3>Files by commit count</h3>
              {names.map((name) => (
                <button
                  className="ls-row"
                  key={name}
                  onClick={() => {
                    choose(name)
                    pick('')
                  }}
                  aria-pressed={file === name}
                >
                  <span>{name}</span>
                  {files.get(name)!.length}
                </button>
              ))}
            </article>
            <article>
              <h3>Changed alongside</h3>
              <button className="ls-link" onClick={() => onFile(file)}>
                {file}
              </button>
              {!pair && <p>No other files changed in these commits.</p>}
              {ranked.map((path) => (
                <button
                  className="ls-row"
                  key={path}
                  onClick={() => pick(path)}
                  aria-pressed={pair === path}
                >
                  <span>{path}</span>
                  {pairs.get(path)!.length}
                </button>
              ))}
            </article>
            {pair && (
              <article>
                <h3>
                  Together in {pairs.get(pair)!.length} of {edits.length} commits
                </h3>
                <button className="ls-link" onClick={() => onFile(pair)}>
                  {pair}
                </button>
                {pairs.get(pair)!.map((e) => (
                  <CommitRow key={e.id} id={e.id} onCommit={onCommit} />
                ))}
                {!!pulls.length && <h3>Pull requests touching both files</h3>}
                {pulls.map((p) => (
                  <PullRow key={p.number} n={p.number} onPull={onPull} />
                ))}
              </article>
            )}
          </div>
        </>
      )}
    </section>
  )
}
