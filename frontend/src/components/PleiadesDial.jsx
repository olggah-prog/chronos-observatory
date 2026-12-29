import { t } from '../i18n'
import { monthName } from '../utils/calendar'
import { IRISH_DAYS, TURNS, YEAR_DAYS, nameOfDay } from '../utils/pleiadesYear'
import { clusterDots } from '../utils/stars'

const GOLD = '#ffd36b'
const [NAMES, RING, NOW, LABELS] = [270, 236, 224, 212] // radii
const LABEL_GAP = 36
const DOTS = clusterDots({ name: 'Pleiades' })
const STARTS = Array.from({ length: 12 }, (_, i) => (Date.UTC(2001, i, 1) - Date.UTC(2001, 0, 1)) / 86400000)

const at = (day, radius) => {
  const angle = day / YEAR_DAYS * 2 * Math.PI
  return [radius * Math.sin(angle), -radius * Math.cos(angle)]
}
const line = (day, from, to) => {
  const [[x1, y1], [x2, y2]] = [at(day, from), at(day, to)]
  return { x1, y1, x2, y2 }
}

// From the day when they are seen again to the last evening, clockwise.
function seenArc({ rising, last }) {
  if (rising === null) return null
  const long = ((last - rising) % YEAR_DAYS + YEAR_DAYS) % YEAR_DAYS > YEAR_DAYS / 2
  return `M${at(rising, RING)}A${RING} ${RING} 0 ${long ? 1 : 0} 1 ${at(last, RING)}`
}

// Each name stands inside of its day; those on one side are kept apart from each other.
function labelsOf(days) {
  const labels = TURNS.filter(({ key }) => days[key] !== null).map(turn => {
    const [x, y] = at(days[turn.key], LABELS)
    return { ...turn, x, y: Math.max(-184, Math.min(168, y)), isRight: x > 0 } // not where the ring curves into the words
  })
  for (const side of [true, false]) {
    const here = labels.filter(({ isRight }) => isRight === side).sort((a, b) => a.y - b.y)
    here.forEach((label, i) => { if (i) label.y = Math.max(label.y, here[i - 1].y + LABEL_GAP) })
  }
  return labels
}

/**
 * The year as a circle that begins with January at the top. The golden arc is the time when the Pleiades are seen, and its gap the weeks when the Sun hides them.
 * `days` is from daysOfYear(), and `now` the same for today, drawn as small rings. `uses` are the days to light up, and all are lit without it. `hand` is a day to point at.
 * A `bare` one has no words.
 */
export default function PleiadesDial({ days, now, uses, irish, hand, year, note, label, bare }) {
  const isLit = key => !uses || uses.includes(key)
  const arc = seenArc(days)
  return (
    <svg viewBox={bare ? '-262 -262 524 524' : '-300 -300 600 600'} role={bare ? undefined : 'img'} aria-label={label} className="pl block w-full h-full" style={{ direction: 'ltr' }}>
      <circle r={RING} fill="none" stroke="#94a3b8" strokeOpacity="0.3"/>
      {STARTS.map((start, i) => <g key={start}>
        <line {...line(start, RING, RING + 9)} stroke="#94a3b8" strokeOpacity="0.55"/>
        {!bare && <text x={at(start + 15, NAMES)[0]} y={at(start + 15, NAMES)[1]} dy="0.35em" textAnchor="middle" fontSize="12" fill="#94a3b8">{monthName(i + 1)}</text>}
      </g>)}
      {arc && <path d={arc} fill="none" stroke={GOLD} strokeWidth={bare ? 6 : 3}/>}
      {irish && IRISH_DAYS.map(({ name, day }) => <g key={name}>
        <line {...line(day, RING, RING + (bare ? 18 : 12))} stroke="#e2e8f0" strokeWidth={bare ? 3 : 1.5}/>
        {!bare && <text x={at(day, NAMES)[0]} y={at(day, NAMES)[1]} dy="0.35em" textAnchor="middle" fontSize="12.5" fill="#f1f5f9">{name}</text>}
      </g>)}
      {now && TURNS.map(({ key }) => now[key] !== null && <circle key={key} cx={at(now[key], NOW)[0]} cy={at(now[key], NOW)[1]} r="3.2" fill="none" stroke="#94a3b8" strokeOpacity={isLit(key) ? 1 : 0.4}/>)}
      {TURNS.map(({ key }) => days[key] !== null && <circle key={key} cx={at(days[key], RING)[0]} cy={at(days[key], RING)[1]} r={bare ? 10 : isLit(key) ? 6 : 4} fill={isLit(key) ? '#fff' : '#94a3b8'} stroke="#03070d" strokeWidth="2"/>)}
      {hand !== undefined && <line {...line(hand, 150, RING)} stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round"/>}
      {!bare && labelsOf(days).map(({ key, name, hint, x, y, isRight }) => (
        <text key={key} x={x} y={y} textAnchor={isRight ? 'end' : 'start'} opacity={isLit(key) ? 1 : 0.55}>
          <title>{hint}</title>
          <tspan x={x} fontSize="12" fill="#cbd5e1">{name}</tspan>
          <tspan x={x} dy="16" fontSize="15" fill={isLit(key) ? GOLD : '#cbd5e1'}>{nameOfDay(days[key])}</tspan>
        </text>
      ))}
      <g transform={bare ? 'scale(8)' : 'translate(0 -30) scale(5)'} fill="#dbe7ff">{DOTS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r * 0.8}/>)}</g>
      {!bare && <>
        <text y="28" textAnchor="middle" fontSize="22" fill={GOLD}>{year}</text>
        <text y="48" textAnchor="middle" fontSize="12" fill="#cbd5e1">{note}</text>
      </>}
    </svg>
  )
}
