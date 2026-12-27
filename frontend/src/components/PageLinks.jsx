import { openHere } from '../hooks/useHall'

const LISTS = [
  { href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { href: '/events', name: 'Events', about: 'Charts of moments of history' },
]

const COMETS = { href: '/comets', name: 'Comets', about: 'All comets, orbits and history' }
const HALL = { href: '/ancient-skies', name: 'Ancient skies', about: 'Old instruments of the world, set for the chart' }
const JYOTISH = { href: '/jyotish', name: 'Jyotish', about: 'The chart in the manner of India, with the periods of the planets' }

/**
 * The way to the other pages. The page of comets is opened from the Comets menu; `withComets` is for when there is no chart and so no menu.
 * `onOpenJyotish` opens the Indian chart over this page, and `onOpenHall` opens the hall of ancient skies over this page; without them there is no way there.
 */
export default function PageLinks({ withComets, onOpenHall, onOpenJyotish }) {
  const pages = [...(onOpenHall ? [{ ...HALL, onClick: openHere(onOpenHall) }] : []), ...(onOpenJyotish ? [{ ...JYOTISH, onClick: openHere(onOpenJyotish) }] : []), ...LISTS, ...(withComets ? [COMETS] : [])]
  return (
    <nav aria-label="Pages" className="flex items-center gap-x-4 sm:gap-x-3 ps-1.5 sm:ps-0 text-[11px] tracking-[0.12em] uppercase text-slate-100">
      {pages.map(({ href, name, about, onClick }) => <a key={href} href={href} title={about} onClick={onClick} className="py-1.5 whitespace-nowrap hover:text-white hover:underline underline-offset-4">{name}</a>)}
    </nav>
  )
}
