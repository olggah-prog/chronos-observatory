import { Suspense, lazy, useState } from 'react'
import { brightPlanet, neutral } from '../utils/brightness'
import { dateOf, yearName } from '../utils/calendar'
import { PAIR_CYCLES } from '../utils/pairCycles'
import { meetingAt } from '../utils/pairCycle'
import { PLANETS_WITH_CYCLE, cycleOf } from '../utils/planetCycle'
import { PLANET_META } from '../utils/planets'
import { localTime } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import Choice from './Choice'
import MeetingYears from './MeetingYears'
import PairCycleWindow from './PairCycleWindow'
import { PlanetCycleWindow } from './PlanetCycle'
import { t } from '../i18n'

const SpiritOfTimes = lazy(() => import('./SpiritOfTimes')) // with the table of all aspects

const KINDS = [
  { value: 'pairs', label: 'Two planets', hint: 'From one meeting of two slow planets to the next' },
  { value: 'single', label: 'One planet', hint: 'The figure that a planet draws around the Earth until it begins again' },
  { value: 'spirit', label: 'Spirit of the times', hint: 'The great aspects of the slow planets in a year, and what happened then' },
]
const ROW = 'w-full min-w-0 px-2 py-1 rounded grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3 text-start hover:bg-white/10'

/** How far the cycle has gone: from the year of the last conjunction to that of the next, with marks at the squares and the opposition. */
function Progress({ cycle, instant, clock, brightness }) {
  const { meetings } = cycle
  const index = meetingAt(cycle, instant)
  const isBefore = instant < meetings[index].at[0] // before the first meeting of the table
  const [last, next] = isBefore ? [null, meetings[index]] : [meetings[index], meetings[index + 1]]
  const yearOf = meeting => meeting ? yearName(dateOf(localTime(meeting.time, clock)).year) : '—'
  const partOf = time => 100 * Math.max(0, Math.min(1, (time - last.time) / (next.time - last.time)))
  const line = strength => neutral(`rgba(214,223,236,${strength})`, brightness)
  return (
    <span className="time-row flex items-center gap-2 text-[10px] tabular-nums text-slate-400">
      <span>{yearOf(last)}</span>
      <svg aria-hidden="true" className="flex-1 min-w-0 h-3 overflow-visible">
        <line x1="0" x2="100%" y1="6" y2="6" stroke={line(0.3)}/>
        {last && next && <>
          {['square', 'opposition', 'last'].map(phase => {
            const x = `${partOf(last[phase][last[phase].length >> 1])}%`
            const reach = phase === 'opposition' ? 4 : 2.5
            return <line key={phase} x1={x} x2={x} y1={6 - reach} y2={6 + reach} stroke={line(0.5)}/>
          })}
          <line x1="0" x2={`${partOf(instant)}%`} y1="6" y2="6" stroke={line(0.85)} strokeWidth="1.5"/>
          <circle cx={`${partOf(instant)}%`} cy="6" r="3" fill={line(1)}/>
        </>}
      </svg>
      <span>{yearOf(next)}</span>
    </span>
  )
}

/**
 * All cycles: those of two slow planets, with the place of the chart's moment between two meetings, those of one planet, and the spirit of the times. A click opens the large figure,
 * and the arrow beside a pair the years of its meetings.
 * `loadCycle` gets the figure of one planet, and `onPick(instant)` moves the chart. `className` is for the list, which scrolls where it has not enough room.
 */
export default function CycleList({ instant, zodiac, clock, brightness, loadCycle, onPick, className = '' }) {
  const [kind, setKind] = useState('pairs')
  const [pair, setPair] = useState(null)
  const [unfolded, setUnfolded] = useState(null) // the id of the pair whose years are shown
  const [planet, setPlanet] = useState(null)
  const shared = { instant, zodiac, clock, brightness, onPick }
  const glyph = name => <AstroGlyph key={name} name={name} size={20} color={brightPlanet(name, PLANET_META[name].color, brightness)}/>
  return <>
    <div className="flex justify-center"><Choice name="Kind of cycle" options={KINDS} value={kind} onChange={setKind}/></div>
    {kind === 'spirit' && <div className={'mt-2 ' + className}><Suspense fallback={null}><SpiritOfTimes {...{ instant, clock, brightness, onPick }}/></Suspense></div>}
    {kind !== 'spirit' && <ul className={'mt-2 ' + className}>
      {kind === 'pairs' && PAIR_CYCLES.map(cycle => (
        <li key={cycle.id}>
          <div className="flex items-center">
            <button type="button" data-cycle={cycle.id} title="Open their cycle" onClick={() => setPair(cycle)} className={ROW}>
              <span className="flex gap-1">{glyph(cycle.fast)}{glyph(cycle.slow)}</span>
              <span>
                <span className="flex justify-between gap-2 text-[11px]">
                  <span className="text-slate-100">{cycle.fast} — {cycle.slow}</span>
                  <span className="text-slate-400">{t`about ${cycle.years} years`}</span>
                </span>
                <Progress cycle={cycle} instant={instant} clock={clock} brightness={brightness}/>
              </span>
            </button>
            <button type="button" aria-expanded={unfolded === cycle.id} aria-label={`${t(cycle.fast)} — ${t(cycle.slow)}: ${t('Years of their meetings')}`} title="Years of their meetings" onClick={() => setUnfolded(unfolded === cycle.id ? null : cycle.id)}
              className="group shrink-0 self-stretch px-2 rounded text-slate-400 hover:text-white hover:bg-white/10">
              <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3 group-aria-expanded:rotate-180"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>
            </button>
          </div>
          {unfolded === cycle.id && <MeetingYears cycle={cycle} instant={instant} zodiac={zodiac} clock={clock} onPick={onPick}/>}
        </li>
      ))}
      {kind === 'single' && PLANETS_WITH_CYCLE.map(name => (
        <li key={name}>
          <button type="button" data-cycle={name} title="Open the large figure" onClick={() => setPlanet(name)} className={ROW + ' min-h-[2.4rem]'}>
            <span className="flex justify-center">{glyph(name)}</span>
            <span className="flex justify-between gap-2 text-[11px]">
              <span className="text-slate-100">{name}</span>
              <span className="text-slate-400">{t`${cycleOf(name).years} years, ${cycleOf(name).loops} loops`}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>}
    {pair && <PairCycleWindow {...shared} cycle={pair} onClose={() => setPair(null)}/>}
    {planet && <PlanetCycleWindow key={planet} {...shared} body={planet} load={loadCycle} onClose={() => setPlanet(null)}/>}
  </>
}
