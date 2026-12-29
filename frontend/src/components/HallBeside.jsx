import { Suspense, lazy, useState } from 'react'
import { useRun } from '../hooks/useRun'
import { useSkies } from '../hooks/useSkies'
import { useSize } from '../hooks/useSize'
import { INSTRUMENTS, lacking, momentOf, stillWanted, writtenFor } from '../utils/ancientSkies'
import { localTime } from '../utils/time'
import BesideWindow, { PICTURE } from './BesideWindow'
import EventJump from './EventJump'
import { t } from '../i18n'

const HallPicture = lazy(() => import('./HallPicture'))

const [LARGEST, LINE] = [280, 20] // pixels: the height of a picture, and of the line under it

function Moving({ item, chart, skies, room, height, brightness }) {
  const [isStill] = useState(stillWanted)
  const missing = lacking(item, chart)
  const { part, isFaded } = useRun(!isStill && !missing)
  const instant = momentOf(item, chart.instant, part)
  const width = Math.min(room, height / item.tall)
  return <>
    <span style={{ height }} className="flex items-center justify-center">
      <span style={{ width, height: width * item.tall, opacity: isFaded ? 0 : missing ? 0.35 : 1 }} className="relative block pointer-events-none [&_*]:!pointer-events-none transition-opacity duration-300">
        <Suspense fallback={null}>
          <HallPicture id={item.id} instant={instant} chartInstant={chart.instant} yearOf={skies.yearOf} cycleOf={skies.cycleOf} pleiades={skies.pleiades} place={chart.place} clock={chart.clock} mansions={chart.mansions}
            hasTime={chart.time} width={width} brightness={Math.max(0, brightness)}/>
        </Suspense>
      </span>
    </span>
    <span className="block h-5 text-center text-[10px] leading-5 tabular-nums text-slate-400">{part > 0 && !isFaded && writtenFor(item, localTime(instant, chart.clock))}</span>
  </>
}

/**
 * The ancient instruments in the small window, one at a time, each set for the chart and moving; a click opens that one large. The others are as in AncientSkiesHall.
 * `onOpen(id)` opens an instrument, or without an id the whole hall.
 */
export default function HallBeside({ chart, brightness, loadYear, loadCycle, loadPleiades, onOpen, onHide }) {
  const [index, setIndex] = useState(() => Math.max(0, INSTRUMENTS.findIndex(item => !lacking(item, chart))))
  const [box, room, height] = useSize()
  const skies = useSkies(chart, loadYear, loadCycle, loadPleiades)
  const item = INSTRUMENTS[index]
  const missing = lacking(item, chart)
  return (
    <BesideWindow inRow title="Ancient skies" more="Open the hall of all eight" onOpen={() => onOpen()} onHide={onHide}>
      <EventJump label={item.name} what="instrument" wide onJump={by => setIndex((index + by + INSTRUMENTS.length) % INSTRUMENTS.length)}/>
      <button ref={box} type="button" disabled={Boolean(missing)} onClick={() => onOpen(item.id)} aria-label={t`Open large: ${item.name}`} title={missing ? undefined : t`Open large: ${item.name}`}
        style={{ height: LARGEST + LINE }} className={'mt-1 block w-full hover:enabled:brightness-110 ' + PICTURE}>
        <span className="absolute inset-0">{room > 0 && <Moving key={item.id} item={item} chart={chart} skies={skies} room={room} height={height - LINE} brightness={brightness}/>}</span>
      </button>
      <div className="text-center">
        <p className="text-[10px] text-slate-400">{item.from}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-300" style={{ textWrap: 'balance' }}>{missing ? t`To set it, ${missing} must be known.` : item.text}</p>
        {skies.failed && <p role="status" className="mt-1 text-[11px] text-slate-200">Some instruments could not be loaded. <button type="button" onClick={skies.ask} className="underline underline-offset-2 hover:text-white">Try again</button></p>}
      </div>
    </BesideWindow>
  )
}
