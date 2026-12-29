import TABLES from '../data/planet_meetings.json'
import { JUPITER_SATURN } from './greatConjunctions'
import { makeCycle } from './pairCycle'

const cycleOf = (fast, slow, facts) => makeCycle(fast, slow, TABLES[`${fast}-${slow}`], facts)

/** The cycles of every two of the slow planets. `before` is enough for one way round the zodiac where that is not too long. */
export const PAIR_CYCLES = [
  JUPITER_SATURN,
  cycleOf('Jupiter', 'Uranus', { years: 14, before: 12 }),
  cycleOf('Jupiter', 'Neptune', { years: 13, before: 13 }),
  cycleOf('Jupiter', 'Pluto', { years: 12, before: 20 }),
  cycleOf('Saturn', 'Uranus', { years: 45, before: 12 }),
  cycleOf('Saturn', 'Neptune', { years: 36, before: 10 }),
  cycleOf('Saturn', 'Pluto', { years: 33, before: 14 }),
  cycleOf('Uranus', 'Neptune', { years: 171, before: 24 }),
  cycleOf('Uranus', 'Pluto', { years: 127, before: 12 }),
  cycleOf('Neptune', 'Pluto', { years: 495, before: 13, inward: true }),
]
