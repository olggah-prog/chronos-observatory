import { Suspense, lazy, useState } from 'react'
import { useRun } from '../hooks/useRun'
import { useSkies } from '../hooks/useSkies'
import { useSize } from '../hooks/useSize'
import { INSTRUMENTS, lacking, momentOf, stillWanted, writtenFor } from '../utils/ancientSkies'
import { localTime } from '../utils/time'
import BesideWindow, { PICTURE } from './BesideWindow'
import EventJump from './EventJump'
import { usePane } from './Pane'
import { t } from '../i18n'

const HallPicture = lazy(() => import('./HallPicture'))

const [LARGEST, LINE] = [280, 20] // pixels: the height of a picture, and of the line under it
const [GAP, NAME, TOGETHER] = [8, 34, 250] // all together, in pixels: the space between them, the height of a name and of the whole
const CLEARER = 'brightness(1.3) drop-shadow(0 0 0.4px #cbd5e1)' // for thin lines, which are lost in so small a picture

function Picture({ item, chart, skies, instant, width, isFaded, brightness }) {
  return (
    <span aria-hidden="true" style={{ width, height: width * item.tall, opacity: isFaded ? 0 : lacking(item, chart) ? 0.35 : 1 }} className="relative block pointer-events-none [&_*]:!pointer-events-none transition-opacity duration-300">
      <Suspense fallback={null}>
        <HallPicture id={item.id} instant={instant} chartInstant={chart.instant} yearOf={skies.yearOf} cycleOf={skies.cycleOf} pleiades={skies.pleiades} place={chart.place} clock={chart.clock} mansions={chart.mansions}
          hasTime={chart.time} width={width} brightness={Math.max(0, brightness)}/>
      </Suspense>
    </span>
  )
}

function Moving({ item, room, height, ...rest }) {
  const { chart } = rest
  const [isStill] = useState(stillWanted)
  const { part, isFaded } = useRun(!isStill && !lacking(item, chart))
  const instant = momentOf(item, chart.instant, part)
  return <>
    <span style={{ height }} className="flex items-center justify-center">
      <Picture {...rest} item={item} instant={instant} width={Math.min(room, height / item.tall)} isFaded={isFaded}/>
    </span>
    <span className="block h-5 text-center text-[10px] leading-5 tabular-nums text-slate-400">{part > 0 && !isFaded && writtenFor(item, localTime(instant, chart.clock))}</span>
  </>
}

/** All of them with their names, at rest. */
function Everything({ chart, skies, brightness, onChoose }) {
  const [box, room, height] = useSize()
  const pane = usePane()
  // As many in a row as makes them largest: four in a low window, fewer on the whole screen of a phone.
  const [across, side] = [4, 3, 2].map(count => {
    const down = Math.ceil(INSTRUMENTS.length / count)
    return [count, Math.min((room - (count - 1) * GAP) / count, (height - (down - 1) * GAP) / down - NAME)]
  }).reduce((best, next) => next[1] > best[1] ? next : best)
  return (
    <div ref={box} style={{ height: pane ? '100%' : TOGETHER }} className={PICTURE}>
      <div style={{ gap: GAP, gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }} className="absolute inset-0 grid content-center">
        {side > 0 && INSTRUMENTS.map(item => (
          <button key={item.id} type="button" onClick={() => onChoose(item.id)} title={item.name} className="group flex flex-col items-center hover:brightness-125">
            <span style={{ height: side, filter: item.isThin ? CLEARER : undefined }} className="flex items-center justify-center">
              <Picture item={item} chart={chart} skies={skies} instant={chart.instant} width={Math.floor(side)} brightness={brightness}/>
            </span>
            <span style={{ height: NAME }} className="block pt-1.5 text-center text-[10px] leading-[13px] text-slate-200 underline-offset-2 group-hover:underline">{item.short || item.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function One({ item, chart, skies, brightness, failed, onChoose, onOpen, onHide }) {
  const [box, room, height] = useSize()
  const missing = lacking(item, chart)
  const jump = by => onChoose(INSTRUMENTS[(INSTRUMENTS.indexOf(item) + by + INSTRUMENTS.length) % INSTRUMENTS.length].id)
  return (
    <BesideWindow inRow title="Ancient skies" more={!missing && 'Open large'} onOpen={() => onOpen(item.id)} onHide={onHide}
      also={<button type="button" onClick={() => onChoose(null)} className="py-1 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white">← All eight</button>}>
      <EventJump label={item.name} what="instrument" wide onJump={jump}>
        <span className="text-center text-[11px] leading-snug tracking-[0.12em] uppercase text-slate-100" style={{ textWrap: 'balance' }}>{item.name}</span>
      </EventJump>
      <button ref={box} type="button" disabled={Boolean(missing)} onClick={() => onOpen(item.id)} aria-label={t`Open large: ${item.name}`} title={missing ? undefined : t`Open large: ${item.name}`}
        style={{ height: LARGEST + LINE }} className={'mt-1 block w-full hover:enabled:brightness-110 ' + PICTURE}>
        <span className="absolute inset-0">{room > 0 && <Moving key={item.id} item={item} chart={chart} skies={skies} room={room} height={height - LINE} brightness={brightness}/>}</span>
      </button>
      <div className="text-center">
        <p className="text-[10px] text-slate-400">{item.from}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-300" style={{ textWrap: 'balance' }}>{missing ? t`To set it, ${missing} must be known.` : item.text}</p>
        {failed}
      </div>
    </BesideWindow>
  )
}

/**
 * The ancient instruments in the small window: first all of them, so that nobody misses the others, and after a click one, set for the chart and moving. A click on that one opens it large.
 * The others are as in AncientSkiesHall. `onOpen(id)` opens an instrument, or without an id the whole hall.
 */
export default function HallBeside({ chart, brightness, loadYear, loadCycle, loadPleiades, onOpen, onHide }) {
  const [id, setId] = useState(null) // the chosen one, or null for all
  const skies = useSkies(chart, loadYear, loadCycle, loadPleiades)
  const failed = skies.failed && <p role="status" className="mt-1 text-center text-[11px] text-slate-200">Some instruments could not be loaded. <button type="button" onClick={skies.ask} className="underline underline-offset-2 hover:text-white">Try again</button></p>
  if (!id) {
    return (
      <BesideWindow key="all" title="Ancient skies" more="Open the hall of all eight" onOpen={() => onOpen()} onHide={onHide}>
        <Everything chart={chart} skies={skies} brightness={brightness} onChoose={setId}/>
        {failed}
      </BesideWindow>
    )
  }
  return <One key="one" item={INSTRUMENTS.find(item => item.id === id)} chart={chart} skies={skies} brightness={brightness} failed={failed} onChoose={setId} onOpen={onOpen} onHide={onHide}/>
}
