import { language, t } from '../i18n'

// The calendar that people read and type: Julian before 15 October 1582, Gregorian from then on.
// Everywhere else local times are milliseconds or ISO text, which are Gregorian at all times.
// Years are counted through zero: 1 is 1 AD, 0 is 1 BC, -1 is 2 BC.

const DAY = 86400000
const GREGORIAN_START = Date.parse('1582-10-15T00:00:00Z')
const JULIAN_EPOCH = Date.parse('0000-02-28T00:00:00Z') // 1 March of the year 0 in the Julian calendar
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Chinese and Japanese write the year before the month and the day.
export const YEAR_FIRST = language === 'zh' || language === 'ja'

export const FIRST_YEAR = -3999 // 4000 BC; the planet data of the server begin a little earlier
export const LAST_YEAR = 2999

const pad = (value, length = 2) => String(value).padStart(length, '0')

export const isJulian = local => local < GREGORIAN_START

// Days are counted from 1 March, so that the leap day comes last.
function julianMidnight(year, month, day) {
  const monthsPassed = (month + 9) % 12
  const marchYear = month < 3 ? year - 1 : year
  return JULIAN_EPOCH + (Math.floor(marchYear * 1461 / 4) + Math.floor((153 * monthsPassed + 2) / 5) + day - 1) * DAY
}

/** The date of a local time: { year, month (1 to 12), day }. */
export function dateOf(local) {
  if (!isJulian(local)) {
    const date = new Date(local)
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
  }
  return julianDateOf(local)
}

function julianDateOf(local) {
  const days = Math.floor((local - JULIAN_EPOCH) / DAY)
  const marchYear = Math.floor((4 * days + 3) / 1461)
  const dayOfYear = days - Math.floor(marchYear * 1461 / 4)
  const monthsPassed = Math.floor((5 * dayOfYear + 2) / 153)
  const month = (monthsPassed + 2) % 12 + 1
  return { year: month < 3 ? marchYear + 1 : marchYear, month, day: dayOfYear - Math.floor((153 * monthsPassed + 2) / 5) + 1 }
}

/** The local time of a midnight. `month` may be outside 1 to 12. */
export function midnightOf(year, month, day) {
  const months = year * 12 + month - 1
  year = Math.floor(months / 12)
  month = months - year * 12 + 1
  const julian = julianMidnight(year, month, day)
  if (isJulian(julian)) return julian
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  // The ten days that were left out in October 1582 are read as days of the old calendar.
  return isJulian(date.getTime()) ? julian : date.getTime()
}

export function isRealDate(year, month, day) {
  const date = dateOf(midnightOf(year, month, day))
  return date.year === year && date.month === month && date.day === day
}

/** The same day and time `count` months later, or the last day of a shorter month. */
export function addMonths(local, count) {
  const { year, month, day } = dateOf(local)
  const time = local - Math.floor(local / DAY) * DAY
  const last = dateOf(midnightOf(year, month + count + 1, 1) - DAY).day
  return midnightOf(year, month + count, Math.min(day, last)) + time
}

export const isoOf = local => new Date(local).toISOString().slice(0, -8) // to the minute
export const localOf = iso => Date.parse(iso + ':00Z')
export const clockOf = local => new Date(local).toISOString().slice(-13, -8)

/** "44 BC", "79 AD", "1990". */
export function yearName(year) {
  if (year < 1) return t`${1 - year} BC`
  return year < 1000 ? t`${year} AD` : String(year)
}

export const monthName = month => MONTHS[month - 1]

/** "15 Mar" */
export const dayName = (month, day) => t`${day} ${monthName(month)}`

/** "Mar 44 BC" or "15 Mar 44 BC", of two texts that are in the language already. */
export const withYear = (date, year) => YEAR_FIRST ? `${year}年${date}` : `${date} ${year}`

const wholeName = ({ year, month, day }) => t`${day} ${monthName(month)} ${yearName(year)}`

/** "15 Mar 44 BC" */
export function dateName(local) {
  return wholeName(dateOf(local))
}

/** The same date in the Julian calendar, for countries that kept it after 1582; null before, when all dates are in it. */
export function julianDateName(local) {
  if (isJulian(local)) return null
  return wholeName(julianDateOf(local))
}

/** As in the date boxes: { day, month, year, era, hour, minute }, all as text. */
export function partsOf(iso) {
  const local = localOf(iso)
  const { year, month, day } = dateOf(local)
  const [hour, minute] = clockOf(local).split(':')
  return { day: pad(day), month: pad(month), year: pad(year < 1 ? 1 - year : year, 4), era: year < 1 ? 'BC' : 'AD', hour, minute }
}

// How far back the turning of the Earth is known: the standard error of the clock time in hours,
// by P. Huber's formula as NASA uses it for old eclipses.
export function clockError(local) {
  const years = -500 - dateOf(local).year
  if (years <= 0) return 0
  return 365.25 * years * Math.sqrt(years * 0.058 / 3 * (1 + years / 2500)) / 1000 / 3600
}
