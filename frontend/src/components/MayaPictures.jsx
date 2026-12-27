import { memo } from 'react'
import GLYPHS from '../data/maya_glyphs.json'
import { DAY_SIGNS, HAAB, HAAB_MONTHS, PERIODS, haabDay, longCount, sacredDay } from '../utils/maya'
import { CODEX, CODEX_DAYS } from '../utils/venusCycle'

const RAD = Math.PI / 180
const GOLD = '#d6ac6c'
const PALE = '#f0debe'
const RED = '#e0765a' // the numbers of the sacred days are red in the codices
const FACE = '#0d1218'
const at = (angle, radius) => [radius * Math.cos(angle * RAD), radius * Math.sin(angle * RAD)]
const point = place => place.map(value => value.toFixed(2)).join(' ')

/** A number from 0 to 19 as the Maya wrote it: a dot is one, a bar is five, a shell is nought. */
export const Numeral = memo(function Numeral({ value, width = 24, color = PALE }) {
  if (!value) return <path d={GLYPHS.shell} fill={color} transform={`scale(${width / 100})`}/>
  const [bars, dots] = [Math.floor(value / 5), value % 5]
  const [thick, gap, r] = [width * 0.15, width * 0.235, width * 0.1]
  const tall = bars * thick + Math.max(0, bars - 1) * (gap - thick) + (dots ? 2 * r + (bars ? gap - thick : 0) : 0)
  const bottom = tall / 2
  return (
    <g fill={color}>
      {Array.from({ length: bars }, (_, i) => <rect key={i} x={-width / 2} y={bottom - thick - i * gap} width={width} height={thick} rx={thick * 0.3}/>)}
      {Array.from({ length: dots }, (_, i) => <circle key={i} cx={(i - (dots - 1) / 2) * width * 0.265} cy={-tall / 2 + r} r={r}/>)}
    </g>
  )
})

const Sign = memo(function Sign({ path, size, color }) {
  return <path d={path} fill={color} transform={`scale(${size / 100})`}/>
})

// The edge of a wheel with `count` teeth, or notches when `depth` points into it; one of them is at the angle 0. `from` and `to` limit it to an arc.
function toothed(radius, count, depth, from = 0, to = count) {
  const step = 360 / count
  const places = []
  for (let i = from; i < to; i++) {
    for (const [part, r] of [[-0.17, radius], [-0.1, radius + depth], [0.1, radius + depth], [0.17, radius]]) places.push([(i + part) * step, r])
  }
  return places.map(([angle, r], i) => {
    if (!i) return `M${point(at(angle, r))}`
    return i % 4 ? `L${point(at(angle, r))}` : `A${radius} ${radius} 0 0 1 ${point(at(angle, r))}`
  }).join('') + (to - from === count ? `A${radius} ${radius} 0 0 1 ${point(at(...places[0]))}Z` : '')
}

// The wheels touch on the right: the wheel of 13 numbers turns inside the ring of 20 signs, and the ring turns the great wheel of the year.
const SMALL = { radius: 65, x: 34, middle: 46 }
const RING = { inner: 100, outer: 150, middle: 125 }
const YEAR = { radius: RING.outer * HAAB / 20 }
YEAR.x = RING.outer + YEAR.radius + 1
const DEPTH = 6
const REACH = 5 // days of the year to be seen above and below
const EDGES = {
  small: toothed(SMALL.radius, 13, DEPTH),
  inner: toothed(RING.inner, 20, DEPTH + 1),
  outer: toothed(RING.outer, 20, DEPTH),
}
const RIGHT = 312

