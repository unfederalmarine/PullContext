import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { ArrowDown, Check as Tick, CircleDashed, FileInput, X } from 'lucide-react'
import { Portrait } from '../Portrait'
import { stamp, type Commit, type Check, type ViewProps } from './model'

export function PageTitle({
  title,
  sample,
  children,
}: {
  title: string
  sample: boolean
  children?: ReactNode
}) {
  return (
    <div className="pcx-toolbar">
      <h2>{title}</h2>
      <Badge tone={sample ? 'purple' : 'neutral'}>{sample ? 'Sample' : 'Local'}</Badge>
      <div className="pcx-grow" />
      {children}
    </div>
  )
}
export function Missing({ feed, query }: { feed?: string; query?: string }) {
  return (
    <div className="pcx-blank">
      <EmptyState
        icon={<FileInput size={20} />}
        title={query ? 'No matches' : feed ? 'No ' + feed + ' imported' : 'No activity in this view'}
        text={
          query
            ? 'Try another search.'
            : feed
              ? 'Include ' + feed + ' in an activity file, then run Local with --activity.'
              : 'Try a longer date range or a different filter.'
        }
      />
    </div>
  )
}

const states = {
  passed: ['Passed', 'success', Tick],
  pending: ['Pending', 'warning', CircleDashed],
  failed: ['Failed', 'danger', X],
  unknown: ['No results', 'neutral', CircleDashed],
} as const
export function Status({ value }: { value: Check['status'] | 'unknown' }) {
  const [label, tone, Icon] = states[value]
  return (
    <Badge tone={tone} icon={<Icon size={12} />}>
      {label}
    </Badge>
  )
}
export function List<T>({
  items,
  render,
  limit = 10,
  empty = 'Nothing to show.',
}: {
  items: T[]
  render: (t: T, i: number) => ReactNode
  limit?: number
  empty?: string
}) {
  const [size, set] = useState(limit)
  if (!items.length) return <div className="pcx-none">{empty}</div>
  return (
    <>
      {items.slice(0, size).map(render)}
      {size < items.length && (
        <div className="pcx-more">
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowDown size={13} />}
            onClick={() => set(size + limit)}
          >
            Show {Math.min(items.length - size, limit)} more
          </Button>
        </div>
      )}
    </>
  )
}
export function CommitList({
  items,
  onCommit,
  data,
}: { items: Commit[] } & Pick<ViewProps, 'onCommit' | 'data'>) {
  return (
    <List
      items={items}
      render={(c) => (
        <button className="pcx-row" key={c.id} onClick={() => onCommit(c.id)}>
          <Portrait name={c.author} demo={data.demo} size={24} />
          <span className="pcx-grow">
            <strong>{c.subject}</strong>
            <small>
              {c.author} · {stamp(c.time)}
            </small>
          </span>
          <code>{c.id.slice(0, 7)}</code>
        </button>
      )}
    />
  )
}
export function Pick({
  choices,
  value,
  onChange,
  label,
}: {
  choices: [string, string][]
  value: string
  onChange: (v: string) => void
  label: string
}) {
  return (
    <select
      className="pcx-select"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {choices.map(([v, title]) => (
        <option key={v} value={v}>
          {title}
        </option>
      ))}
    </select>
  )
}
export function Metric({
  title,
  value,
  note,
  icon,
}: {
  title: string
  value: ReactNode
  note: string
  icon: ReactNode
}) {
  return (
    <div className="pcx-metric pcx-panel">
      <span>
        {icon}
        {title}
      </span>
      <div>
        <b>{value}</b>
        <small>{note}</small>
      </div>
    </div>
  )
}
export function AgentMark({ index }: { index: number }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      className={'pcx-color-' + (index % 6)}
      aria-hidden="true"
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
        i === 4 || (i + index) % 7 === 0 ? null : (
          <rect
            x={(i % 3) * 5}
            y={Math.floor(i / 3) * 5}
            width="3.5"
            height="3.5"
            rx=".7"
            fill="currentColor"
            key={i}
          />
        ),
      )}
    </svg>
  )
}
