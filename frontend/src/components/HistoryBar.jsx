import { dateName, localOf } from '../utils/calendar'
import { eventAddress, eventDate, eventPlace, eventTime, neighbours, stageInstant } from '../utils/history'

const LINK = 'underline underline-offset-2 hover:text-slate-100'

/**
 * Which event of history the chart is for, with its source and the way to the events before and after it.
 * For one that lasted, `onStage(instant)` moves the wheel to its beginning, peak or end, and `instant` is where the wheel is.
 */
export default function HistoryBar({ event, dayOnly, instant, onStage }) {
  const { before, after } = neighbours(event)
  const { source } = event
  return (
    <section aria-label="Which event it is" className="mt-5 px-1 flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
      <h2 className="text-lg text-white">{event.title}</h2>
      <nav aria-label="Events" className="sm:ms-auto flex items-baseline gap-x-5 text-[11px] text-slate-300">
        {before && <a href={eventAddress(before.id)} title={before.title} className="hover:text-slate-100">‹ Earlier</a>}
        <a href="/events" className={LINK}>All events</a>
        {after && <a href={eventAddress(after.id)} title={after.title} className="hover:text-slate-100">Later ›</a>}
      </nav>
      {onStage && event.stages && (
        <div role="group" aria-label="Moments of the event" className="w-full flex flex-wrap gap-1.5">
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
      <p className="w-full text-[12px] leading-relaxed text-slate-400">
        {[eventDate(event) + (eventTime(event) && `, ${eventTime(event)}`), eventPlace(event)].join(' · ')}. {event.note} Source: <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>{source.title}</a>.
        {dayOnly && <span className="text-slate-300"> The time of day is not known, so there are no Ascendant and houses. The planets stand as at midday; the Moon was somewhere on the pale arc, and its aspects are left out.</span>}
      </p>
    </section>
  )
}
