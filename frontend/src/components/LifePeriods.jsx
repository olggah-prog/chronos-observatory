import { useEffect, useRef, useState } from 'react'
import { PLANET_THEMES, THEME_SOURCES } from '../data/archetypes'
import { ANGLE_FACTS, ASPECT_MEANINGS, BODY_FACTS } from '../data/facts'
import { aspectColor } from '../utils/aspects'
import { brightPlanet, neutral } from '../utils/brightness'
import { dateName, dateOf, yearName } from '../utils/calendar'
import { SMOOTH, endOf, mainPeriod, ownNote, peaksOf, periodKey, startOf } from '../utils/periods'
import { PLANET_META } from '../utils/planets'
import { LATEST, localTime, yearSpan } from '../utils/time'
import { t } from '../i18n'
import AstroGlyph from './AstroGlyph'
import { usePane } from './Pane'
import Switch from './Switch'

const DAY = 86400000
const YEAR = 365.2425 * DAY
const [BEFORE, AFTER] = [8 * YEAR, 22 * YEAR] // loaded at once around the years on the strip
const [PAUSE, TIMEOUT] = [350, 30000] // ms
const ROW = 26 // pixels
const GRID = 'grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-2'
const LINK = 'underline underline-offset-2 hover:text-white'

/** What a period is about, and its dates in their order. */
function Details({ period, clock, brightness, disabled, onPick }) {
  const { body, aspect, point } = period
  const touched = (ANGLE_FACTS[point] || BODY_FACTS[point]).meaning
  const note = ownNote(period)
  const dates = [
    period.from_birth ? null : { at: startOf(period), name: 'Begins' },
    ...peaksOf(period).map(peak => ({ ...peak, isPeak: true })),
    { at: endOf(period), name: 'Ends' },
  ].filter(Boolean)
  return (
    <div className="mb-2 px-2 pt-1 pb-2 rounded-b bg-white/[0.05] text-[11px] leading-snug">
      <p className="text-slate-100">{body} — {t`birth ${point}`} · <span style={{ color: aspectColor(aspect, brightness) }}>{aspect}</span></p>
      <p className="mt-1 text-slate-300">{t`${body}: ${PLANET_THEMES[body]}`}.</p>
      {point !== body && <p className="text-slate-300">{t`${point}: ${touched}`}.</p>}
      <p className="text-slate-300 first-letter:uppercase">{t`${aspect}: ${ASPECT_MEANINGS[aspect]}`}.</p>
      {note && <p className="mt-1 text-slate-100">{note}</p>}
      <ul className="mt-2 max-w-[26rem]">
        {period.from_birth && <li className="px-1 text-slate-400">It began before the birth</li>}
        {dates.map(({ at, name, isPeak }) => (
          <li key={at}>
            <button type="button" disabled={disabled} onClick={() => onPick(at, period)} title="Move the chart to this day"
              className={'w-full px-1 py-0.5 rounded flex justify-between gap-3 text-start hover:bg-white/10 ' + (isPeak ? 'text-slate-100' : 'text-slate-400')}>
              <span>{name}</span><span className="tabular-nums whitespace-nowrap">{dateName(localTime(at, clock))}</span>
            </button>
          </li>
        ))}
      </ul>
      {period.passes.length > 1 && <p className="mt-1 px-1 text-slate-400">It is one period: on its way the planet turns back for some months, so it passes the same place more than once.</p>}
    </div>
  )
}

/**
 * When Saturn, Uranus, Neptune and Pluto touch the planets of a birth chart, on a strip of `span` years. A row is one period, and a click tells about it.
 * `birth` is the instant of the birth, `instant` that of the chart, which the strip follows, by `clock`. `load(from, to, signal)` gets the periods,
 * and `onPick(instant, period)` moves the chart to a day of one. With `dayOnly` the hour of birth is not known. `className` is for the list, which scrolls.
 */
