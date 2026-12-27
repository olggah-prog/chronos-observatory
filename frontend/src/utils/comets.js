import { brightComet } from './brightness'
import { signedArc } from './angles'
import { dateOf, dateName, dayName, monthName, withYear, yearName, YEAR_FIRST } from './calendar'
import { t } from '../i18n'

// On the wheel a comet is a body like the planets, with a name of its own kind so that the two are never mixed.
const COMET = 'comet:'
export const cometName = id => COMET + id
export const isComet = name => name.startsWith(COMET)
export const cometId = name => name.slice(COMET.length)
export const cometColor = brightness => brightComet(brightness)

/** Which way along the zodiac the tail points: 1 the way longitudes grow, -1 the other. It is always away from the Sun. */
export const tailSide = (comet, sun) => signedArc(comet.longitude - sun.longitude) < 0 ? -1 : 1

const returnOf = ({ id, perihelion_utc }) => `${id} ${perihelion_utc}`
const VISIT = 30 * 86400000

/**
 * The comets to be drawn at `instant`: bright ones for a year before and after they pass the Sun, if `bright` is on;
 * those the person has switched on; and the one `visited` by a link, an arrow or the list, { id, instant }, for a
 * month around the moment of the visit, because some were never bright. `off` has the returns, see returnOf(), that
 * the person has switched off: Halley switched off today still appears in 1986.
 */
export function shownComets(comets, { bright, chosen, off, visited }, instant) {
  const isVisited = id => id === visited?.id && Math.abs(instant - visited.instant) <= VISIT
  return comets.filter(comet => !off.includes(returnOf(comet))
    && ((bright && (comet.bright || comet.returning)) || chosen.includes(comet.id) || isVisited(comet.id)))
}

/** The choice after the comet is switched on, or off for this return. */
export function switchComet(choice, comet, on) {
  const chosen = choice.chosen.filter(id => id !== comet.id)
  const off = choice.off.filter(item => item !== returnOf(comet))
  return on
    ? { ...choice, chosen: [...chosen, comet.id], off }
    : { ...choice, chosen, off: [...off, returnOf(comet)] }
}

/** Why the comet cannot be seen with the naked eye now, or null if it can be. */
export function whyUnseen({ bright, magnitude }) {
  if (bright) return null
  if (magnitude === null) return 'Too far away to be seen now'
  return magnitude > 6 ? 'Too faint for the naked eye now' : 'Lost in the glare of the Sun now'
}

export const CATEGORIES = {
  periodic: 'Periodic',
  'long-period': 'Long-period',
  'non-periodic': 'Non-periodic',
  interstellar: 'Interstellar',
  historical: 'Historical, reconstructed orbit',
}

export const QUALITY = {
  measured: 'Orbit measured by astronomers at this return',
  linked: 'This return has no orbit of its own here; calculated from the nearest measured one',
  predicted: 'A prediction from the last measured return',
  reconstructed: 'Orbit reconstructed from old reports; places are approximate',
}

/** The date of an instant in UTC. */
export const utcDate = iso => dateName(Date.parse(iso))
export function shortDate(iso) {
  const { year, month } = dateOf(Date.parse(iso))
  return withYear(t(monthName(month)), yearName(year))
}

// Dates in the records are [year, month, day] of the Julian calendar, with 0 for 1 BC.
export function recordDate({ from, to, precision }) {
  const [a, b] = [from, to].map(([year, month, day]) => ({ year: yearName(year), month: monthName(month), day, date: day && dayName(month, day) }))
  if (precision !== 'day') {
    const span = a.year !== b.year ? t`${withYear(t(a.month), a.year)} to ${withYear(t(b.month), b.year)}`
      : a.month !== b.month ? t`${a.month} to ${b.month} ${a.year}` : withYear(t(a.month), a.year)
    return precision === 'season' ? t`About ${span}` : span
  }
  if (a.year !== b.year) return t`${withYear(a.date, a.year)} to ${withYear(b.date, b.year)}`
  if (a.month !== b.month) return t`${a.date} to ${b.date} ${a.year}`
  return a.day === b.day ? withYear(a.date, a.year) : t`${YEAR_FIRST ? a.date : a.day} to ${b.date} ${a.year}`
}

/** The address of the cosmogram at that instant, with this comet on the wheel. */
export const cosmogramAt = (iso, id) => '/cosmogram?' + new URLSearchParams({ t: iso, comet: id })
