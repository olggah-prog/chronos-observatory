import { openHere } from '../hooks/useHall'
import { useSheet } from './Sheet'

export const PAGES = [
  { id: 'people', href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { id: 'events', href: '/events', name: 'Events', about: 'Charts of moments of history' },
  { id: 'cycles', href: '/cycles', name: 'Cycles', about: 'The cycles of Jupiter, Saturn, Uranus, Neptune and Pluto, and the figure of each planet' },
  { id: 'hall', href: '/ancient-skies', name: 'Ancient skies', about: 'Old instruments of the world, set for the chart' },
  { id: 'poles', href: '/pole-stars', name: 'Pole stars', about: 'The pole stars of all ages, Sirius and Egypt' },
  { id: 'jyotish', href: '/jyotish', name: 'Jyotish', about: 'The chart in the manner of India, with the periods of the planets' },
  { id: 'comets', href: '/comets', name: 'Comets', about: 'All comets, orbits and history' },
]

/**
 * The way to the other pages. `open` has a function for each that opens over or beside this page, by its id; false leaves that one out, and without one it is a plain link.
 * `beside` is the id of the one that is open in the small window. The page of comets is opened from the Comets menu; it is only here when there is no chart and so no menu.
 * `only` is a list of ids, for a row with something else between the links (on a phone they have a line of their own); `label` tells such parts of it apart.
 * In a sheet on a phone each has a row of its own, with a line about it.
 */
export default function PageLinks({ open, beside, only, label = 'Pages' }) {
  const sheet = useSheet()
  if (sheet) return (
    <nav aria-label={label} className="sheet-list">
      {PAGES.filter(({ id }) => open[id] !== false).map(({ id, href, name, about }) => (
        <a key={id} href={href} onClick={open[id] && openHere(() => { sheet.close(); open[id]() })} className="block py-2.5">
          <span className="block text-[12px] tracking-[0.12em] uppercase text-slate-100">{name}</span>
          <span className="block mt-0.5 text-[11px] leading-snug text-slate-400">{about}</span>
        </a>
      ))}
    </nav>
  )
  return (
    <nav aria-label={label} className={'divided flex flex-wrap items-center gap-x-4 sm:gap-x-5 ps-1.5 lg:ps-0 max-lg:overflow-hidden text-[11px] tracking-[0.12em] uppercase text-slate-100 ' + (only ? 'max-sm:w-full' : '')}>
      {PAGES.filter(({ id }) => open[id] !== false && (!only || only.includes(id))).map(({ id, href, name, about }) => (
        <a key={id} href={href} title={about} aria-current={beside === id || undefined} onClick={open[id] && openHere(open[id])}
          className="py-1.5 whitespace-nowrap hover:text-white hover:underline aria-[current]:text-white aria-[current]:underline underline-offset-4">{name}</a>
      ))}
    </nav>
  )
}
