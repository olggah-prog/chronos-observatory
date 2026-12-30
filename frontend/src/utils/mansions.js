import { DECAN_RING } from './faces'
import { mansionKey } from './highlight'

export const NO_MANSIONS = { egyptian: false, chinese: false, indian: false, unequal: false }

// The four beasts of the Chinese sky have seven mansions each.
const PALACES = ['Azure Dragon of the East', 'Black Tortoise of the North', 'White Tiger of the West', 'Vermilion Bird of the South']
export const palaceOf = ({ number }) => PALACES[Math.floor((number - 1) / 7)]

const norm = angle => ((angle % 360) + 360) % 360

/**
 * The rings of lunar mansions, and of the Egyptian decans, to be drawn, from the outside in: { culture, parts }. Each part has `longitude`, where it
 * begins, and `span`, both along the ecliptic, and `starAt`, the longitude of its star. `mansions` are those of the chart,
 * and `choice` is { egyptian, chinese, indian, unequal }; `unequal` is for the nakshatras of Garga instead of the equal ones.
 */
export function shownMansions(mansions, choice) {
  if (!mansions) return []
  const ring = (culture, items, startOf, starOf) => ({
    culture,
    parts: items.map((item, i) => ({
      ...item, key: mansionKey(culture, item.number), culture, longitude: startOf(item),
      span: norm(startOf(items[(i + 1) % items.length]) - startOf(item)), starAt: starOf(item),
    })),
  })
  return [
    choice.egyptian && DECAN_RING,
    choice.chinese && ring('chinese', mansions.chinese, item => item.longitude, item => item.longitude),
    choice.indian && ring('indian', mansions.indian, item => choice.unequal ? item.unequal : item.equal, item => item.star_longitude),
  ].filter(Boolean)
}

/** The part of a ring that a longitude falls into. */
export function partAt({ parts }, longitude) {
  return parts.filter(({ span }) => span).reduce((best, part) => norm(longitude - part.longitude) < norm(longitude - best.longitude) ? part : best)
}

/** The part in which a planet stands. The Chinese ones are counted along the equator, which the server does in `places`. */
export function partOfPlanet(ring, planet, places) {
  if (ring.culture !== 'chinese') return partAt(ring, planet.longitude)
  return ring.parts.find(({ number }) => number === places[planet.name]?.number)
}

export const mansionTitle = part => part.culture === 'chinese' ? `${part.pinyin} ${part.chinese}` : part.name
