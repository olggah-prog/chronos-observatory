import { meetings as TABLE } from '../data/great_conjunctions.json'
import { makeCycle, signOf } from './pairCycle'

// The meetings of Jupiter and Saturn come once in about 20 years, each about 117° back from the one before, so that three of
// them make almost a triangle. It turns slowly, and with it the element of the signs changes.
const cycle = makeCycle('Jupiter', 'Saturn', TABLE, { years: 20, before: 12 })

/**
 * The ages of the elements: [{ element, first, last }], numbers of meetings. An age begins with the first of two meetings one after the other
 * in signs of a new element, as the change of 1603, 1842 and 2020 in the tropical zodiac is usually counted. Single meetings before that do not count.
 */
function agesOf(zodiac) {
  const { meetings } = cycle
  const elements = meetings.map(({ place }) => signOf(place[zodiac]).element)
  const ages = []
  elements.forEach((element, i) => {
    if (ages.at(-1)?.element !== element && element === elements[i + 1]) ages.push({ element, first: i })
  })
  ages[0].first = 0
  return ages.map((age, i) => ({ ...age, last: (ages[i + 1]?.first ?? meetings.length) - 1 }))
}

export const JUPITER_SATURN = { ...cycle, ages: { tropical: agesOf('tropical'), sidereal: agesOf('sidereal') } }
