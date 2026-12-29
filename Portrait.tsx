import { useContext } from 'react'
import { Display } from './workspace/display'
import symbol1 from './brand/people/maya.png'
import symbol2 from './brand/people/jonas.png'
import symbol3 from './brand/people/leo.png'
import symbol4 from './brand/people/ines.png'
import symbol5 from './brand/people/tomas.png'
const examples = [symbol1, symbol2, symbol3, symbol4, symbol5]
const names = ['Ada Brooks', 'Emil Lane', 'Noor Ellis', 'Jules Bell', 'Theo Wells']
const accents = ['#2862c7', '#9c642a', '#137d6a', '#9753c7', '#d04264']
export function Portrait({
  name,
  size = 24,
  demo = false,
}: {
  name: string
  size?: number
  demo?: boolean
}) {
  const style = useContext(Display)
  const custom = style.avatars.get(name)
  const index = custom ?? (style.initials || !demo ? -1 : names.indexOf(name))
  const tone =
    accents[Array.from(name).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % accents.length, 0)]
  const shape = { width: size, height: size, borderRadius: '50%', flexShrink: 0 }
  if (index >= 0 && index < examples.length)
    return <img src={examples[index]} style={shape} alt="" />
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => Array.from(n)[0])
    .join('')
    .toUpperCase()
  return (
    <span
      aria-hidden="true"
      style={{
        ...shape,
        color: tone,
        backgroundColor: 'color-mix(in srgb,' + tone + ' 15%,white)',
        fontSize: Math.round(size * 0.39),
        fontWeight: 600,
        display: 'inline-grid',
        placeItems: 'center',
      }}
    >
      {letters || '·'}
    </span>
  )
}
