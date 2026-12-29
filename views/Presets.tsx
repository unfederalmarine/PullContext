import { useRef, useState } from 'react'
import { ListFilter, Trash2, X } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { Button } from '@/components/ui/button'

type Filters = {
  source: 'pulls' | 'commits'
  filter: 'all' | 'open' | 'merged' | 'saved'
  member: string
  label: string
  query: string
}

// Board and List are mutually exclusive. Preserve named views across switches
// within this report, without retaining the snapshot or writing to disk.
const presets = new Map<string, Filters>()

function describe({ source, filter, member, label, query }: Filters) {
  const type = source === 'pulls' ? 'pull requests' : 'commits'
  const title =
    filter === 'open' && source === 'commits'
      ? 'Merge commits'
      : filter[0].toUpperCase() + filter.slice(1) + ' ' + type
  return [title, member, label, query.trim()].filter(Boolean).join(' · ')
}

export function Presets({
  current,
  apply,
}: {
  current: Filters
  apply: (preset: Filters) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [items, setItems] = useState(() => [...presets])
  const title = name.trim()
  const duplicate = presets.has(title)
  function save() {
    if (!title || duplicate) return
    presets.set(title, current)
    setItems([...presets])
    setName('')
  }
  return (
    <>
      <IconButton
        label="Saved filters"
        title="Saved filters"
        icon={<ListFilter size={16} />}
        size="sm"
        onClick={() => dialog.current?.showModal()}
      />
      <dialog
        ref={dialog}
        aria-label="Saved filters"
        className="ls-detail pv-presets"
        onClose={() => setName('')}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <div>
          <header>
            <strong>Saved filters</strong>
            <IconButton
              size="sm"
              icon={<X />}
              label="Close saved filters"
              onClick={() => dialog.current?.close()}
            />
          </header>
          <section>
            <label className="pv-field">
              Filter name
              <input
                value={name}
                maxLength={55}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
                }}
                placeholder="e.g. Release reviews"
              />
            </label>
            <p>{describe(current)}</p>
            {duplicate && <span role="status">Choose a different name.</span>}
            <Button size="sm" disabled={!title || duplicate} onClick={save}>
              Save current filters
            </Button>
            <p>Available in Board and List until you reload this report.</p>
            {items.map(([key, preset]) => (
              <div key={key} className="pv-preset">
                <button
                  className="ls-row"
                  aria-label={'Apply ' + key}
                  onClick={() => {
                    apply(preset)
                    dialog.current?.close()
                  }}
                >
                  <span>
                    {key}
                    <small>{describe(preset)}</small>
                  </span>
                </button>
                <IconButton
                  size="sm"
                  icon={<Trash2 />}
                  label={'Delete ' + key}
                  onClick={() => {
                    presets.delete(key)
                    setItems([...presets])
                  }}
                />
              </div>
            ))}
          </section>
        </div>
      </dialog>
    </>
  )
}
