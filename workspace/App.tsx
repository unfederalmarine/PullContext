import './styles.css'
import './workspace-shell.css'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Bot,
  Bookmark,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardCheck,
  Columns3,
  Focus,
  FolderGit2,
  GitBranch,
  GitMerge,
  GitPullRequest,
  Inbox,
  CircleAlert,
  List,
  LockKeyhole,
  Moon,
  Network,
  Paintbrush,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  UsersRound,
  X,
  Files,
} from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import wordmark from '../brand/pullcontext.svg'
import { Worktree } from '../worktree/Worktree'
import { Views } from '../views/Views'
import { Insights } from '../insights/Insights'
import { Roadmap } from './Maps'
import { Dependencies } from './Dependencies'
import { Details, Patterns, type Panel } from './Details'
import { byNumber, data } from './data'
import { defaultStyle, Display } from './display'
import { useBookmarks } from './bookmarks'
import { Appearance, backgrounds, colors } from './Appearance'
import './preferences.css'
import './local.css'

const tabs = [
  ['timeline', 'Worktree', GitBranch, '1'],
  ['roadmap', 'Roadmap', Route, 'r'],
  ['board', 'Board', Columns3, '2'],
  ['list', 'List', List, '3'],
  ['dependencies', 'Dependencies', Network, '5'],
  ['reviews', 'Reviews', ClipboardCheck, '8'],
  ['queue', 'Merge queue', GitMerge, 'q'],
  ['people', 'People', UsersRound, '4'],
  ['analytics', 'Analytics', ChartNoAxesCombined, '6'],
  ['reports', 'Reports', BookOpen, '9'],
  ['agents', 'Agents', Bot, '7'],
  ['workload', 'Workload', Activity, '0'],
] as const
type Mode = (typeof tabs)[number][0] | 'canvas' | 'patterns'
function route(): Mode {
  const hash = location.hash.slice(1)
  if (hash === 'canvas' || hash === 'patterns') return hash
  if (hash === 'releases') return 'roadmap'
  return tabs.find(([key]) => key === hash)?.[0] ?? 'timeline'
}
const open = data.activity.pulls.filter((p) => p.state === 'open' || p.state === 'draft')
const groups = [
  ['Open PRs', GitPullRequest, open],
  ['Awaiting review', Inbox, open.filter((p) => p.review === 'waiting')],
  ['Failing checks', CircleAlert, open.filter((p) => p.checks.some((c) => c.status === 'failed'))],
] as const
const viewport = matchMedia('(max-width: 900px)')

