import { dateName, localOf } from '../utils/calendar'
import { openHere } from '../hooks/useHall'
import { eventAddress, eventDate, eventPlace, eventTime, neighbours, stageInstant } from '../utils/history'

const LINK = 'underline underline-offset-2 hover:text-slate-100'

/**
 * Which event of history the chart is for, with its source and the way to the events before and after it.
 * For one that lasted, `onStage(instant)` moves the wheel to its beginning, peak or end, and `instant` is where the wheel is.
 * `onPick(id)` puts the one before or after on the wheel; without it they are not offered.
 */
export default function HistoryInfo({ event, dayOnly, instant, onStage, disabled, onPick }) {
  const { before, after } = neighbours(event)
  const { source } = event
  return (
    <>
      <h2 className="text-lg leading-snug text-white">{event.title}</h2>
      {onStage && event.stages && (
        <div role="group" aria-label="Moments of the event" className="mt-2 flex flex-wrap gap-1.5">
          {event.stages.map(stage => {
            const at = stageInstant(event, stage)
            return (
              <button key={stage.name} type="button" aria-pressed={instant === at} onClick={() => onStage(at)}
                className={'px-3 py-1 rounded-full border text-[11px] ' + (instant === at ? 'border-slate-300/60 bg-slate-300/20 text-slate-100' : 'border-white/10 text-slate-300 hover:text-slate-100')}>
                {stage.name} · {dateName(localOf(stage.local))}
              </button>
            )
          })}
        </div>
      )}
      <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
        {[eventDate(event) + (eventTime(event) && `, ${eventTime(event)}`), eventPlace(event)].join(' · ')}. {event.note} Source: <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>{source.title}</a>.
        {dayOnly && <span className="text-slate-300"> The time of day is not known, so there are no Ascendant and houses. The planets stand as at midday; the Moon was somewhere on the pale arc, and its aspects are left out.</span>}
      </p>
      {onPick && <nav aria-label="Events" className="time-row mt-2 flex justify-between text-[11px] text-slate-300">
        {[[before, '‹ Earlier'], [after, 'Later ›']].map(([other, words]) => other
          ? <a key={words} href={eventAddress(other.id)} title={other.title} onClick={openHere(() => disabled || onPick(other.id))} className="py-1 hover:text-slate-100">{words}</a>
          : <span key={words}/>)}
      </nav>}
    </>
  )
}
