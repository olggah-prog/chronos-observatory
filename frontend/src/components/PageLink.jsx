/** A row of a menu that opens another page of the site. */
export default function PageLink({ href, name, about }) {
  return (
    <a href={href} className="group block py-2">
      <span className="block text-[11px] tracking-[0.12em] uppercase text-slate-100 group-hover:underline underline-offset-2">{name}</span>
      <span className="block mt-0.5 text-[11px] text-slate-400 group-hover:text-slate-200">{about}</span>
    </a>
  )
}
