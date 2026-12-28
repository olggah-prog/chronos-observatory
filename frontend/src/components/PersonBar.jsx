import { julianDateName } from '../utils/calendar'
import { FIELDS, isOwn, knownDate, lifeYears } from '../utils/people'
import { t } from '../i18n'

const LINK = 'underline underline-offset-2 hover:text-slate-100'

function Source({ source }) {
  return <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>{source.title}</a>
}

/**
 * Whose chart is on the wheel, and how much is known about the birth. `person` is from the server, see
 * /api/person, or a chart of one's own with a name only. `dayOnly` says that the wheel shows a birth without its hour,
 * and `addressOf(id)` gives the address of the same wheel with another of the proposed dates.
 * `second` is for the second person of a synastry, whose houses are not on the wheel anyway.
 */
export default function PersonBar({ person, dayOnly, addressOf, second }) {
  const own = isOwn(person.id)
  const born = !own && [
    knownDate(person.birth) + (person.time ? `, ${person.time}` : ''),
    person.place ? [person.place.name, person.place.country].filter(Boolean).join(', ') : 'place not known, so the day is counted in UTC',
  ].join(' · ')
  // From October 1582 on dates are shown in the new calendar, but many countries still used the old one.
  const oldStyle = !own && person.calendar === 'julian' && julianDateName(Date.parse(person.birth + 'T00:00:00Z'))
  const doubts = own ? [] : [
    person.other_births.length > 0 && t`Other dates are given as well: ${person.other_births.map(knownDate).join(', ')}.`,
    person.calendar === 'doubtful' && 'The source marks this day as one of the new calendar, which did not exist yet. It is read here as a day of the old one.',
  ].filter(Boolean)
  // The date on the wheel is then only one of several that have been proposed.
  const proposal = !own && person.proposed.find(date => date.id === person.id)
  const timeSource = !own && person.sources.find(source => source.for === 'time')
  return (
    <section aria-label="Whose chart it is" className="mt-5 px-1 flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg text-white">{person.name}</h2>
        <span className="text-[12px] text-slate-400">{own ? 'My chart, kept only in this browser' : [lifeYears(person), person.description || FIELDS[person.field]].filter(Boolean).join(' · ')}</span>
      </div>
      {!second && <a href="/people" className={'sm:ms-auto text-[11px] text-slate-300 ' + LINK}>All people</a>}
      <p className="w-full text-[12px] leading-relaxed text-slate-400">
        {proposal && <>
          <span className="text-slate-300">The date of birth is not known; {born} is a hypothesis.</span> {proposal.by}: {proposal.why}. Source: <Source source={proposal.source}/>.{' '}
          {person.proposed.length > 1 && <>Other proposed dates: {person.proposed.filter(date => date !== proposal).map((date, index) => <span key={date.id}>{index > 0 && ', '}<a href={addressOf(date.id)} title={date.by} className={LINK}>{knownDate(date.birth)}</a></span>)}.{' '}</>}
        </>}
        {born && !proposal && <>Born {born}{oldStyle && t` · ${oldStyle} in the old calendar, as the source has it`}. Source: <Source source={person.sources[0]}/>, CC0{timeSource && <>; time: <Source source={timeSource}/>, CC BY-SA 4.0</>}. </>}
        {doubts.map(doubt => <span key={doubt} className="text-slate-300">{doubt} </span>)}
        {dayOnly && <span className="text-slate-300">The time of birth is not known{second ? '' : ', so there are no Ascendant and houses'}. The planets stand as at midday; the Moon was somewhere on the pale arc, and its aspects are left out.</span>}
      </p>
    </section>
  )
}
