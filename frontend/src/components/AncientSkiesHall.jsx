import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { hallAddress, openHere } from '../hooks/useHall'
import { useRun } from '../hooks/useRun'
import { useYears } from '../hooks/useYears'
import { INSTRUMENTS, lacking } from '../utils/ancientSkies'
import { neutral, neutralPart } from '../utils/brightness'
import { clockOf, dateName, dateOf, yearName } from '../utils/calendar'
import { inRange, localTime } from '../utils/time'
import { cycleStart } from '../utils/yearAnimals'
import { t } from '../i18n'
import LanguageChoice from './LanguageChoice'

const HallPicture = lazy(() => import('./HallPicture'))
const WINDOWS = {
  'egyptian-night': lazy(() => import('./EgyptWindow')),
  'babylonian-sky': lazy(() => import('./BabylonianSkyWindow')),
  'year-animals': lazy(() => import('./YearAnimalsWindow')),
  'chinese-sky': lazy(() => import('./ChineseSkyWindow')),
  'maya-calendar': lazy(() => import('./MayaWindow')),
  'prague-astrolabe': lazy(() => import('./AstrolabeWindow')),
  'gdansk-clock': lazy(() => import('./GdanskClockWindow')),
}

const WRITTEN = { time: clockOf, date: dateName, year: local => yearName(dateOf(local).year) }
const smooth = part => part * part * (3 - 2 * part)
const stillWanted = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The answers of the server are kept, so that an instrument opens at once with the year that its small picture has. */
function useKept(load) {
  const kept = useRef(new Map())
  return key => {
    if (!kept.current.has(key)) {
      const answer = load(key)
      kept.current.set(key, answer)
      answer.catch(() => kept.current.delete(key))
    }
    return kept.current.get(key)
  }
}

/** The sixty Chinese years, each loaded once; `of(first)` gives them or null. */
function useCycles(load) {
  const cycles = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  return {
    failed,
    of: first => cycles.current.get(first) || null,
    want: first => {
      if (cycles.current.has(first)) return
      cycles.current.set(first, null)
      setFailed(false)
      load(first).then(cycle => {
        cycles.current.set(first, cycle)
        setLoaded(count => count + 1)
      }).catch(() => {
        cycles.current.delete(first)
        setFailed(true)
      })
    },
  }
}

function Exhibit({ item, chart, brightness, yearOf, cycleOf, isActive, onDone, onPoint, onSeen, onOpen }) {
  const frame = useRef(null)
  const [width, setWidth] = useState(0)
  const { part, isFaded } = useRun(isActive, onDone)
  const missing = chart && lacking(item, chart)

  useEffect(() => {
    const sizes = new ResizeObserver(() => setWidth(frame.current.clientWidth))
    sizes.observe(frame.current)
    const views = new IntersectionObserver(([entry]) => onSeen(entry.isIntersecting), { threshold: 0.6 })
    views.observe(frame.current)
    return () => {
      sizes.disconnect()
      views.disconnect()
    }
  }, [])

  const there = chart && chart.instant + (item.isEven ? part : smooth(part)) * item.lasts
  const instant = chart && (inRange(there) ? there : chart.instant)
  const Tag = chart && !missing ? 'a' : 'div'
  const link = Tag === 'a' && { href: hallAddress(item.id), onClick: openHere(onOpen) }
  return (
    <li className="w-full max-w-[21rem] sm:w-[17rem] lg:w-[22%] lg:max-w-[18rem]">
      <Tag {...link} onPointerEnter={event => event.pointerType === 'mouse' && !missing && onPoint(true)} onPointerLeave={() => onPoint(false)}
        onFocus={event => event.target.matches(':focus-visible') && onPoint(true)} onBlur={() => onPoint(false)}
        className={'group block text-center outline-offset-8 ' + (missing ? 'cursor-default' : '')}>
        <div className="flex items-end justify-center sm:h-[17rem] lg:h-[clamp(11rem,28vh,18rem)]">
          <div ref={frame} aria-hidden="true" style={{ aspectRatio: 1 / item.tall, opacity: isFaded ? 0 : missing ? 0.35 : 1 }}
            className={'relative pointer-events-none [&_*]:!pointer-events-none transition-opacity duration-300 ' + (item.tall === 1 ? 'w-full sm:w-auto sm:h-full' : 'w-full')}>
            {chart && width > 0 && <Suspense fallback={null}>
              <HallPicture id={item.id} instant={instant} chartInstant={chart.instant} yearOf={yearOf} cycleOf={cycleOf} place={chart.place} clock={chart.clock} mansions={chart.mansions}
                hasTime={chart.time} width={width} brightness={Math.max(0, brightness)}/>
            </Suspense>}
          </div>
        </div>
        <p aria-hidden="true" className="h-5 mt-1 text-[10px] leading-5 tabular-nums text-slate-400">{part > 0 && !isFaded && WRITTEN[item.shows](localTime(instant, chart.clock))}</p>
        <h2 className="text-[13px] tracking-[0.14em] uppercase text-white underline-offset-4 group-hover:underline">{item.name}</h2>
        <p className="mt-1 text-[10px] text-slate-400">{item.from}</p>
        <p className="mt-2 mx-auto max-w-[17rem] text-[12px] leading-relaxed text-slate-300">{missing ? t`To set it, ${missing} must be known.` : item.text}</p>
      </Tag>
    </li>
  )
}

