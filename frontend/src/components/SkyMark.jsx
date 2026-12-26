import { brightPlanet } from '../utils/brightness'
import { PLANET_META } from '../utils/planets'
import AstroGlyph from './AstroGlyph'
import { StarSample } from './StarDot'

/** The symbol of a planet or the dot of a star in a row of a list. `stars` are those of the chart. */
export default function SkyMark({ name, stars, brightness }) {
  const star = stars.find(item => item.name === name)
  return (
    <span className="w-5 h-5 shrink-0 flex items-center justify-center">
      {star ? <StarSample star={star} brightness={brightness} className="w-3.5 h-3.5"/>
        : <AstroGlyph name={name} size={18} color={brightPlanet(name, PLANET_META[name].color, brightness)}/>}
    </span>
  )
}
