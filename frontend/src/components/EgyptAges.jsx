import { useMemo } from 'react'
import { useWidth } from '../hooks/useWidth'
import { language, t } from '../i18n'
import { yearName } from '../utils/calendar'
import { EGYPT_EVENTS, EGYPT_FIRST, EGYPT_LAST, MEETING_SPAN, NEW_YEARS, siriusOver, thubanDistance } from '../utils/poleStars'

const YEARS = Array.from({ length: 101 }, (_, i) => EGYPT_FIRST + i * 50)
const GOLD = '#ffd36b'
const [LINE, FAINT] = ['#cbd5e1', 'rgba(148,163,184,0.28)']
const TITLE = 31 // above each part
const ROW = 19 // for one event
const NARROW = 460 // pixels: there each event has its words above it
const NARROW_ROW = 32
const PART = 74
const TOPS = [TITLE, TITLE * 2 + PART, TITLE * 3 + PART * 2, TITLE * 4 + PART * 2 + 16]

/** "2 days after the longest day" */
export function siriusDays(days) {
  if (days === null) return t('Does not rise at Giza')
  const whole = Math.round(days)
  if (!whole) return t('On the longest day')
  if (language === 'en' && Math.abs(whole) === 1) return `1 day ${whole < 0 ? 'before' : 'after'} the longest day`
  return whole < 0 ? t`${-whole} days before the longest day` : t`${whole} days after the longest day`
}

/** Four things side by side on one line of time, from 5000 BC to 1 BC: Thuban, Sirius, the calendar and the first ages of Egypt. A pull or a click sets the `year`. */
export default function EgyptAges({ year, onYear }) {
  const [box, width] = useWidth()
  const isNarrow = width < NARROW
  const row = isNarrow ? NARROW_ROW : ROW
  const TALL = TOPS[3] + EGYPT_EVENTS.length * row + 24
  const x = value => (value - EGYPT_FIRST) / (EGYPT_LAST - EGYPT_FIRST) * width
  const curves = useMemo(() => ({ thuban: YEARS.map(thubanDistance), sirius: YEARS.map(value => siriusOver(value).days) }), [])
  const nearer = value => TOPS[0] + PART - value / 16 * PART // the pole is at the bottom
  const later = value => TOPS[1] + PART - (value + 18) / 44 * PART
  const path = (values, y) => values.map((value, i) => `${i ? 'L' : 'M'}${x(YEARS[i]).toFixed(1)} ${y(value).toFixed(1)}`).join('')
  const isShown = year >= EGYPT_FIRST && year <= EGYPT_LAST
  const pick = event => {
    if (!event.buttons) return
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId)
    const area = event.currentTarget.getBoundingClientRect()
    onYear(EGYPT_FIRST + Math.max(0, Math.min(1, (event.clientX - area.left) / area.width)) * (EGYPT_LAST - EGYPT_FIRST))
  }
  const small = language === 'hi' || language === 'ar' ? 11 : 10.5
  const Title = ({ top, children, value }) => <>
    <text x="0" y={top - 9} fontSize="11" fill="#e2e8f0">{children}</text>
    {value && !isNarrow && <text x={width} y={top - 9} textAnchor="end" fontSize="11" fill={GOLD}>{value}</text>}
  </>
  return (
    <div ref={box} className="w-full" style={{ height: TALL }}>
      {width > 0 && <svg width={width} height={TALL} role="img" aria-label="Thuban, Sirius, the calendar and the first ages of Egypt, from 5000 BC to 1 BC" onPointerDown={pick} onPointerMove={pick}
        className="block cursor-pointer select-none" style={{ touchAction: 'pan-y' }}>
        <rect x={x(MEETING_SPAN[0])} width={x(MEETING_SPAN[1]) - x(MEETING_SPAN[0])} y={TOPS[0]} height={TALL - 20 - TOPS[0]} fill={GOLD} opacity="0.16"/>
        <Title top={TOPS[0]} value={isShown && t`${thubanDistance(year).toFixed(1)}°`}>How far Thuban is from the pole</Title>
        {[0, 5, 10].map(value => <g key={value}>
          <path d={`M0 ${nearer(value)}H${width}`} stroke={value ? FAINT : 'rgba(148,163,184,0.6)'}/>
          <text x={width} y={nearer(value) - 3} textAnchor="end" fontSize="9.5" fill="#94a3b8">{value}°</text>
        </g>)}
        <path d={path(curves.thuban, nearer)} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round"/>

        <Title top={TOPS[1]} value={isShown && siriusDays(siriusOver(year).days)}>When Sirius comes back before dawn</Title>
        <path d={`M0 ${later(0)}H${width}`} stroke="rgba(148,163,184,0.6)"/>
        <text x={width} y={later(0) + 12} textAnchor="end" fontSize="9.5" fill="#94a3b8">the longest day of the year</text>
        <path d={path(curves.sirius, later)} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round"/>

        <Title top={TOPS[2] - 2}>The calendar begins its year with Sirius</Title>
        <path d={`M0 ${TOPS[2] + 6}H${width}`} stroke={FAINT}/>
        {NEW_YEARS.map(value => <g key={value}>
          <circle cx={x(value)} cy={TOPS[2] + 6} r="4.5" fill={LINE}/>
          <text x={x(value) + 9} y={TOPS[2] + 1} fontSize={small} fill="#cbd5e1">{yearName(value)}</text>
        </g>)}

        <Title top={TOPS[3] - 2}>Egypt</Title>
        {EGYPT_EVENTS.map(({ year: value, name }, i) => {
          const y = TOPS[3] + (i + 1) * row - ROW / 2
          const text = `${yearName(value)}: ${t(name)}`
          const wide = text.length * small * 0.56
          return <g key={name}>
            <circle cx={x(value)} cy={y} r="4.5" fill={LINE}/>
            <text x={isNarrow ? Math.max(0, Math.min(width - wide, x(value) - 5)) : x(value) + 10} y={isNarrow ? y - 9 : y + 3.5} fontSize={small} fill="#e2e8f0">{text}</text>
          </g>
        })}
        {[-3999, -2999, -1999, -999].map(value => <text key={value} x={x(value)} y={TALL - 5} textAnchor="middle" fontSize="9.5" fill="#94a3b8">{yearName(value)}</text>)}
        {isShown && <path d={`M${x(year)} ${TOPS[0]}V${TALL - 18}`} stroke={GOLD} strokeWidth="1.5"/>}
        {isShown && <circle cx={x(year)} cy={nearer(thubanDistance(year))} r="4" fill={GOLD} stroke="#03070d" strokeWidth="2"/>}
        {isShown && <circle cx={x(year)} cy={later(siriusOver(year).days)} r="4" fill={GOLD} stroke="#03070d" strokeWidth="2"/>}
      </svg>}
    </div>
  )
}
