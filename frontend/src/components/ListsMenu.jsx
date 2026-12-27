import Dropdown from './Dropdown'

const PAGES = [
  { href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { href: '/events', name: 'Events', about: 'Charts of moments of history' },
  { href: '/comets', name: 'Comets', about: 'All comets, orbits and history' },
]

/** The way to the other pages of the site. */
export default function ListsMenu() {
  return (
    <Dropdown id="list-panel" text="Lists" buttonLabel="Lists of people, events and comets" panelLabel="Lists" panelClass="w-72 max-w-full">
      <nav aria-label="Pages">
        {PAGES.map(({ href, name, about }) => (
          <a key={href} href={href} className="group block py-2">
            <span className="block text-[11px] tracking-[0.12em] uppercase text-slate-100 group-hover:underline underline-offset-2">{name}</span>
            <span className="block mt-0.5 text-[11px] text-slate-400 group-hover:text-slate-200">{about}</span>
          </a>
        ))}
      </nav>
    </Dropdown>
  )
}
