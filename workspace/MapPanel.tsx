import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Check, ChevronRight, CircleDashed, CircleX, X } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { Portrait } from '../Portrait'
import { byNumber, data, type Request } from './data'
import './maps.css'

// Use the native focus trap and restore focus to the map when the panel closes.
export function MapPanel({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="pc-map-panel"
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <header>
        <strong>{title}</strong>
        <IconButton size="sm" label={'Close ' + title.toLowerCase()} icon={<X />} onClick={close} />
      </header>
      <div className="pc-map-panel-body">{children}</div>
    </dialog>
  )
}

export function Identity({ label, name }: { label: string; name?: string }) {
  if (!name) return null
  return (
    <div className="pc-map-person">
      <span>{label}</span>
      <Portrait name={name} size={18} demo={data.demo} />
      <bdi>{name}</bdi>
    </div>
  )
}

export function Checks({ checks }: Pick<Request, 'checks'>) {
  return checks.length ? (
    checks.map(({ name, status }, i) => {
      const Icon = { passed: Check, failed: CircleX, pending: CircleDashed }[status]
      return (
        <div className="pc-map-result" key={i} data-status={status}>
          <Icon size={14} />
          <bdi>{name}</bdi>
          <span>{status}</span>
        </div>
      )
    })
  ) : (
    <p>No checks recorded</p>
  )
}

export function RelatedPull({
  id,
  onPull,
  role = 'both',
}: {
  id: number
  onPull: (n: number) => void
  role?: 'both' | 'authors' | 'mergers'
}) {
  const p = byNumber.get(id)
  return (
    <article className="pc-map-related">
      <small>
        #{id}
        {p && (
          <>
            {' '}
            · {p.state} · <bdi>{p.branch}</bdi>
            {p.targetBranch && (
              <>
                {' '}
                → <bdi>{p.targetBranch}</bdi>
              </>
            )}
          </>
        )}
      </small>
      {p ? (
        <>
          <button onClick={() => onPull(id)} aria-label={'Inspect PR #' + id + ' · ' + p.title}>
            <bdi>{p.title}</bdi>
            <ChevronRight size={14} />
          </button>
          {role !== 'mergers' && <Identity label="Author" name={p.author} />}
          {role !== 'authors' && p.state === 'merged' && (
            <Identity label="Merged by" name={p.mergedBy} />
          )}
        </>
      ) : (
        <p>PR details unavailable in this snapshot.</p>
      )}
    </article>
  )
}

export function pullText(id: number) {
  const p = byNumber.get(id)
  return ['#' + id, p?.title, p?.branch, p?.targetBranch, p?.author, p?.mergedBy, p?.state].join(
    ' ',
  )
}
