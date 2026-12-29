import { useState } from 'react'
import PageHeader from './components/PageHeader'
import { GROUP_ROWS, eventAddress, eventDate, eventPlace, eventTime, eventsOf, isNature } from './utils/history'
import { t } from './i18n'

const chip = on => 'px-3 py-1 rounded-full border text-[11px] ' + (on ? 'border-slate-300/60 bg-slate-300/20 text-slate-100' : 'border-white/10 text-slate-400 hover:text-slate-200')

export default function EventsPage() {
  const [group, setGroup] = useState('')
  return (
    <main className="min-h-screen pb-[env(safe-area-inset-bottom)] text-slate-100" style={{ background: 'radial-gradient(ellipse at 50% 30%, #101b29 0%, #070e18 54%, #03070d 100%)' }}>
      <PageHeader title="EVENTS" note="The sky over moments of history"/>
      <section aria-label="Events" className="max-w-4xl mx-auto px-5 py-6">
        <div role="group" aria-label="Kind of event" className="space-y-2">
          {GROUP_ROWS.map((row, i) => (
            <div key={i} className="chips flex flex-wrap gap-1.5">
              {row.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={group === value} onClick={() => setGroup(value)} className={chip(group === value)}>{label}</button>
              ))}
            </div>
          ))}
        </div>
        {isNature(group) && <p className="mt-4 text-[11px] leading-relaxed text-slate-400">The charts show how the sky stood at these moments. This is no proof that the planets cause them. The list is a choice, not all that happened.{group === 'climate' && ' El Niño and La Niña are listed since 1950, when the water was at least 1.5 °C warmer or colder than usual.'}</p>}
        <ul className="mt-3">
          {eventsOf(group).map(event => (
            <li key={event.id} className="border-b border-white/[0.06]">
              <a href={eventAddress(event.id)} title={t`Chart of the moment: ${event.title}`} className="py-2.5 grid sm:grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 hover:bg-white/[0.04]">
                <span className="text-[12px] leading-[21px] text-slate-400">{eventDate(event)}<span className="sm:block text-[11px] text-slate-500">{!event.months && <span className="sm:hidden"> · </span>}{eventTime(event) || (event.months ? '' : 'time not known')}</span></span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-slate-100">{event.title}</span>
                  <span className="block text-[11px] leading-relaxed text-slate-400">{eventPlace(event)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">Times are those of the clocks at the place, unless the event says otherwise. The source of each time stands with its chart.</p>
      </section>
    </main>
  )
}
