import { useState } from 'react'
import { t } from '../i18n'
import { clockOf } from '../utils/calendar'
import { localTime } from '../utils/time'
import { degrees } from '../utils/weather'

const HOUR = 3600000
const [LEFT, RIGHT] = [34, 8]
const [WARM, WET, SNOWY] = ['#e3c48a', '#5b9fd0', '#dfe8f3']
const LABEL = { fill: '#8493a8', fontSize: 10 }
const STEPS = [1, 2, 5, 10, 20]

/** Round numbers for the scale of the temperature, two to four of them. */
function scaleOf(low, high) {
  const step = STEPS.find(size => (high - low) / size <= 3.2) || 20
  const [from, to] = [Math.floor(low / step) * step, Math.ceil(high / step) * step]
  const top = to === from ? from + step : to
  return { from, to: top, marks: Array.from({ length: Math.round((top - from) / step) + 1 }, (_, i) => from + i * step) }
}

/**
 * The hours of the day in two pictures, one under the other: the temperature, and under it rain and snow, if there were any. `day` is { start, end }, and `instant` the moment of the chart, or null.
 * `onPoint(hour)` tells which hour the pointer is at, and null when it leaves.
 */
export default function WeatherHours({ calculated, day, instant, clock, width, height, onPoint }) {
  const [pointed, setPointed] = useState(null)
  const hours = calculated.hours.filter(hour => hour.temperature !== null)
  const [lows, highs] = [Math.min(...hours.map(hour => hour.temperature)), Math.max(...hours.map(hour => hour.temperature))]
  const { from, to, marks } = scaleOf(lows, highs)
  const isWet = hours.some(hour => hour.precipitation > 0)
  const wetHeight = isWet ? Math.max(18, height * 0.24) : 0
  const [warmTop, warmBottom, wetBottom] = [8, height - wetHeight - (isWet ? 26 : 17), height - 17]
  const x = at => LEFT + (at - day.start) / (day.end - day.start) * (width - LEFT - RIGHT)
  const y = value => warmBottom - (value - from) / (to - from) * (warmBottom - warmTop)
  const most = Math.max(1, ...hours.map(hour => hour.precipitation || 0))
  const step = calculated.step_hours * HOUR
  const bar = (x(day.start + step) - x(day.start)) - 2

  function point(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const at = day.start + (event.clientX - box.left - LEFT) / (width - LEFT - RIGHT) * (day.end - day.start)
    const hour = hours.reduce((best, item) => Math.abs(item.utc * 1000 - at) < Math.abs(best.utc * 1000 - at) ? item : best)
    setPointed(hour)
    onPoint?.(hour)
  }
  function leave() {
    setPointed(null)
    onPoint?.(null)
  }

  const shown = pointed || (instant === null ? null : hours.reduce((best, item) => Math.abs(item.utc * 1000 - instant) < Math.abs(best.utc * 1000 - instant) ? item : best))
  return (
    <svg width={width} height={height} role="img" aria-label={t`Temperature by the hour, from ${degrees(lows, 1)} to ${degrees(highs, 1)}`} onPointerMove={point} onPointerDown={point} onPointerLeave={leave} className="block" style={{ direction: 'ltr', touchAction: 'pan-y' }}>
      {marks.map(mark => <g key={mark}>
        <line x1={LEFT} x2={width - RIGHT} y1={y(mark)} y2={y(mark)} stroke={mark === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.09)'}/>
        <text {...LABEL} x={LEFT - 6} y={y(mark) + 3.5} textAnchor="end">{degrees(mark)}</text>
      </g>)}
      <line x1={LEFT} x2={width - RIGHT} y1={wetBottom} y2={wetBottom} stroke="rgba(255,255,255,0.2)"/>
      {isWet && <text {...LABEL} x={LEFT - 6} y={wetBottom - 3} textAnchor="end">{t('mm')}</text>}
      {[0, 6, 12, 18, 24].map(hour => {
        const at = x(day.start + hour / 24 * (day.end - day.start))
        return <text key={hour} {...LABEL} x={at} y={height - 4} textAnchor={hour === 24 ? 'end' : hour ? 'middle' : 'start'}>{String(hour).padStart(2, '0')}</text>
      })}
      {hours.map(hour => {
        // The rain of the time that begins at this hour, snow at the bottom of the bar.
        const [all, snow] = [hour.precipitation || 0, hour.snowfall || 0].map(value => value / most * (wetHeight - 4))
        if (all < 0.5) return null
        const left = x(hour.utc * 1000) + 1
        const wide = Math.min(bar, width - RIGHT - left)
        return <g key={hour.utc}>
          <rect x={left} width={wide} y={wetBottom - all} height={all - snow} fill={WET}/>
          <rect x={left} width={wide} y={wetBottom - snow} height={snow} fill={SNOWY}/>
        </g>
      })}
      {shown && <line x1={x(pointed ? shown.utc * 1000 : instant)} x2={x(pointed ? shown.utc * 1000 : instant)} y1={warmTop - 4} y2={wetBottom} stroke="rgba(226,232,240,0.45)" strokeDasharray={pointed ? undefined : '2 3'}/>}
      <polyline points={hours.map(hour => `${x(hour.utc * 1000)},${y(hour.temperature)}`).join(' ')} fill="none" stroke={WARM} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
      {shown && <circle cx={x(shown.utc * 1000)} cy={y(shown.temperature)} r="4" fill={WARM} stroke="#0a121d" strokeWidth="2"/>}
      <title>{shown ? clockOf(localTime(shown.utc * 1000, clock)) : ''}</title>
    </svg>
  )
}
