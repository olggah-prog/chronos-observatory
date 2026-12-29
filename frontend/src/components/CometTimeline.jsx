import { useLayoutEffect, useRef } from 'react'
import { dateOf } from '../utils/calendar'
import { cometColor, utcDate } from '../utils/comets'
import { t } from '../i18n'

const WIDTH = 1000
const ROW = 24
const FIRST = -700
const LAST = 2400
const xOf = year => 20 + (year - FIRST) / (LAST - FIRST) * (WIDTH - 40)
const yearOf = iso => {
  const { year, month } = dateOf(Date.parse(iso))
  return year + (month - 1) / 12
}

/** Passages of the comet (below) and historical records of it (above) along one line of years. */
export default function CometTimeline({ comet, chosen, onChoose }) {
  const line = useRef(null)
  // Where the line is wider than the screen, it is brought to the chosen passage.
  useLayoutEffect(() => {
    const frame = line.current.parentElement
    frame.scrollLeft = xOf(yearOf(comet.passages[chosen].perihelion_utc)) / WIDTH * line.current.clientWidth - frame.clientWidth / 2
  }, [comet, chosen])

  const centuries = Array.from({ length: 16 }, (_, i) => FIRST + 100 + i * 200)
  return (
    <svg ref={line} viewBox={`0 0 ${WIDTH} ${ROW * 4}`} role="group" aria-label="Passages and records through time" className="w-full min-w-[1000px] sm:min-w-[640px]">
      <line x1={xOf(FIRST)} x2={xOf(LAST)} y1={ROW * 2} y2={ROW * 2} stroke="rgba(210,220,235,0.3)"/>
      {centuries.map(year => (
        <g key={year}>
          <line x1={xOf(year)} x2={xOf(year)} y1={ROW * 2} y2={ROW * 2 + 4} stroke="rgba(210,220,235,0.4)"/>
          <text x={xOf(year)} y={ROW * 3.6} textAnchor="middle" fontSize="11" fill="rgb(100,116,139)" className={year < 0 && year % 400 ? 'max-sm:hidden' : undefined}>{year < 0 ? t`${-year} BC` : year || '1 BC'}</text>
        </g>
      ))}
      {comet.records.map(record => (
        <line key={record.id} data-record x1={xOf(record.date.from[0])} x2={xOf(record.date.from[0])} y1={ROW * 0.7} y2={ROW * 1.5} stroke="rgba(226,232,242,0.7)" strokeWidth="1.5">
          <title>{`${t(record.region)}, ${t(record.primary_source.work)}`}</title>
        </line>
      ))}
      {comet.passages.map((passage, i) => (
        <g key={passage.perihelion_utc} role="button" tabIndex="0" aria-label={utcDate(passage.perihelion_utc)} aria-pressed={i === chosen} className="cursor-pointer"
          onClick={() => onChoose(i)} onKeyDown={event => { if (event.key === 'Enter') onChoose(i) }}>
          <title>{utcDate(passage.perihelion_utc)}</title>
          <rect x={xOf(yearOf(passage.perihelion_utc)) - 8} y={ROW * 1.5} width="16" height={ROW} fill="transparent"/>
          <circle cx={xOf(yearOf(passage.perihelion_utc))} cy={ROW * 2} r={i === chosen ? 6 : 3.5} strokeWidth="1.4"
            fill={passage.quality === 'measured' ? cometColor(0) : '#070e18'} strokeDasharray={passage.quality === 'predicted' ? '2 1.6' : undefined} stroke={i === chosen ? '#fff' : cometColor(0)}/>
        </g>
      ))}
    </svg>
  )
}
