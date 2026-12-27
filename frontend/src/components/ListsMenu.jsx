import Dropdown from './Dropdown'
import PageLink from './PageLink'

const LISTS = [
  { href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { href: '/events', name: 'Events', about: 'Charts of moments of history' },
]

const COMETS = { href: '/comets', name: 'Comets', about: 'All comets, orbits and history' }

/** The way to the lists of charts. The page of comets is opened from the Comets menu. */
export default function ListsMenu() {
  return (
    <Dropdown id="list-panel" text="Lists" buttonLabel="Lists of people and events" panelLabel="Lists" panelClass="w-72 max-w-full">
      <nav aria-label="Pages">
        {LISTS.map(page => <PageLink key={page.href} {...page}/>)}
      </nav>
    </Dropdown>
  )
}

/** All the other pages as plain links, for when there is no chart and so no row of menus. */
export function ListsLinks() {
  return (
    <nav aria-label="Pages" className="flex justify-center gap-6 pb-16 text-[11px] tracking-[0.12em] uppercase text-slate-300">
      {[...LISTS, COMETS].map(({ href, name, about }) => <a key={href} href={href} title={about} className="underline underline-offset-4 hover:text-slate-100">{name}</a>)}
    </nav>
  )
}