/** The wheels of the sacred days and of the year. `turn` { number, sign, haab } are the steps that they have gone on from the `day`. `bare` is for a small picture without words. */
export function MayaWheels({ day, turn, chosen, bare, onChoose, label }) {
  const { number, sign } = sacredDay(day)
  const year = haabDay(day)
  const strength = part => !chosen || chosen === part || chosen === 'round' ? 1 : 0.35
  const press = part => ({ onClick: event => { event.stopPropagation(); onChoose(part) }, className: 'cursor-pointer', opacity: strength(part) })
  // The nearest to the meeting place is the day that is told.
  const isNow = (index, now, moved, count) => {
    const away = (((index - now - moved) % count) + count) % count
    return Math.min(away, count - away) < 0.5
  }
  const step = 360 / HAAB
  return (
    <svg viewBox={`-162 -164 ${RIGHT + 166} 328`} role="img" aria-label={label} className="absolute inset-0 w-full h-full">
      <g fill="none" stroke={GOLD} strokeWidth="0.8">
        <g opacity={strength('sign')}>
          <path d={EDGES.outer + EDGES.inner} fill={FACE} fillRule="evenodd" transform={`rotate(${turn.sign * 18})`}/>
        </g>
        <path d={EDGES.small} fill={FACE} opacity={strength('number')} transform={`translate(${SMALL.x}) rotate(${turn.number * 360 / 13})`}/>
        <path d={toothed(YEAR.radius, HAAB, -DEPTH - 1, -REACH, REACH + 1)} opacity={strength('haab')} transform={`translate(${YEAR.x}) rotate(${180 - turn.haab * step})`}/>
      </g>
      <rect x={SMALL.x + 20} y={-19} width={RIGHT - SMALL.x - 20} height={38} rx="5" fill="rgba(240,222,190,0.09)" stroke="rgba(240,222,190,0.35)" strokeWidth="0.5"/>
      <g {...press('number')}>
        <circle cx={SMALL.x} r={SMALL.radius} fill="transparent"/>
        {Array.from({ length: 13 }, (_, i) => {
          const [x, y] = at((number - 1 + turn.number - i) * 360 / 13, SMALL.middle)
          const now = isNow(i, number - 1, turn.number, 13)
          return <g key={i} transform={`translate(${SMALL.x + x} ${y})`} opacity={now ? 1 : 0.55}><Numeral value={i + 1} width={now ? 19 : 15} color={RED}/></g>
        })}
      </g>
      <g {...press('sign')}>
        <circle r={RING.middle} fill="none" stroke="transparent" strokeWidth={RING.outer - RING.inner} pointerEvents="stroke"/>
        {DAY_SIGNS.map(({ name }, i) => {
          const [x, y] = at((sign + turn.sign - i) * 18, RING.middle)
          const now = isNow(i, sign, turn.sign, 20)
          return <g key={name} transform={`translate(${x} ${y})`} opacity={now ? 1 : 0.7}><Sign path={GLYPHS.days[i]} size={now ? 33 : 27} color={now ? '#fff' : GOLD}/></g>
        })}
      </g>
      <g {...press('haab')}>
        <rect x={RING.outer + 10} y="-164" width={RIGHT - RING.outer} height="328" fill="transparent"/>
        {Array.from({ length: 2 * REACH + 1 }, (_, i) => i - REACH).map(away => {
          const [x, y] = at(180 + (away - turn.haab) * step, YEAR.radius - 28)
          const place = (year.place + away + HAAB) % HAAB
          const now = Math.abs(away - turn.haab) < 0.5
          return (
            <g key={day + away} transform={`translate(${YEAR.x + x} ${y})`} opacity={now ? 1 : 0.5}>
              <Numeral value={place % 20} width={22}/>
              <g transform="translate(36)"><Sign path={GLYPHS.months[Math.floor(place / 20)]} size={32} color={now ? '#fff' : GOLD}/></g>
              {!bare && <text x="59" y="4" fontSize="11" fill={now ? '#fff' : PALE}>{place % 20} {HAAB_MONTHS[Math.floor(place / 20)]}</text>}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

const COUNT = { inner: 40, width: 31 }

// A piece of a ring from one angle to the other.
function sector(inner, outer, from, to) {
  const long = to - from > 180 ? 1 : 0
  return `M${point(at(from, outer))}A${outer} ${outer} 0 ${long} 1 ${point(at(to, outer))}L${point(at(to, inner))}A${inner} ${inner} 0 ${long} 0 ${point(at(from, inner))}Z`
}

/** The five wheels of the Long Count, the days on the outside. What is below the middle is the date, read downwards. `turn` is the part of the next day. */
export function MayaCount({ day, turn, label }) {
  const numbers = longCount(day)
  return (
    <svg viewBox="-200 -200 400 400" role="img" aria-label={label} className="absolute inset-0 w-full h-full">
      {PERIODS.map(({ name, count }, ring) => {
        const inner = COUNT.inner + ring * COUNT.width
        const middle = inner + COUNT.width / 2
        const step = 360 / count
        // A wheel goes on only when all the smaller ones are at their last number.
        const moves = PERIODS.every((period, i) => i <= ring || numbers[i] === period.count - 1)
        const moved = moves ? turn : 0
        const width = Math.min(21, middle * step * RAD * 0.62)
        return (
          <g key={name}>
            <circle r={inner + COUNT.width} fill="none" stroke={GOLD} strokeOpacity="0.6" strokeWidth="0.6"/>
            {!ring && <circle r={inner} fill="none" stroke={GOLD} strokeOpacity="0.6" strokeWidth="0.6"/>}
            <path d={sector(inner, inner + COUNT.width, 90 - step / 2, 90 + step / 2)} fill="rgba(240,222,190,0.13)" stroke={PALE} strokeOpacity="0.5" strokeWidth="0.6"/>
            {Array.from({ length: count }, (_, i) => {
              const angle = 90 + (numbers[ring] + moved - i) * step
              const [x, y] = at(angle, middle)
              const away = Math.abs((((i - numbers[ring] - moved) % count) + count * 1.5) % count - count / 2)
              const now = away < 0.5
              return (
                <g key={i}>
                  <path d={`M${point(at(angle + step / 2, inner))}L${point(at(angle + step / 2, inner + COUNT.width))}`} stroke={GOLD} strokeOpacity="0.18" strokeWidth="0.5"/>
                  <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} opacity={now ? 1 : 0.42}><Numeral value={i} width={width} color={now ? '#fff' : GOLD}/></g>
                </g>
              )
            })}
          </g>
        )
      })}
      <text textAnchor="middle" y="4" fontSize="11" fill={PALE} className="tabular-nums">{numbers.join('.')}</text>
    </svg>
  )
}

const BAND = { inner: 166, outer: 192, text: 175.5 }
const FARTHEST = 48 // degrees; Venus never goes farther from the Sun
const REACHED = 146
const GLARE = 8 // about as near to the Sun Venus cannot be seen
const distance = degrees => Math.abs(degrees) / FARTHEST * REACHED
const angleOf = part => part * 360 - 90
// Along the band with the clock, or against it where the words would stand on their heads.
const along = (from, to, back) => {
  const radius = back ? BAND.text + 7 : BAND.text
  const long = Math.abs(to - from) > 180 ? 1 : 0
  return back ? `M${point(at(to, radius))}A${radius} ${radius} 0 ${long} 0 ${point(at(from, radius))}` : `M${point(at(from, radius))}A${radius} ${radius} 0 ${long} 1 ${point(at(to, radius))}`
}
let passed = 0
const ARCS = CODEX.map((arc, i) => {
  const [from, to] = [passed, passed += arc.days].map(days => angleOf(days / CODEX_DAYS))
  return { ...arc, from, to, id: `maya-venus-${i}`, text: ['Morning star · 236 days', 'Hidden · 90 days', 'Evening star · 250 days', '8'][i], back: i === 1 }
})

/**
 * The cycle of Venus: outside the days of the Dresden Codex, inside the way that Venus really goes, with the Sun in the middle.
 * `way` are { part, degrees }: the part of the cycle and the distance from the Sun; `now` is one of these.
 */
export function MayaVenus({ way, now, part, label }) {
  const place = ({ part: passedPart, degrees }) => at(angleOf(passedPart), distance(degrees))
  const [x, y] = place(now)
  return (
    <svg viewBox="-200 -200 400 400" role="img" aria-label={label} className="absolute inset-0 w-full h-full">
      {ARCS.map(({ from, to, seen, id, text, back }, i) => (
        <g key={id}>
          <path d={sector(BAND.inner, BAND.outer, from, to)} fill={seen ? `rgba(255,220,166,${i === part ? 0.3 : 0.13})` : `rgba(240,222,190,${i === part ? 0.16 : 0})`} stroke={GOLD} strokeOpacity="0.8" strokeWidth="0.7"/>
          <path id={id} d={along(from, to, back)} fill="none"/>
          <text fontSize="10" letterSpacing={text.length > 1 ? 0.8 : 0} textAnchor="middle" fill={i === part ? '#fff' : PALE} opacity={i === part ? 1 : 0.8}><textPath href={`#${id}`} startOffset="50%">{text}</textPath></text>
        </g>
      ))}
      <circle r={distance(GLARE)} fill="rgba(255,203,31,0.09)"/>
      <path d={way.map((spot, i) => `${i ? 'L' : 'M'}${point(place(spot))}`).join('') + 'Z'} fill="none" stroke="#ffdca6" strokeOpacity="0.7" strokeWidth="0.9"/>
      <path d={`M0 0L${point(at(angleOf(now.part), BAND.outer + 4))}`} stroke="#fff" strokeOpacity="0.45" strokeWidth="0.6"/>
      <circle r="7" fill="#ffcb1f"/>
      <circle cx={x} cy={y} r="4.6" fill="#fff"/>
    </svg>
  )
}
