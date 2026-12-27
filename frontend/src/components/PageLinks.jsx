const LISTS = [
  { href: '/people', name: 'People', about: 'Charts of known people and your own' },
  { href: '/events', name: 'Events', about: 'Charts of moments of history' },
]

const COMETS = { href: '/comets', name: 'Comets', about: 'All comets, orbits and history' }

/** The way to the lists of charts. The page of comets is opened from the Comets menu; `withComets` is for when there is no chart and so no menu. */
export default function PageLinks({ withComets }) {
  return (
    <nav aria-label="Pages" className="flex items-center gap-x-4 sm:gap-x-3 pl-1.5 sm:pl-0 text-[11px] tracking-[0.12em] uppercase text-slate-100">
      {[...LISTS, ...(withComets ? [COMETS] : [])].map(({ href, name, about }) => <a key={href} href={href} title={about} className="py-1.5 hover:text-white hover:underline underline-offset-4">{name}</a>)}
    </nav>
  )
}
