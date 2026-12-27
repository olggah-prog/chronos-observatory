import { eventAddress, eventDate, eventPlace, eventTime, neighbours } from '../utils/history'

const LINK = 'underline underline-offset-2 hover:text-slate-100'

/** Which event of history the chart is for, with its source and the way to the events before and after it. */
export default function HistoryBar({ event, dayOnly }) {
  const { before, after } = neighbours(event)
  const { source } = event
  return (
    <section aria-label="Which event it is" className="mt-5 px-1 flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
      <h2 className="text-lg text-white">{event.title}</h2>
      <nav aria-label="Events" className="sm:ml-auto flex items-baseline gap-x-5 text-[11px] text-slate-300">
        {before && <a href={eventAddress(before.id)} title={before.title} className="hover:text-slate-100">‹ Earlier</a>}
        <a href="/events" className={LINK}>All events</a>
        {after && <a href={eventAddress(after.id)} title={after.title} className="hover:text-slate-100">Later ›</a>}
      </nav>
      <p className="w-full text-[12px] leading-relaxed text-slate-400">
        {[eventDate(event) + (eventTime(event) && `, ${eventTime(event)}`), eventPlace(event)].join(' · ')}. {event.note} Source: <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>{source.title}</a>.
        {dayOnly && <span className="text-slate-300"> The time of day is not known, so there are no Ascendant and houses. The planets stand as at midday; the Moon was somewhere on the pale arc, and its aspects are left out.</span>}
      </p>
    </section>
  )
}
