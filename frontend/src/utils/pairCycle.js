import { FIRST_YEAR, LAST_YEAR, midnightOf } from './calendar'
import { ZODIAC_META } from './planets'

// The cycle that two slow planets have together, from one conjunction to the next. The meetings are made by tools/build_planet_meetings.py.

const MINUTE = 60000
export const ELEMENT_COLOR = { fire: '#e0714f', earth: '#9aad5a', air: '#c3cfdf', water: '#4f93d8' }
export const ELEMENTS = Object.keys(ELEMENT_COLOR)
export const PHASES = ['at', 'square', 'opposition', 'last']
export const FIRST_TIME = midnightOf(FIRST_YEAR, 1, 1)
export const LAST_TIME = midnightOf(LAST_YEAR, 12, 31)

export const signOf = longitude => ZODIAC_META[Math.floor(longitude / 30) % 12]

/**
 * The cycle of the planet `fast` and the slower one, `slow`. `table` is a list from the file of meetings, `years` how long the cycle is, and `before` how
 * many meetings back the lines of the figure are drawn. Where all are in one place of the zodiac, `inward` puts each earlier one nearer to the middle. With three meetings in one cycle the middle one stands for them. All times are milliseconds.
 */
export function makeCycle(fast, slow, table, { years, before, inward }) {
  const meetings = table.map(meeting => {
    const middle = meeting.at.length >> 1
    return {
      ...meeting,
      ...Object.fromEntries(PHASES.map(phase => [phase, meeting[phase].map(minutes => minutes * MINUTE)])),
      time: meeting.at[middle] * MINUTE,
      place: { tropical: meeting.tropical[middle], sidereal: meeting.sidereal[middle] },
    }
  })
  return { id: `${fast}-${slow}`, fast, slow, years, before, inward, meetings }
}

/** The number of the meeting whose cycle goes on at `instant`. Before the first one of the table it is the first. */
export function meetingAt({ meetings }, instant) {
  let [low, high] = [0, meetings.length - 1]
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (meetings[middle].at[0] <= instant + MINUTE) low = middle
    else high = middle - 1
  }
  return low
}

/** Which phase of the cycle was the last to begin: a number in PHASES, or -1 before the first meeting of the table. */
export const phaseAt = (meeting, instant) => PHASES.reduce((last, phase, i) => meeting[phase][0] <= instant + MINUTE ? i : last, -1)
