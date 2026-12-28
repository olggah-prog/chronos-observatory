import GLYPHS from '../data/astro_glyphs.json'
import { yearName } from '../utils/calendar'
import { ELEMENT_COLOR, meetings, signOf, yearOf } from '../utils/greatConjunctions'
import { directionOf } from '../utils/planetCycle'
import { ZODIAC_META } from '../utils/planets'

const BEFORE = 12 // how many meetings back the lines are drawn: about 240 years
const LINE = '214,223,236'

/**
 * The meetings of Jupiter and Saturn on the zodiac, up to number `index`, joined in their order as in Kepler's drawing. The next one is a ring.
 * 0° Aries is at the left, as on the wheel in World. A `small` one has no signs and years.
 */
export default function TrigonFigure({ index, zodiac, size, small, label }) {
  const middle = size / 2
  const ring = middle - (small ? 6 : 50)
  const band = small ? 7 : Math.max(18, size * 0.045)
  const inner = ring - band
  const at = (longitude, radius) => directionOf(longitude).map(value => middle + value * radius)
  const placeOf = i => meetings[i].place[zodiac]
  const element = signOf(placeOf(index)).element
  const first = Math.max(0, index - BEFORE)
  const shown = meetings.slice(first, index + 1).map((_, i) => first + i)
  const next = meetings[index + 1] && index + 1
  const strength = i => Math.max(0.1, 1 - (index - i) / (BEFORE + 1)) ** 1.6

  const yearLabel = i => {
    const [x, y] = directionOf(placeOf(i))
    const away = ring + 11 + (i === next ? 13 * Math.abs(y) : 0)
    return (
      <text key={i} x={middle + x * away} y={middle + y * away + 4} textAnchor={x > 0.35 ? 'start' : x < -0.35 ? 'end' : 'middle'} fontSize="11"
        fill={i === index ? '#fff' : `rgba(${LINE},0.7)`}>{yearName(yearOf(meetings[i].time))}</text>
    )
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} direction="ltr" className="block tabular-nums">
      {ZODIAC_META.map((sign, i) => {
        const [a, b, c, d] = [at(i * 30, ring), at(i * 30 + 30, ring), at(i * 30 + 30, inner), at(i * 30, inner)]
        const isOn = sign.element === element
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
        const [[x1, y1], [x2, y2]] = [at(placeOf(i - 1), inner), at(placeOf(i), inner)]
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={`rgb(${LINE})`} strokeOpacity={strength(i)} strokeWidth={small ? 0.8 : 1.1}/>
      })}
      {next && (() => {
        const [[x1, y1], [x2, y2]] = [at(placeOf(index), inner), at(placeOf(next), inner)]
        return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={`rgb(${LINE})`} strokeOpacity="0.45" strokeWidth={small ? 0.8 : 1} strokeDasharray="2 4"/>
      })()}
      {shown.map(i => {
        const [cx, cy] = at(placeOf(i), inner)
        return <circle key={i} cx={cx} cy={cy} r={(i === index ? 5 : 3) * (small ? 0.7 : 1)} fill={i === index ? '#fff' : ELEMENT_COLOR[signOf(placeOf(i)).element]} fillOpacity={0.25 + 0.75 * strength(i)}/>
      })}
      {next && (() => {
        const [cx, cy] = at(placeOf(next), inner)
        return <circle cx={cx} cy={cy} r={small ? 2.4 : 3.5} fill="#050b14" stroke={ELEMENT_COLOR[signOf(placeOf(next)).element]} strokeWidth="1.3"/>
      })()}
      {!small && [...shown.slice(-3), ...(next ? [next] : [])].map(yearLabel)}
    </svg>
  )
}
