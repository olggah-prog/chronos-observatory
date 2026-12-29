import { useSize } from '../hooks/useSize'
import { yearName } from '../utils/calendar'
import { ELEMENTS, ELEMENT_COLOR, FIRST_TIME, LAST_TIME, signOf } from '../utils/pairCycle'

const ROW = 11
const EDGE = 8 // half of the thumb of the slider, which cannot go beyond the ends
const MARKS = [-2999, -1999, -999, 1, 1000, 2000]
const FEW_MARKS = [-2999, -999, 1000] // where there is little room

/** All `meetings` of a cycle in 7000 years, each in the row of its element, and a slider over them. `play` is from usePlay(), from FIRST_TIME to LAST_TIME. */
export default function MeetingsStrip({ meetings, play, zodiac, text }) {
  const [box, width] = useSize()
  const x = part => EDGE + part * (width - 2 * EDGE)
  const partOf = time => (time - FIRST_TIME) / (LAST_TIME - FIRST_TIME)
  const height = ROW * 4
  return (
    <div className="time-row flex items-start gap-3">
      <button type="button" onClick={play.toggle} aria-label={play.playing ? 'Stop' : 'Let the ages go by'} className="mt-1 w-9 h-9 shrink-0 flex items-center justify-center rounded-full border border-slate-500/60 text-slate-100 hover:bg-white/10">
        <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={play.playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
      </button>
      <ul aria-hidden="true" className="shrink-0 text-[10px]" style={{ lineHeight: `${ROW}px` }}>
        {ELEMENTS.map(element => <li key={element} style={{ color: ELEMENT_COLOR[element] }}>{element}</li>)}
      </ul>
      <div ref={box} className="relative flex-1 min-w-0" style={{ height: height + 16 }}>
        {width > 0 && <svg width={width} height={height + 16} aria-hidden="true" direction="ltr" className="absolute inset-0 tabular-nums">
          {meetings.map(({ time, place }) => {
            const { element } = signOf(place[zodiac])
            return <rect key={time} x={x(partOf(time)) - 0.9} y={ELEMENTS.indexOf(element) * ROW + 1.5} width="1.8" height={ROW - 3} fill={ELEMENT_COLOR[element]}/>
          })}
          {(width < 500 ? FEW_MARKS : MARKS).map(year => <text key={year} x={x(partOf(Date.UTC(2000, 0, 1) + (year - 2000) * 31556952000))} y={height + 13} textAnchor="middle" fontSize="10" fill="rgba(148,163,184,0.9)">{yearName(year)}</text>)}
          <line x1={x(play.part)} x2={x(play.part)} y1="0" y2={height + 2} stroke="#fff" strokeWidth="1.2"/>
        </svg>}
        <input type="range" min="0" max="1" step="0.0001" value={play.part} onChange={event => play.move(Number(event.target.value))} aria-label="Year" aria-valuetext={text}
          className="absolute inset-x-0 top-0 w-full m-0 opacity-0 cursor-pointer" style={{ height }}/>
      </div>
    </div>
  )
}