/**
 * The old instruments side by side, each set for the chart, and the window of the one that is open. `chart` is { instant, clock, place, time, mansions },
 * or null while there is none: `place` is null when it is not known, `time` says whether the hour is, and `mansions` are the 28 of China.
 * `note` is said when there is no chart. `hall` is from useHall(). `loadYear` and `loadCycle` ask the server, see chinese_sky.py and chinese_year.py.
 * `onPick(instant)` moves the chart.
 */
export default function AncientSkiesHall({ chart, note, hall, brightness, loadYear, loadCycle, onPick, onLeave }) {
  const dialog = useRef(null)
  const [turn, setTurn] = useState(0) // whose turn it is to move; only one does at a time
  const [pointed, setPointed] = useState(null)
  const [seen, setSeen] = useState([])
  const [isStill] = useState(stillWanted)
  const [yearFrom, cycleFrom] = [useKept(loadYear), useKept(loadCycle)]
  const years = useYears(yearFrom, chart?.clock)
  const cycles = useCycles(cycleFrom)

  useEffect(() => {
    dialog.current.showModal()
    dialog.current.focus() // not the first link, which would be framed
  }, [])

  const number = chart && dateOf(localTime(chart.instant, chart.clock)).year
  function wantAll() {
    if (!chart) return
    // What the small pictures come to: the year after, and twelve Chinese years on.
    years.want(number)
    if (inRange(chart.instant + 366 * 86400000)) years.want(number + 1)
    for (const first of new Set([number - 1, number, number + 13].map(cycleStart))) cycles.want(first)
  }
  useEffect(wantAll, [number])

  const count = INSTRUMENTS.length
  const canMove = i => seen.includes(i) && !lacking(INSTRUMENTS[i], chart)
  const next = from => INSTRUMENTS.map((_, i) => (from + i) % count).find(canMove)
  const moving = !chart || hall.id || isStill ? null : pointed ?? next(turn)
  const onSeen = (i, isIn) => setSeen(before => isIn ? [...before, i] : before.filter(other => other !== i))

  const Window = hall.id && WINDOWS[hall.id]
  const opened = hall.id && INSTRUMENTS.find(({ id }) => id === hall.id)
  const canOpen = chart && opened && !lacking(opened, chart)
  const local = chart && localTime(chart.instant, chart.clock)

  return (
    <>
      <dialog ref={dialog} tabIndex={-1} aria-label="Ancient skies" onCancel={event => { event.preventDefault(); hall.leave() }}
        style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh', background: `radial-gradient(ellipse at 50% 30%, ${neutral('#101b29', brightness)} 0%, ${neutral('#070e18', brightness)} 54%, ${neutral('#03070d', brightness)} 100%)` }}
        className="m-0 p-0 max-w-none max-h-none border-0 outline-none text-slate-100 overflow-y-auto overscroll-contain">
        <header className="max-w-7xl mx-auto px-5 pt-5 flex items-start justify-between gap-6">
          <div>
            <div className="text-[10px] tracking-[0.38em] text-slate-300 uppercase">Synchro Observatory</div>
            <h1 className="text-xl sm:text-2xl tracking-[0.18em] text-white mt-1">ANCIENT SKIES</h1>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {chart ? t`Set for ${dateName(local)}${chart.time ? `, ${clockOf(local)}` : ''}${chart.place ? `, ${chart.place.name.split(',')[0]}` : ''}` : note}
              {(years.failed || cycles.failed) && <span role="status" className="block text-slate-200">Some instruments could not be loaded. <button type="button" onClick={wantAll} className="underline underline-offset-2 hover:text-white">Try again</button></span>}
            </p>
          </div>
          <div className="shrink-0 -my-2 flex flex-col-reverse sm:flex-row items-end sm:items-center gap-x-5">
            <LanguageChoice onLeave={onLeave}/>
            <a href="/cosmogram" onClick={openHere(hall.leave)} className="py-2 text-[11px] tracking-[0.12em] uppercase text-slate-200 underline-offset-4 hover:text-white hover:underline">← Cosmogram</a>
          </div>
        </header>
        <ul className="max-w-7xl mx-auto px-5 pt-8 lg:pt-3 pb-12 lg:pb-6 flex flex-wrap justify-center gap-x-8 gap-y-14 lg:gap-x-[3%] lg:gap-y-7">
          {INSTRUMENTS.map((item, i) => (
            <Exhibit key={item.id} item={item} chart={chart} brightness={brightness} yearOf={years.of} cycleOf={cycles.of} isActive={moving === i}
              onDone={() => { if (pointed === null) setTurn((i + 1) % count) }} onPoint={isOn => setPointed(isOn ? i : null)} onSeen={isIn => onSeen(i, isIn)} onOpen={() => hall.open(item.id)}/>
          ))}
        </ul>
      </dialog>
      {canOpen && <Suspense fallback={null}>
        <Window instant={chart.instant} place={chart.place} clock={chart.clock} mansions={chart.mansions} dayOnly={!chart.time} brightness={brightness}
          load={hall.id === 'year-animals' ? cycleFrom : yearFrom} onPick={instant => { onPick(instant); hall.leave() }} onClose={hall.close}/>
      </Suspense>}
    </>
  )
}
