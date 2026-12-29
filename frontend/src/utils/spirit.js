import TABLES from '../data/slow_aspects.json'
import TIMES from '../data/times.json'
import { dateOf } from './calendar'
import { eventsOf } from './history'

// The spirit of the times: which great aspects the slow planets had with each other, and what happened then. The table is made by
// tools/build_slow_aspects.py; ASPECTS and ORBS are those of the tool, in its order.

const DAY = 86400000
const ASPECTS = ['conjunction', 'opposition', 'trine', 'sextile', 'square']
export const ORBS = { conjunction: 15, opposition: 15, trine: 10, sextile: 6, square: 10 }

const yearAt = instant => dateOf(instant).year

/** [{ id, fast, slow, aspects: [{ id, fast, slow, type, first, last, exact }] }], the slowest pair first. `first` and `last` are years, `exact` milliseconds. */
export const PAIRS = Object.entries(TABLES).reverse().map(([id, rows]) => {
  const [fast, slow] = id.split('-')
  const aspects = rows.map(([number, start, length, ...exact]) => ({
    id: `${id} ${start} ${number}`, fast, slow, type: ASPECTS[number],
    first: yearAt(start * DAY), last: yearAt((start + length) * DAY),
    from: start * DAY, to: (start + length) * DAY, exact: exact.map(days => (start + days) * DAY),
  }))
  return { id, fast, slow, aspects }
})

/** The aspects of a pair that touch the years from `first` to `last`. */
export const aspectsIn = ({ aspects }, first, last) => aspects.filter(aspect => aspect.first <= last && aspect.last >= first)

// Events of people from the page of events, which have a moment, and wider movements, which have only their years.
const HAPPENED = [
  ...['war', 'politics', 'space', 'discovery', 'disaster'].flatMap(eventsOf).map(event => {
    const instant = Date.parse(`${event.local}:00${event.offset}`)
    return { title: event.title, year: yearAt(Date.parse(event.local + ':00Z')), instant }
  }),
  ...TIMES,
].map(event => ({ ...event, last: event.last ?? event.year })).sort((a, b) => a.year - b.year || (a.instant ?? 0) - (b.instant ?? 0))

/** What began, or was going on, while an aspect lasted. */
export const happenedIn = ({ from, to, first, last }) => HAPPENED.filter(event => event.instant ? event.instant >= from && event.instant <= to : event.year <= last && event.last >= first)
