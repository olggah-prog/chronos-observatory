const LINK = 'underline underline-offset-2 hover:text-slate-200'

function Out({ href, children }) {
  return <a href={href} target="_blank" rel="noreferrer" className={LINK}>{children}</a>
}

/** Whose the stars and the lines of the constellations are. Their licence asks for it wherever sky_figures.json is drawn large. */
export default function SkySources() {
  return (
    <span className="flex flex-wrap justify-center gap-x-2.5 text-[10px] text-slate-400">
      <span>Stars: <Out href="https://www.astronexus.com/projects/hyg">HYG</Out></span>
      <span>Constellation lines: <Out href="https://github.com/Stellarium/stellarium/tree/master/skycultures/modern">Stellarium</Out></span>
      <Out href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Out>
    </span>
  )
}
