import { useEffect, useRef, useState } from 'react'
import { usePlay } from '../hooks/usePlay'
import { neutralPart } from '../utils/brightness'
import { FIRST_YEAR, LAST_YEAR, yearName } from '../utils/calendar'
import { EGYPT_FIRST, EGYPT_LAST, FIRST, LAST, MEETING, nearestStar, passages, roundYear, siriusOver } from '../utils/poleStars'
import Choice from './Choice'
import EgyptAges, { siriusDays } from './EgyptAges'
import PlayBar from './PlayBar'
import PoleMap from './PoleMap'
import SkySources from './SkySources'
import { t } from '../i18n'

const SPANS = { turn: { from: FIRST, to: LAST, time: 52000 }, egypt: { from: EGYPT_FIRST, to: EGYPT_LAST, time: 25000 } }
const VIEWS = [
  { value: 'turn', label: 'Whole turn', hint: 'All pole stars, from Vega to Vega' },
  { value: 'egypt', label: 'Egypt', hint: 'Thuban, Sirius and the age of the first pyramids' },
]
const LINK = 'underline underline-offset-2 hover:text-white'
const SOURCES = [
  ['Precession', 'https://doi.org/10.1051/0004-6361/201117274'],
  ['Oldest temple', 'https://hierakonpolis-online.org/index.php/about-hierakonpolis/firsts-of-the-first-city'],
  ['Sirius', 'https://www.gautschy.ch/~rita/archast/sirius/siriuseng.htm'],
  ['Calendar', 'https://en.wikipedia.org/wiki/Sothic_cycle'],
  ['Old Kingdom', 'https://en.wikipedia.org/wiki/Old_Kingdom_of_Egypt'],
]

export const degrees = distance => `${distance.toFixed(1)}°`

function Reading({ name, value, hint }) {
  return <div title={hint} className="flex justify-between gap-4 py-0.5"><dt className="text-slate-400">{name}</dt><dd className="text-end tabular-nums text-slate-100">{value}</dd></div>
}

/** The nearest star of a year and Sirius over Giza, as lines of a list. */
export function Readings({ year }) {
  const { name, distance } = nearestStar(year)
  const { height, days } = siriusOver(year)
  return (
    <dl className="text-[12px]">
      <Reading name="Nearest to the pole" value={`${t(name)} · ${degrees(distance)}`}/>
      <Reading name="Return of Sirius" hint="The first morning when it can be seen again before dawn, at Giza" value={siriusDays(days)}/>
      {height !== null && <Reading name="Sirius at its highest at Giza" value={`${Math.round(height)}°`}/>}
    </dl>
  )
}

function Turn({ year, shown, onYear }) {
  const { name, text, isPole } = nearestStar(year)
  const stops = passages()
  const current = isPole && stops.filter(stop => stop.name === name).reduce((best, stop) => !best || Math.abs(stop.year - year) < Math.abs(best.year - year) ? stop : best, null)
  return <>
    <div className="lg:min-h-[7.5rem]">
      <p className="text-[17px] tracking-[0.08em] text-white">{isPole ? name : 'No pole star'}</p>
      <p className="mt-1 text-[12px] leading-relaxed text-slate-300">{!isPole ? 'No bright star is near the pole in this age. The sky turns round an empty place.' : text || 'A faint star that the pole goes past.'}</p>
    </div>
    <div className="mt-2"><Readings year={shown}/></div>
    <ul aria-label="Pole stars" className="mt-3 border-t border-white/10 pt-2">
      {stops.map(stop => (
        <li key={stop.year}>
          <button type="button" aria-pressed={stop === current} onClick={() => onYear(stop.year)}
            className="w-full px-2 py-1 rounded grid grid-cols-[minmax(0,1fr)_6.5rem_3rem] gap-2 text-start text-[12px] text-slate-300 hover:bg-white/10 aria-pressed:bg-white/10 aria-pressed:text-white">
            <span>{stop.name}</span><span className="text-end tabular-nums">{yearName(stop.year)}</span><span className="text-end tabular-nums text-slate-400">{degrees(stop.distance)}</span>
          </button>
        </li>
      ))}
    </ul>
    <p className="mt-3 text-[11px] leading-relaxed text-slate-400">The axis of the Earth swings round once in about 26,000 years. So the pole goes along the golden circle, and other stars become pole stars.</p>
  </>
}

