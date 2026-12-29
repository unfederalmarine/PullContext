import { useId, useState, useSyncExternalStore } from 'react'
import { Bookmark, Check, Heart, LockKeyhole, Star, X } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { toggleBookmark, useBookmarks } from '../workspace/bookmarks'
import { byNumber, type Request } from '../workspace/data'
import { blockers } from './pulls'

export type Bucket = 'inbox' | 'later' | 'done'
type Review = {
  bucket: Bucket
  priority: boolean
  notes: string
  tags: string[]
  confidence: number
  handoff: string
}
const blank: Review = {
  bucket: 'inbox',
  priority: false,
  notes: '',
  tags: [],
  confidence: 0,
  handoff: '',
}
let reviews = new Map<number, Review>()
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useReviews = () => useSyncExternalStore(subscribe, () => reviews)
export function editReview(id: number, patch: Partial<Review>) {
  reviews = new Map(reviews).set(id, { ...(reviews.get(id) ?? blank), ...patch })
  for (const listener of listeners) listener()
}

export function BookmarkButton({ number }: { number: number }) {
  const saved = useBookmarks().includes(number)
  const label = saved ? 'Remove bookmark' : 'Bookmark'
  return (
    <IconButton
      size="sm"
      className="pv-pin"
      icon={<Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />}
      label={label + ' #' + number}
      title={label}
      pressed={saved}
      onClick={() => toggleBookmark(number)}
    />
  )
}

export function PriorityButton({ number }: { number: number }) {
  const active = !!useReviews().get(number)?.priority
  const label = active ? 'Remove priority' : 'Prioritize'
  return (
    <IconButton
      size="sm"
      className="pv-priority"
      icon={<Heart size={15} fill={active ? 'currentColor' : 'none'} />}
      label={label + ' #' + number}
      title={label}
      pressed={active}
      onClick={() => editReview(number, { priority: !active })}
    />
  )
}

type Tab = 'brief' | 'notes' | 'handoff'
export function ReviewTools({
  pull,
  draft = false,
  children,
}: {
  pull: Request
  draft?: boolean
  children: React.ReactNode
}) {
  const [tab, setTab] = useState<Tab>(draft ? 'handoff' : 'brief')
  const id = useId()
  const [tag, setTag] = useState('')
  const record = useReviews().get(pull.number) ?? blank
  const change = (patch: Partial<Review>) => editReview(pull.number, patch)
  const addTag = () => {
    const value = tag.trim()
    if (!value || record.tags.length >= 8) return
    if (!record.tags.some((t) => t.toLowerCase() === value.toLowerCase()))
      change({ tags: [...record.tags, value] })
    setTag('')
  }
  const suggestions = blockers(pull, byNumber)
  const summary = [
    '#' + pull.number + ' ' + pull.title,
    pull.branch + (pull.targetBranch ? ' → ' + pull.targetBranch : ''),
    ...suggestions.map((item) => '• ' + item),
  ].join('\n')

  return (
    <div className="pv-editor">
      <SegmentedControl
        aria-label="Review tools"
        size="sm"
        variant="underline"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'brief', label: 'Brief' },
          { value: 'notes', label: 'Notes' },
          { value: 'handoff', label: 'Handoff' },
        ]}
      />
      {tab === 'brief' ? (
        children
      ) : (
        <>
          <div className="pv-private">
            <LockKeyhole size={14} />
            Private to this tab. Reloading clears your work.
          </div>
          {tab === 'notes' ? (
            <>
              <label className="pv-field">
                Private review notes
                <textarea
                  value={record.notes}
                  rows={5}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="What would you like to check?"
                  maxLength={4000}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              </label>
              <div className="pv-field">
                <label htmlFor={id}>Private tags</label>
                <div className="pv-labels">
                  {record.tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-label={'Remove tag ' + t}
                      onClick={() => change({ tags: record.tags.filter((x) => x !== t) })}
                    >
                      {t}
                      <X size={12} />
                    </button>
                  ))}
                </div>
                {record.tags.length < 8 && (
                  <div className="pv-tag-control">
                    <input
                      id={id}
                      value={tag}
                      onChange={(e) => setTag(e.target.value)}
                      maxLength={32}
                      placeholder="Add a tag to find this review"
                      autoComplete="off"
                      spellCheck={false}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault()
                          addTag()
                        }
                      }}
                    />
                    <Button size="sm" variant="secondary" disabled={!tag.trim()} onClick={addTag}>
                      Add tag
                    </Button>
                  </div>
                )}
              </div>
              <div className="pv-rating" role="group" aria-label="Review confidence">
                <span>Review confidence</span>
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    type="button"
                    key={score}
                    aria-label={score + ' out of 5'}
                    aria-pressed={record.confidence === score}
                    onClick={() => change({ confidence: record.confidence === score ? 0 : score })}
                  >
                    <Star size={17} fill={record.confidence >= score ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              <Button size="sm" variant="secondary" onClick={() => setTab('handoff')}>
                Prepare handoff
              </Button>
            </>
          ) : (
            <>
              <label className="pv-field">
                Private review draft
                <textarea
                  rows={8}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Summarize what changed and what still needs a second look…"
                  maxLength={8000}
                  value={record.handoff}
                  onChange={(e) => change({ handoff: e.target.value })}
                />
              </label>
              <div className="pv-draft-actions">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!!record.handoff || summary.length > 8000}
                  onClick={() => change({ handoff: summary })}
                >
                  Start from brief
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={
                    !record.notes.trim() ||
                    record.handoff.includes(record.notes) ||
                    record.handoff.length + 2 + record.notes.length > 8000
                  }
                  onClick={() =>
                    change({ handoff: [record.handoff, record.notes].filter(Boolean).join('\n\n') })
                  }
                >
                  Add notes
                </Button>
                {record.handoff.trim() && (
                  <span>
                    <Check size={14} />
                    In Draft review
                  </span>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
