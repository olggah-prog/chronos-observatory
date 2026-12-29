import { openHere } from '../hooks/useHall'

const PAGES = [
  { id: 'cycles', href: '/cycles', name: 'Cycles', about: 'The cycles of Jupiter, Saturn, Uranus, Neptune and Pluto, and the figure of each planet' },
  { id: 'hall', href: '/ancient-skies', name: 'Ancient skies', about: 'Old instruments of the world, set for the chart' },
  { id: 'poles', href: '/pole-stars', name: 'Pole stars', about: 'The pole stars of all ages, Sirius and Egypt' },
  { id: 'jyotish', href: '/jyotish', name: 'Jyotish', about: 'The chart in the manner of India, with the periods of the planets' },
  { id: 'people', href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { id: 'events', href: '/events', name: 'Events', about: 'Charts of moments of history' },
  { id: 'comets', href: '/comets', name: 'Comets', about: 'All comets, orbits and history' },
]

/**
 * The way to the other pages. `open` has a function for each that opens over or beside this page, by its id; false leaves that one out, and without one it is a plain link.
 * `beside` is the id of the one that is open in the small window. The page of comets is opened from the Comets menu; it is only here when there is no chart and so no menu.
 */
export default function PageLinks({ open, beside }) {
  return (
    <nav aria-label="Pages" className="divided flex flex-wrap items-center gap-x-4 sm:gap-x-5 ps-1.5 lg:ps-0 max-lg:overflow-hidden text-[11px] tracking-[0.12em] uppercase text-slate-100">
      {PAGES.filter(({ id }) => open[id] !== false).map(({ id, href, name, about }) => (
        <a key={id} href={href} title={about} aria-current={beside === id || undefined} onClick={open[id] && openHere(open[id])}
          className="py-1.5 whitespace-nowrap hover:text-white hover:underline aria-[current]:text-white aria-[current]:underline underline-offset-4">{name}</a>
      ))}
    </nav>
  )
}
