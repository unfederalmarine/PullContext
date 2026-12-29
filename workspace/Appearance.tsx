import { useLayoutEffect, useRef, useState, useContext } from 'react'
import { Display, defaultStyle } from './display'
import { Portrait } from '../Portrait'
import { data } from './data'
import { Check, X } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { SegmentedControl } from '@/components/ui/segmented-control'

export const backgrounds = ['plain', 'dots', 'grid', 'sky']
export const colors = ['#215af5', '#087965', '#8248be', '#c04228', '#b43177', '#52525c']
const people = [...new Set(data.commits.map((c) => c.author))].sort()
export function Appearance({
  update,
  bg,
  choose,
  color,
  accent,
  dark,
  theme,
  close,
}: {
  update: (style: typeof defaultStyle) => void
  bg: number
  choose: (n: number) => void
  color: number
  accent: (n: number) => void
  dark: boolean
  theme: (on: boolean) => void
  close: () => void
}) {
  const style = useContext(Display)
  const [person, select] = useState(people[0])
  const change = (value: number) => {
    const avatars = new Map(style.avatars)
    if (value === -2) avatars.delete(person)
    else avatars.set(person, value)
    update({ ...style, avatars })
  }
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="ls-customize"
      aria-label="Appearance"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <h2>Appearance</h2>
          <IconButton icon={<X />} size="sm" label="Close appearance" onClick={close} />
        </header>
        <SegmentedControl
          aria-label="Theme"
          size="sm"
          value={dark ? 'Dark' : 'Light'}
          options={['Light', 'Dark'].map((label) => ({ value: label, label }))}
          onChange={(value) => theme(value === 'Dark')}
        />
        <strong>Background</strong>
        <div className="ls-swatches">
          {['Plain', 'Dots', 'Grid', 'Paper Sky'].map((label, i) => (
            <button key={i} onClick={() => choose(i)} aria-pressed={bg === i}>
              <span className={'ls-preview ls-' + backgrounds[i]} />
              {label}
            </button>
          ))}
        </div>
        <strong>Accent color</strong>
        <div className="ls-colors">
          {['Blue', 'Green', 'Purple', 'Orange', 'Pink', 'Slate'].map((label, i) => (
            <button
              key={i}
              style={{ backgroundColor: colors[i] }}
              aria-pressed={color === i}
              aria-label={label}
              onClick={() => accent(i)}
            >
              {color === i && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="ls-options">
          {(
            [
              ['compact', 'Compact rows'],
              ['dashed', 'Dashed history lines'],
              ['initials', 'Use initials by default'],
            ] as const
          ).map(([id, label]) => (
            <label key={id}>
              {label}
              <input
                type="checkbox"
                checked={style[id]}
                onChange={() => update({ ...style, [id]: !style[id] })}
              />
            </label>
          ))}
        </div>
        {person && (
          <div className="ls-options">
            <strong>Contributor avatar</strong>
            <label>
              <Portrait name={person} demo={data.demo} />
              <select
                aria-label="Contributor"
                value={person}
                onChange={(e) => select(e.target.value)}
              >
                {people.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Style
              <select
                aria-label="Avatar"
                value={style.avatars.get(person) ?? -2}
                onChange={(e) => change(Number(e.target.value))}
              >
                <option value={-2}>Default</option>
                <option value={-1}>Initials</option>
                {[0, 1, 2, 3, 4].map((i) => (
                  <option key={i} value={i}>
                    Pixel portrait {i + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <button
          className="ls-reset"
          onClick={() => {
            update(defaultStyle)
            accent(0)
            choose(0)
            theme(false)
          }}
        >
          Reset appearance
        </button>
      </div>
    </dialog>
  )
}
