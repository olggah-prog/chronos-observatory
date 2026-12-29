import { FIRST_YEAR, LAST_YEAR, addMonths, dateOf, isoOf, midnightOf } from './calendar'

// Moments are kept as milliseconds of UTC. A place has either an IANA time zone or a fixed
// UTC offset; `local` is what its clock shows, written as if that were UTC.

const MINUTE = 60000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const FIRST_MONDAY = 4 * DAY // 5 January 1970

const pad = (value, length = 2) => String(value).padStart(length, '0')

// Moments the calculation server can answer for, with room for any time zone.
const EARLIEST = midnightOf(FIRST_YEAR, 1, 3)
export const LATEST = midnightOf(LAST_YEAR, 12, 29)

// Long before the first time zones every place kept its own mean time. Browsers are asked for it
// at this moment, because not all of them are right about much earlier ones.
const BEFORE_TIME_ZONES = Date.parse('1700-01-01T00:00:00Z')

function parseOffset(offset) {
  const [hours, minutes, seconds = 0] = offset.slice(1).split(':').map(Number)
  return (offset[0] === '-' ? -1 : 1) * (hours * HOUR + minutes * MINUTE + seconds * 1000)
}

function formatOffset(ms) {
  const seconds = Math.round(Math.abs(ms) / 1000)
  const rest = seconds % 60
  return `${ms < 0 ? '-' : '+'}${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}${rest ? ':' + pad(rest) : ''}`
}

const formatters = new Map()

function formatter(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }))
  }
  return formatters.get(timeZone)
}

export function localTime(instant, { timeZone, offset }) {
  if (offset) return instant + parseOffset(offset)
  if (instant < BEFORE_TIME_ZONES) return instant + localTime(BEFORE_TIME_ZONES, { timeZone }) - BEFORE_TIME_ZONES
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(instant).map(part => [part.type, part.value]))
  return Date.parse(`${pad(parts.year, 4)}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`)
}

/** The opposite of localTime(). */
export function instantOf(local, place) {
  // The first guess can be on the other side of a clock change; the second one is right.
  const guess = local - (localTime(local, place) - local)
  return local - (localTime(guess, place) - guess)
}

export const midnightBefore = local => Math.floor(local / DAY) * DAY

/** The instants at which a year begins and ends in the place. */
export function yearSpan(year, place) {
  return { start: instantOf(midnightOf(year, 1, 1), place), end: instantOf(midnightOf(year + 1, 1, 1), place) }
}

// What a clock in the place shows, as the date field and the server write it.
export function clockAt(instant, place) {
  const whole = Math.floor(instant / 1000) * 1000
  const local = localTime(whole, place)
  return { datetime: isoOf(local), offset: formatOffset(local - whole) }
}

// `count` steps away. Days, weeks, months and years keep the time on the clock, also over a clock change.
export function moveTime(instant, unit, count, place) {
  if (!count) return instant
  if (unit === 'minute') return instant + count * MINUTE
  if (unit === 'hour') return instant + count * HOUR
  const local = localTime(instant, place)
  if (unit === 'day' || unit === 'week') return instantOf(local + count * (unit === 'week' ? WEEK : DAY), place)
  return instantOf(addMonths(local, unit === 'year' ? count * 12 : count), place)
}

export const inRange = instant => instant >= EARLIEST && instant <= LATEST

// Where a local time is on a ruler of whole units: the start of its unit, and the part of the unit that has passed.
export function unitStart(local, unit) {
  if (unit === 'week') {
    const start = Math.floor((local - FIRST_MONDAY) / WEEK) * WEEK + FIRST_MONDAY
    return { start, passed: (local - start) / WEEK }
  }
  if (unit === 'minute' || unit === 'hour' || unit === 'day') {
    const length = { minute: MINUTE, hour: HOUR, day: DAY }[unit]
    const start = Math.floor(local / length) * length
    return { start, passed: (local - start) / length }
  }
  const { year, month } = dateOf(local)
  const start = midnightOf(year, unit === 'year' ? 1 : month, 1)
  return { start, passed: (local - start) / (addUnits(start, unit, 1) - start) }
}

export function addUnits(start, unit, count) {
  if (unit === 'month' || unit === 'year') return addMonths(start, unit === 'year' ? count * 12 : count)
  return start + count * { minute: MINUTE, hour: HOUR, day: DAY, week: WEEK }[unit]
}