function Egypt({ year, onYear }) {
  return <>
    <EgyptAges year={year} onYear={onYear}/>
    <div className="mt-3 text-[12px] leading-relaxed text-slate-300">
      <p>Three things of the sky met about 2800 BC, within a century or so. Thuban stood at the pole. Sirius came back before dawn on the longest day, when the Nile began to rise. And the first day of the Egyptian calendar fell on the return of Sirius. Soon after, the age of the pyramids began.</p>
      <p className="mt-2">The religion of Egypt is older: the oldest known temple was built some 600 years earlier. The Pyramid Texts, written later, send the dead king to the stars that never set and to Sirius. We know of no text that calls this meeting in the sky the cause.</p>
    </div>
    <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Dates of early Egypt can be wrong by a century or more. The return of Sirius is reckoned for Giza, with the Sun 10° below the horizon. The calendar is counted back from 139 AD.{' '}
      {SOURCES.map(([name, url], i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}</p>
  </>
}

/**
 * The pole stars of all ages, and what met in the sky when the first pyramids were built. It opens at `year`, that of the chart, or with `egypt` at that meeting.
 * `onPick(year)` moves the chart to the same day of another year.
 */
export default function PoleStarsWindow({ year: chartYear, egypt, brightness, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const [size, setSize] = useState(0)
  const [view, setView] = useState(egypt ? 'egypt' : 'turn')
  const { from, to, time } = SPANS[view]
  const [start, setStart] = useState(egypt ? MEETING : chartYear) // where it stands until time is moved
  const partOf = (value, span) => Math.max(0, Math.min(1, (value - span.from) / (span.to - span.from)))
  const play = usePlay(partOf(start, SPANS[view]), time)
  const year = play.moved ? from + play.part * (to - from) : start
  const shown = play.moved ? roundYear(year) : start
  const text = yearName(shown)

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => {
      const { width, height } = frame.current.getBoundingClientRect()
      setSize(Math.floor(window.innerWidth >= 1024 ? Math.min(width, height) : width))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const goTo = value => play.move(partOf(value, SPANS[view]))
  function change(next) {
    if (next === view) return
    const isThere = year >= SPANS[next].from && year <= SPANS[next].to
    const target = isThere ? year : MEETING
    setStart(target)
    play.move(partOf(target, SPANS[next]))
    setView(next)
  }
  const canPick = shown !== chartYear && shown >= FIRST_YEAR && shown <= LAST_YEAR

  return (
    <dialog ref={dialog} aria-label="Pole stars" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-2 sm:pb-2 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Pole stars</h2>
            <p className="mt-1 text-[15px] tabular-nums text-[#ffd36b]">{text}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>
        <div className={'flex-1 min-h-0 grid grid-cols-1 gap-5 lg:gap-8 px-4 sm:px-6 ' + (view === 'egypt' ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : 'lg:grid-cols-[minmax(0,1fr)_23rem]')}>
          <div ref={frame} className="min-h-0 min-w-0 flex items-center justify-center lg:overflow-hidden">
            {size > 0 && <PoleMap year={year} size={size} label={t`The northern sky with the way of its pole, ${text}`} onYear={value => {
              const inside = Math.max(from, Math.min(to, value))
              goTo(inside)
            }}/>}
          </div>
          <div className="min-h-0 lg:overflow-y-auto lg:pe-2">
            <div className="lg:min-h-full lg:flex lg:flex-col lg:justify-center">
              {view === 'egypt' ? <Egypt year={year} onYear={goTo}/> : <Turn year={year} shown={shown} onYear={goTo}/>}
            </div>
          </div>
        </div>
        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-1 pb-3 sm:pb-4">
          <PlayBar play={play} name="Let the ages go by" label="Year" text={text}/>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Choice name="What goes by" options={VIEWS} value={view} onChange={change}/>
            <button type="button" disabled={!canPick} onClick={() => { onPick(shown); dialog.current.close() }} title="The same day and time in that year. The chart can go from 4000 BC to 2999."
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this year</button>
            <SkySources/>
          </div>
        </div>
      </div>
    </dialog>
  )
}