function App() {
  const [mode, setMode] = useState(route)
  const [narrow, resize] = useState(viewport.matches)
  const [collapsed, collapse] = useState(false)
  const [focus, setFocus] = useState(false)
  const [drawer, showDrawer] = useState(false)
  const [dark, setDark] = useState(false)
  const [bg, setBg] = useState(0)
  const [customizing, customize] = useState(false)
  const [color, accent] = useState(0)
  const [display, setDisplay] = useState(defaultStyle)
  const saved = useBookmarks().flatMap((id) => byNumber.get(id) ?? [])
  const [query, setQuery] = useState('')
  const [panels, setPanels] = useState<Panel[]>([])
  const [past, setPast] = useState<Mode[]>([])
  const panel = panels.at(-1)
  const input = useRef<HTMLInputElement>(null)
  const drawerRef = useRef<HTMLDialogElement>(null)
  const rail = collapsed && !narrow
  const searchRequested = useRef(false)
  function requestSearch() {
    if (input.current && (!narrow || drawerRef.current?.open)) {
      input.current.focus()
      return
    }
    searchRequested.current = true
    setFocus(false)
    collapse(false)
    showDrawer(narrow)
  }
  function navigate(next: Mode, back = false) {
    showDrawer(false)
    setPanels([])
    customize(false)
    setQuery('')
    if (next === mode) return
    if (!back) setPast((items) => [...items.slice(-32), mode])
    setMode(next)
    // Update the local URL without a second, delayed hashchange resetting search.
    history.pushState(null, '', '#' + next)
  }
  function goBack() {
    const next = past.at(-1)
    if (next) {
      setPast(past.slice(0, -1))
      navigate(next, true)
    }
  }
  function inspect(p: Panel) {
    showDrawer(false)
    setPanels((prev) => [...prev.slice(-24), p])
  }
  const actions = {
    onCommit: (id: string) => inspect({ kind: 'commit', id }),
    onPull: (number: number) => inspect({ kind: 'pull', number }),
    onFile: (path: string) => inspect({ kind: 'file', path }),
  }
  const props = { data, query, ...actions }
  useEffect(() => {
    function hash() {
      setMode(route())
      setPanels([])
      showDrawer(false)
      setQuery('')
    }
    function adjust() {
      resize(viewport.matches)
      showDrawer(false)
    }
    window.addEventListener('hashchange', hash)
    viewport.addEventListener('change', adjust)
    return () => {
      window.removeEventListener('hashchange', hash)
      viewport.removeEventListener('change', adjust)
    }
  }, [])
  useLayoutEffect(() => {
    const el = drawerRef.current
    if (drawer && el && !el.open) el.showModal()
    if (!drawer) el?.close()
    if (searchRequested.current && input.current && (!narrow || el?.open)) {
      input.current.focus()
      searchRequested.current = false
    }
  }, [drawer, narrow, focus, rail])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (panel || document.querySelector('dialog[open]:not(.ls-drawer)')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        requestSearch()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
      if (e.key === 'Escape') {
        if (document.activeElement === input.current && query) {
          e.preventDefault()
          setQuery('')
        } else if (focus) setFocus(false)
        return
      }
      if (
        e.target instanceof Element &&
        e.target.closest('input,select,textarea,[role="textbox"],[contenteditable],dialog')
      )
        return
      const next = tabs.find((t) => t[3] === e.key.toLowerCase())
      if (next) navigate(next[0])
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  const sidebar = (
    <aside className="ui-as-side" aria-label="Local workspace">
      <div className="ls-heading">
        {!rail && (
          <button aria-label="PullContext Local guide" onClick={() => inspect({ kind: 'guide' })}>
            <img src={wordmark} alt="PullContext" />
          </button>
        )}
        <IconButton
          size="sm"
          label={narrow ? 'Close navigation' : rail ? 'Expand sidebar' : 'Collapse sidebar'}
          icon={narrow ? <X /> : rail ? <PanelLeftOpen /> : <PanelLeftClose />}
          onClick={() => (narrow ? showDrawer(false) : collapse(!rail))}
        />
      </div>
      {!rail && (
        <button
          className="ui-as-side__item ls-project"
          aria-haspopup="dialog"
          onClick={() => inspect({ kind: 'branches' })}
        >
          <FolderGit2 />
          <span>{data.name}</span>
          <ChevronDown size={13} />
        </button>
      )}
      {rail ? (
        <IconButton label="Search" icon={<Search />} size="sm" onClick={requestSearch} />
      ) : (
        <label className="ui-as-side__search" data-filtered={query ? true : undefined}>
          <Search />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                showDrawer(false)
                input.current?.blur()
              }
            }}
            ref={input}
            placeholder="Search snapshot"
            aria-label="Search this view"
          />
          {!query && <kbd>⌘ K</kbd>}
        </label>
      )}
      <div className="ui-as-side__nav">
        <nav className="side-tabs" aria-label="Workspace views">
          {tabs.map(([key, label, Icon, shortcut]) => (
            <button
              key={key}
              className="ui-as-side__item"
              data-mode={key}
              title={label + ' · ' + shortcut.toUpperCase()}
              aria-label={label}
              aria-pressed={key === mode || (mode === 'canvas' && key === 'timeline')}
              onClick={() => navigate(key)}
            >
              <Icon />
              {!rail && <span>{label}</span>}
            </button>
          ))}
        </nav>
        {!rail && (
          <>
            <details className="side-section" open>
              <summary>
                Pull requests
                <ChevronDown />
              </summary>
              <div className="ui-as-side__group">
                {groups.map(([label, Icon, rows], i) => (
                  <button
                    key={label}
                    className="ui-as-side__item"
                    aria-current={i === 0 && mode === 'timeline' ? 'page' : undefined}
                    onClick={() => inspect({ kind: 'group', label, rows })}
                  >
                    <Icon />
                    <span>{label}</span>
                    {rows.length}
                  </button>
                ))}
                <button
                  className="ui-as-side__item"
                  onClick={() => inspect({ kind: 'group', label: 'Bookmarks', rows: saved })}
                >
                  <Bookmark />
                  <span>Bookmarks</span>
                  {saved.length}
                </button>
              </div>
            </details>
            <button
              className="ui-as-side__item ls-patterns"
              aria-pressed={mode === 'patterns'}
              onClick={() => navigate('patterns')}
            >
              <Files />
              <span>File patterns</span>
            </button>
          </>
        )}
      </div>
      <div className="ls-bottom">
        <button
          className="ui-as-side__item"
          title="Branch settings"
          aria-label="Branch settings"
          onClick={() => inspect({ kind: 'branches' })}
        >
          <SlidersHorizontal />
          {!rail && 'Branch settings'}
        </button>
        <div className="side-actions">
          <IconButton
            label="Back"
            size="sm"
            disabled={!past.length}
            icon={<ArrowLeft />}
            onClick={goBack}
          />
          <IconButton
            label="Change background"
            size="sm"
            icon={<Paintbrush />}
            onClick={() => {
              showDrawer(false)
              customize(true)
            }}
          />
          <IconButton
            label={dark ? 'Light mode' : 'Dark mode'}
            size="sm"
            icon={dark ? <Sun /> : <Moon />}
            onClick={() => setDark(!dark)}
          />
          <IconButton
            label="Focus mode"
            size="sm"
            icon={<Focus />}
            onClick={() => {
              showDrawer(false)
              setFocus(true)
            }}
          />
        </div>
        <div className="side-account">
          {!rail && (
            <button className="ui-as-side__item" onClick={() => inspect({ kind: 'guide' })}>
              <span className="ls-avatar">
                <LockKeyhole size={12} />
              </span>
              {data.demo ? 'Demo workspace' : 'Offline snapshot'}
              <ChevronDown size={13} />
            </button>
          )}
          <IconButton
            label="Local settings and guide"
            icon={<Settings />}
            size="sm"
            onClick={() => inspect({ kind: 'guide' })}
          />
        </div>
      </div>
    </aside>
  )
  return (
    <Display.Provider value={display}>
      <div
        data-compact={display.compact || undefined}
        data-dashed={display.dashed || undefined}
        style={{ '--accent': colors[color] } as React.CSSProperties}
        className={[
          'app framed',
          backgrounds[bg],
          mode === 'canvas' ? 'map-mode' : 'timeline-mode',
          dark ? 'dark' : '',
          focus ? 'focus' : '',
        ].join(' ')}
      >
        <div
          className="ui-as-app"
          data-narrow={narrow || undefined}
          data-collapsed={rail || undefined}
          data-quiet={focus || undefined}
        >
          {!narrow && !focus && sidebar}
          {narrow && (
            <dialog
              className="ls-drawer"
              aria-label="Navigation"
              ref={drawerRef}
              onCancel={() => showDrawer(false)}
              onClick={(e) => {
                if (e.target === drawerRef.current) showDrawer(false)
              }}
            >
              {sidebar}
            </dialog>
          )}
          <main className="ui-as-main" data-view={mode}>
            {(focus || narrow) && (
              <div className="ls-mobile">
                <IconButton
                  size="sm"
                  label={focus ? 'Exit focus mode' : 'Open navigation'}
                  icon={<PanelLeftOpen />}
                  onClick={() => (focus ? setFocus(false) : showDrawer(true))}
                />
                <img src={wordmark} alt="PullContext" />
                {data.activity.pulls.length > 0 && (
                  <button
                    className="ls-open-count"
                    onClick={() => inspect({ kind: 'group', label: 'Open PRs', rows: open })}
                    title="Open pull requests in this snapshot"
                  >
                    {open.length} open
                  </button>
                )}
                <small>
                  <LockKeyhole size={12} />
                  {data.demo ? 'Demo' : 'Offline'}
                </small>
              </div>
            )}
            {(focus || narrow) && query && (
              <button className="ls-clear" onClick={() => setQuery('')}>
                Clear search <X size={14} />
              </button>
            )}
            {mode === 'timeline' || mode === 'canvas' ? (
              <Worktree
                {...props}
                view={mode}
                onView={navigate}
                settings={() => inspect({ kind: 'branches' })}
              />
            ) : mode === 'roadmap' ? (
              <Roadmap {...props} />
            ) : mode === 'dependencies' ? (
              <Dependencies {...props} />
            ) : mode === 'patterns' ? (
              <Patterns {...props} />
            ) : mode === 'agents' ||
              mode === 'workload' ||
              mode === 'reports' ||
              mode === 'analytics' ? (
              <Insights {...props} mode={mode} />
            ) : (
              <Views {...props} onQuery={setQuery} key={mode} mode={mode} />
            )}
          </main>
          {customizing && (
            <Appearance
              bg={bg}
              choose={setBg}
              color={color}
              accent={accent}
              update={setDisplay}
              dark={dark}
              theme={setDark}
              close={() => customize(false)}
            />
          )}
          {panel && (
            <Details
              panel={panel}
              inspect={inspect}
              close={() => setPanels([])}
              back={panels.length > 1 ? () => setPanels((p) => p.slice(0, -1)) : undefined}
              {...actions}
            />
          )}
        </div>
      </div>
    </Display.Provider>
  )
}
createRoot(document.getElementById('app')!).render(<App />)
