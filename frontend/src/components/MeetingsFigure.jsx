import GLYPHS from '../data/astro_glyphs.json'
import { dateOf, yearName } from '../utils/calendar'
import { ELEMENT_COLOR, signOf } from '../utils/pairCycle'
import { directionOf } from '../utils/planetCycle'
import { ZODIAC_META } from '../utils/planets'

const LINE = '214,223,236'
const [LETTER, HIGH] = [5.6, 10.5] // pixels of a year, for finding out what would cover what

const overlap = (a, b) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < HIGH

/**
 * The meetings of a cycle of two planets on the zodiac, up to number `index`, joined in their order as in Kepler's drawing of Jupiter and Saturn. The next one is a ring.
 * 0° Aries is at the left, as on the wheel in World. A `small` one has no signs and years. The sign of the meeting is bright, and where the cycle has ages of the elements, all signs of its element.
 */
export default function MeetingsFigure({ cycle: { meetings, before, inward, ages }, index, zodiac, size, small, label }) {
  const middle = size / 2
  const ring = middle - (small ? 6 : 50)
  const band = small ? 7 : Math.max(18, size * 0.045)
  const inner = ring - band
  const at = (longitude, radius) => directionOf(longitude).map(value => middle + value * radius)
  const placeOf = i => meetings[i].place[zodiac]
  const here = signOf(placeOf(index))
  const first = Math.max(0, index - before)
  const shown = meetings.slice(first, index + 1).map((_, i) => first + i)
  const next = meetings[index + 1] && index + 1
  const depth = i => inward ? inner * (1 - 0.066 * (index + 1 - i)) : inner // the next one is always at the ring
  const spot = i => at(placeOf(i), depth(i))
  const strength = i => Math.max(0.1, 1 - (index - i) / (before + 1)) ** 1.6

  // The years of the next meeting, this one and those before it, as long as they do not cover each other.
  const years = []
  for (const i of small ? [] : [index, ...(next ? [next] : []), ...shown.slice(0, -1).reverse()].slice(0, ages ? 4 : undefined)) {
    const [x, y] = directionOf(placeOf(i))
    const away = ring + 11 + (ages && i === next ? 13 * Math.abs(y) : 0)
    const text = yearName(dateOf(meetings[i].time).year)
    const width = text.length * LETTER + 6
    const isInside = inward && i !== next
    const side = isInside || x > 0.35 ? 1 : x < -0.35 ? -1 : 0
    const [left, top] = isInside ? [spot(i)[0] + 11, spot(i)[1]] : [middle + x * away, middle + y * away]
    const year = { i, text, side, width, left, x: left + side * width / 2, y: top + 4 }
    const fits = Math.abs(year.x - middle) + width / 2 < middle + 6 && !years.some(other => overlap(year, other))
    if (ages || fits) years.push(year)
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} direction="ltr" className="block tabular-nums">
      {ZODIAC_META.map((sign, i) => {
        const [a, b, c, d] = [at(i * 30, ring), at(i * 30 + 30, ring), at(i * 30 + 30, inner), at(i * 30, inner)]
        const isOn = ages ? sign.element === here.element : sign.name === here.name
        const [x, y] = at(i * 30 + 15, ring - band / 2)
        const scale = band * 0.62 / 1000
        return (
          <g key={sign.name}>
            <path d={`M${a} A${ring},${ring} 0 0 0 ${b} L${c} A${inner},${inner} 0 0 1 ${d}Z`} fill={ELEMENT_COLOR[sign.element]} fillOpacity={isOn ? 0.42 : 0.1}
              stroke="#050b14" strokeWidth="1"/>
            {!small && <path d={GLYPHS[sign.name]} transform={`translate(${x} ${y}) scale(${scale})`} fill={isOn ? '#fff' : `rgba(${LINE},0.6)`}/>}
          </g>
        )
      })}
      {shown.slice(1).map(i => {
        const [[x1, y1], [x2, y2]] = [spot(i - 1), spot(i)]
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={`rgb(${LINE})`} strokeOpacity={strength(i)} strokeWidth={small ? 0.8 : 1.1}/>
      })}
      {next && (() => {
        const [[x1, y1], [x2, y2]] = [spot(index), spot(next)]
        return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={`rgb(${LINE})`} strokeOpacity="0.45" strokeWidth={small ? 0.8 : 1} strokeDasharray="2 4"/>
      })()}
      {shown.map(i => {
        const [cx, cy] = spot(i)
        return <circle key={i} cx={cx} cy={cy} r={(i === index ? 5 : 3) * (small ? 0.7 : 1)} fill={i === index ? '#fff' : ELEMENT_COLOR[signOf(placeOf(i)).element]} fillOpacity={0.25 + 0.75 * strength(i)}/>
      })}
      {next && (() => {
        const [cx, cy] = spot(next)
        return <circle cx={cx} cy={cy} r={small ? 2.4 : 3.5} fill="#050b14" stroke={ELEMENT_COLOR[signOf(placeOf(next)).element]} strokeWidth="1.3"/>
      })()}
      {years.map(({ i, text, side, left, y }) => (
        <text key={i} x={left} y={y} textAnchor={['end', 'middle', 'start'][side + 1]} fontSize="11" fill={i === index ? '#fff' : `rgba(${LINE},0.7)`}>{text}</text>
      ))}
    </svg>
  )
}
