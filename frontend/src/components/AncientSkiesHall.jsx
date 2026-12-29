import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { hallAddress, openHere } from '../hooks/useHall'
import { useRun } from '../hooks/useRun'
import { useSkies } from '../hooks/useSkies'
import { INSTRUMENTS, lacking, momentOf, stillWanted, writtenFor } from '../utils/ancientSkies'
import { neutral, neutralPart } from '../utils/brightness'
import { clockOf, dateName } from '../utils/calendar'
import { localTime } from '../utils/time'
import { t } from '../i18n'
import LanguageChoice from './LanguageChoice'

const HallPicture = lazy(() => import('./HallPicture'))
const WINDOWS = {
  'egyptian-night': lazy(() => import('./EgyptWindow')),
  'babylonian-sky': lazy(() => import('./BabylonianSkyWindow')),
  'pleiades-year': lazy(() => import('./PleiadesWindow')),
  'year-animals': lazy(() => import('./YearAnimalsWindow')),
  'chinese-sky': lazy(() => import('./ChineseSkyWindow')),
  'maya-calendar': lazy(() => import('./MayaWindow')),
  'prague-astrolabe': lazy(() => import('./AstrolabeWindow')),
  'gdansk-clock': lazy(() => import('./GdanskClockWindow')),
}

function Exhibit({ item, chart, brightness, yearOf, cycleOf, pleiades, isActive, onDone, onPoint, onSeen, onOpen }) {
  const frame = useRef(null)
  const [width, setWidth] = useState(0)
  const { part, isFaded } = useRun(isActive, onDone)
  const missing = chart && lacking(item, chart)

  useLayoutEffect(() => {
    const sizes = new ResizeObserver(() => setWidth(frame.current.clientWidth))
    sizes.observe(frame.current)
    const views = new IntersectionObserver(([entry]) => onSeen(entry.isIntersecting), { threshold: 0.6 })
    views.observe(frame.current)
    return () => {
      sizes.disconnect()
      views.disconnect()
    }
  }, [])

  const instant = chart && momentOf(item, chart.instant, part)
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
              <HallPicture id={item.id} instant={instant} chartInstant={chart.instant} yearOf={yearOf} cycleOf={cycleOf} pleiades={pleiades} place={chart.place} clock={chart.clock} mansions={chart.mansions}
                hasTime={chart.time} width={width} brightness={Math.max(0, brightness)}/>
            </Suspense>}
          </div>
        </div>
        <p aria-hidden="true" className="h-5 mt-1 text-[10px] leading-5 tabular-nums text-slate-400">{part > 0 && !isFaded && writtenFor(item, localTime(instant, chart.clock))}</p>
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
 * `note` is said when there is no chart. `hall` is from useHall(). `loadYear`, `loadCycle` and `loadPleiades` ask the server, see chinese_sky.py, chinese_year.py and pleiades.py.
 * `onPick(instant)` moves the chart.
 */
export default function AncientSkiesHall({ chart, note, hall, brightness, loadYear, loadCycle, loadPleiades, onPick, onLeave }) {
  const dialog = useRef(null)
  const [isOpen, setIsOpen] = useState(false) // the window of an instrument opens only after the hall, or it would be under it
  const [turn, setTurn] = useState(0) // whose turn it is to move; only one does at a time
  const [pointed, setPointed] = useState(null)
  const [seen, setSeen] = useState([])
  const [isStill] = useState(stillWanted)
  const skies = useSkies(chart, loadYear, loadCycle, loadPleiades)

  useEffect(() => {
    dialog.current.showModal()
    dialog.current.focus() // not the first link, which would be framed
    setIsOpen(true)
  }, [])

  const count = INSTRUMENTS.length
  const canMove = i => seen.includes(i) && !lacking(INSTRUMENTS[i], chart)
  const next = from => INSTRUMENTS.map((_, i) => (from + i) % count).find(canMove)
  const moving = !chart || hall.id || isStill ? null : pointed ?? next(turn)
  const onSeen = (i, isIn) => setSeen(before => isIn ? [...before, i] : before.filter(other => other !== i))

  const Window = hall.id && WINDOWS[hall.id]
  const opened = hall.id && INSTRUMENTS.find(({ id }) => id === hall.id)
  const canOpen = isOpen && chart && opened && !lacking(opened, chart)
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
              {skies.failed && <span role="status" className="block text-slate-200">Some instruments could not be loaded. <button type="button" onClick={skies.ask} className="underline underline-offset-2 hover:text-white">Try again</button></span>}
            </p>
          </div>
          <div className="shrink-0 -my-2 flex flex-col-reverse sm:flex-row items-end sm:items-center gap-x-5">
            <LanguageChoice onLeave={onLeave}/>
            <a href="/cosmogram" onClick={openHere(hall.leave)} className="py-2 text-[11px] tracking-[0.12em] uppercase text-slate-200 underline-offset-4 hover:text-white hover:underline">← Cosmogram</a>
          </div>
        </header>
        <ul className="max-w-7xl mx-auto px-5 pt-8 lg:pt-3 pb-12 lg:pb-6 flex flex-wrap justify-center gap-x-8 gap-y-14 lg:gap-x-[3%] lg:gap-y-7">
          {INSTRUMENTS.map((item, i) => (
            <Exhibit key={item.id} item={item} chart={chart} brightness={brightness} yearOf={skies.yearOf} cycleOf={skies.cycleOf} pleiades={skies.pleiades} isActive={moving === i}
              onDone={() => { if (pointed === null) setTurn((i + 1) % count) }} onPoint={isOn => setPointed(isOn ? i : null)} onSeen={isIn => onSeen(i, isIn)} onOpen={() => hall.open(item.id)}/>
          ))}
        </ul>
      </dialog>
      {canOpen && <Suspense fallback={null}>
        <Window instant={chart.instant} place={chart.place} clock={chart.clock} mansions={chart.mansions} dayOnly={!chart.time} brightness={brightness}
          load={{ 'year-animals': skies.loadCycle, 'pleiades-year': skies.loadPleiades }[hall.id] || skies.loadYear} onPick={instant => { onPick(instant); hall.leave() }} onClose={hall.close}/>
      </Suspense>}
    </>
  )
}