export default function LifePeriods({ birth, instant, zodiac, clock, dayOnly, span, brightness, disabled, load, onPick, className = '' }) {
  const yearOf = at => dateOf(localTime(at, clock)).year
  const birthYear = yearOf(birth)
  const firstFor = at => Math.max(birthYear, yearOf(at) - Math.floor(span / 4))
  const [first, setFirst] = useState(() => firstFor(instant)) // year
  const [smooth, setSmooth] = useState(false)
  const [chosen, setChosen] = useState(null) // the key of the period that is told about
  const [found, setFound] = useState(null) // { of, from, to, periods }
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const latestLoad = useRef(load)
  latestLoad.current = load
  const running = useRef(null) // the latest request
  const isFirst = useRef(true)
  const list = useRef(null)
  const pane = usePane() // too low for a list that moves inside of it: there all moves together

  const [from, to] = [yearSpan(first, clock).start, yearSpan(first + span - 1, clock).end]
  const of = [birth, zodiac, dayOnly].join()
  const isLoaded = found?.of === of && found.from <= Math.max(from, birth) && found.to >= Math.min(to, LATEST)

  // The strip follows the wheel when time goes past its end.
  useEffect(() => {
    if (instant < from || instant >= to) setFirst(firstFor(instant))
  }, [instant, span])

  // One request at a time, as each takes the server a second or two, and none for years that are only passed by.
  useEffect(() => {
    if (isLoaded) return
    let isOver = false
    const [start, end] = [Math.max(birth, from - BEFORE), Math.min(LATEST, to + AFTER)]
    setFailed(false)
    const timer = setTimeout(async () => {
      await running.current
      if (isOver) return
      running.current = latestLoad.current(start, end, AbortSignal.timeout(TIMEOUT))
        .then(periods => { if (!isOver) setFound({ of, from: start, to: end, periods }) }, () => { if (!isOver) setFailed(true) })
    }, isFirst.current ? 0 : PAUSE)
    isFirst.current = false
    return () => {
      isOver = true
      clearTimeout(timer)
    }
  }, [of, isLoaded, first, span, tries])

  const all = found?.of === of ? found.periods : []
  // At first it tells about what is going on now.
  useEffect(() => {
    if (!found) return
    const main = mainPeriod(found.periods.filter(period => !SMOOTH.includes(period.aspect)), instant)
    setChosen(before => found.periods.some(period => periodKey(period) === before) ? before : main ? periodKey(main) : null)
  }, [found])
  // What is told is to be seen whole, or from its beginning.
  useEffect(() => {
    const opened = list.current.querySelector('[aria-expanded=true]')?.parentElement
    if (!opened) return
    const frame = pane ? list.current.parentElement : list.current
    const { scrollTop, clientHeight } = frame
    const { offsetHeight } = opened
    const offsetTop = opened.getBoundingClientRect().top - frame.getBoundingClientRect().top + scrollTop
    if (offsetTop < scrollTop || offsetTop + offsetHeight > scrollTop + clientHeight) frame.scrollTop = Math.min(offsetTop, Math.max(0, offsetTop + offsetHeight - clientHeight))
  }, [found, chosen, smooth])

  const shown = all.filter(period => startOf(period) < to && endOf(period) > from && (smooth || !SMOOTH.includes(period.aspect)))
  const years = Array.from({ length: span }, (_, i) => first + i)
  const share = at => 100 * Math.max(0, Math.min(1, (at - from) / (to - from)))
  const line = strength => neutral(`rgba(214,223,236,${strength})`, brightness)
  const arrow = direction => {
    const next = Math.max(birthYear, first + direction * Math.ceil(span / 2))
    const name = direction < 0 ? 'Earlier years' : 'Later years'
    return (
      <button type="button" aria-label={name} title={name} disabled={next === first || yearSpan(next, clock).start >= LATEST} onClick={() => setFirst(next)} className="px-3 py-1.5 text-slate-300 hover:text-white disabled:opacity-40">
        <svg viewBox="0 0 12 20" aria-hidden="true" className="w-2 h-3"><path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
    )
  }
  const lastYear = first + span - 1
  return <>
    <div className="time-row flex items-center justify-center gap-2 text-[12px] tabular-nums text-slate-100">
      {arrow(-1)}
      <span className="text-center">{yearName(first)} – {yearName(lastYear)}<span className="block text-[10px] text-slate-400">{t`age ${first - birthYear} – ${lastYear - birthYear}`}</span></span>
      {arrow(1)}
    </div>
    <div dir="ltr" className={GRID + ' mt-1 text-[10px] tabular-nums text-slate-400'}>
      <span/>
      <span className="flex">{years.map(year => <span key={year} className="flex-1 min-w-0 border-l border-white/15 ps-1">{span > 6 || year < 1000 ? yearName(year) : year}</span>)}</span>
    </div>
    <div ref={list} aria-busy={!isLoaded} className={(pane ? 'shrink-0' : className) + ' relative ' + (isLoaded || !shown.length ? '' : 'opacity-60')}>
      {shown.map(period => {
        const { body, aspect, point, visits } = period
        const key = periodKey(period)
        const color = brightPlanet(body, PLANET_META[body].color, brightness < 0 ? brightness : 0.5 + brightness / 2) // thin lines need stronger colours than the wheel
        const [start, end] = [startOf(period), endOf(period)]
        const isNow = start <= instant && end >= instant
        const isOpen = chosen === key
        return (
          <div key={key}>
            <button type="button" dir="ltr" aria-expanded={isOpen} onClick={() => setChosen(isOpen ? null : key)}
              aria-label={`${t(body)} — ${t`birth ${point}`}, ${t(aspect)}: ${dateName(localTime(start, clock))} – ${dateName(localTime(end, clock))}`}
              className={GRID + ' w-full hover:bg-white/10 aria-expanded:bg-white/[0.05]'} style={{ height: ROW }}>
              <span className={'flex items-center gap-1 ps-1 ' + (isNow || isOpen ? '' : 'opacity-60')}>
                <AstroGlyph name={body} size={17} color={color}/>
                <AstroGlyph name={aspect} size={13} reach={290} color={aspectColor(aspect, brightness)}/>
                {point in ANGLE_FACTS ? <span className="text-[10px] text-slate-200">{point}</span> : <AstroGlyph name={point} size={17} color={line(0.9)}/>}
              </span>
              <svg aria-hidden="true" className={'w-full h-full ' + (isNow || isOpen ? '' : 'opacity-70')}>
                {years.map(year => <line key={year} x1={`${share(yearSpan(year, clock).start)}%`} x2={`${share(yearSpan(year, clock).start)}%`} y1="0" y2="100%" stroke={line(0.12)}/>)}
                <line x1={`${share(start)}%`} x2={`${share(end)}%`} y1={ROW / 2} y2={ROW / 2} stroke={color} strokeWidth="1.5" strokeOpacity="0.6"/>
                {visits.map(([begin, finish]) => <line key={begin} x1={`${share(Date.parse(begin))}%`} x2={`${share(Date.parse(finish))}%`} y1={ROW / 2} y2={ROW / 2} stroke={color} strokeWidth="7"/>)}
                {peaksOf(period).filter(({ at }) => at >= from && at < to).map(({ at }) => <circle key={at} cx={`${share(at)}%`} cy={ROW / 2} r="2.5" fill={line(1)} stroke="#070e18" strokeWidth="1"/>)}
                {instant >= from && instant < to && <line x1={`${share(instant)}%`} x2={`${share(instant)}%`} y1="0" y2="100%" stroke={line(0.75)}/>}
              </svg>
            </button>
            {isOpen && <Details period={period} clock={clock} brightness={brightness} disabled={disabled} onPick={onPick}/>}
          </div>
        )
      })}
      {!shown.length && <p role="status" className="py-3 text-center text-[11px] text-slate-400">{isLoaded ? 'None in these years.' : failed ? 'Could not load the periods.' : 'Calculating…'}</p>}
    </div>
    {failed && !isLoaded && <div className="text-center"><button type="button" onClick={() => setTries(tries + 1)} className={'text-[11px] text-slate-200 ' + LINK}>Try again</button></div>}
    <div className="mt-1 border-t border-white/10"><Switch on={smooth} onChange={setSmooth}>Trines and sextiles</Switch></div>
    {dayOnly && <p className="mb-1 text-[10px] leading-snug text-slate-300">The hour of birth is not known, so the Moon and the angles are left out, and the dates are approximate.</p>}
    <p className="text-[10px] leading-snug text-slate-400">The thick line is the time within 1° of the exact aspect, a dot is the exact day. These are themes of astrological tradition, not events foretold, and science has not confirmed them. After ideas of{' '}
      {THEME_SOURCES.map(({ name, url }, i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}.</p>
  </>
}
