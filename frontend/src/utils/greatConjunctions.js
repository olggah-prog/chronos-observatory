import { meetings as TABLE } from '../data/great_conjunctions.json'
import { dateOf } from './calendar'
import { ZODIAC_META } from './planets'

// The meetings of Jupiter and Saturn from 4000 BC to 2999, made by tools/build_great_conjunctions.py. They come once in about 20 years, each
// about 117° back from the one before, so that three of them make almost a triangle. It turns slowly, and with it the element of the signs changes.

const MINUTE = 60000
export const ELEMENT_COLOR = { fire: '#e0714f', earth: '#9aad5a', air: '#c3cfdf', water: '#4f93d8' }
export const ELEMENTS = Object.keys(ELEMENT_COLOR)
export const PHASES = ['at', 'square', 'opposition', 'last']

export const signOf = longitude => ZODIAC_META[Math.floor(longitude / 30) % 12]

/** With three meetings in one year the middle one stands for them. All times are milliseconds. */
const MEETINGS = TABLE.map(meeting => {
  const middle = meeting.at.length >> 1
  return {
    ...meeting,
    ...Object.fromEntries(PHASES.map(phase => [phase, meeting[phase].map(minutes => minutes * MINUTE)])),
    time: meeting.at[middle] * MINUTE,
    place: { tropical: meeting.tropical[middle], sidereal: meeting.sidereal[middle] },
  }
})
export const meetings = MEETINGS
export const FIRST_TIME = MEETINGS[0].at[0]
export const LAST_TIME = MEETINGS.at(-1).at.at(-1)

/** The number of the meeting whose cycle goes on at `instant`. Before the first one of the table it is the first. */
export function meetingAt(instant) {
  let [low, high] = [0, MEETINGS.length - 1]
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (MEETINGS[middle].at[0] <= instant + MINUTE) low = middle
    else high = middle - 1
  }
  return low
}

/** Which phase of the cycle was the last to begin: a number in PHASES. */
export const phaseAt = (meeting, instant) => PHASES.reduce((last, phase, i) => meeting[phase][0] <= instant + MINUTE ? i : last, 0)

/**
 * The ages of the elements: [{ element, first, last }], numbers of meetings. An age begins with the first of two meetings one after the other
 * in signs of a new element, as the change of 1603, 1842 and 2020 in the tropical zodiac is usually counted. Single meetings before that do not count.
 */
function agesOf(zodiac) {
  const elements = MEETINGS.map(({ place }) => signOf(place[zodiac]).element)
  const ages = []
  elements.forEach((element, i) => {
    if (ages.at(-1)?.element !== element && element === elements[i + 1]) ages.push({ element, first: i })
  })
  ages[0].first = 0
  return ages.map((age, i) => ({ ...age, last: (ages[i + 1]?.first ?? MEETINGS.length) - 1 }))
}
export const AGES = { tropical: agesOf('tropical'), sidereal: agesOf('sidereal') }

export const yearOf = instant => dateOf(instant).year
