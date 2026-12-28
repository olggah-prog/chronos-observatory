import { dateName, dateOf, monthName, withYear, yearName } from './calendar'
import { language, t } from '../i18n'

export const FIELDS = {
  science: 'Science', philosophy: 'Philosophy', religion: 'Religion', politics: 'Rulers and politics', military: 'Military',
  exploration: 'Exploration', literature: 'Literature', art: 'Art', music: 'Music', stage: 'Film and theatre',
  sport: 'Sport', business: 'Business', other: 'Other',
}

const ROMAN = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
const roman = number => ROMAN.reduce(([text, left], [value, letters]) => [text + letters.repeat(Math.floor(left / value)), left % value], ['', number])[0]

// The number of a century or millennium as the language writes it: "14th", "XIV" or 14.
function ordinal(number) {
  if (language === 'en') return number + (number > 10 && number < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][number % 10] || 'th')
  if (language === 'fr') return roman(number) + (number === 1 ? 'er' : 'e')
  return ['ru', 'uk', 'es', 'it', 'pt', 'pl'].includes(language) ? roman(number) : number
}

// "0970s", "-001400c" and "-002000m" are a decade, a century and a millennium.
function roughDate(year, kind) {
  const count = Math.abs(year)
  if (kind === 's') return year < 0 ? t`${count}s BC` : t`${count}s`
  const number = ordinal(Math.ceil(count / (kind === 'c' ? 100 : 1000)))
  if (kind === 'c') return year < 0 ? t`${number} century BC` : t`${number} century`
  return year < 0 ? t`${number} millennium BC` : t`${number} millennium`
}

/**
 * The date of birth or death as far as it is known: "14 Mar 1879", "Apr 1564", "69 BC" or "14th century BC".
 * A whole date is ISO text in the Gregorian calendar; one without a day or month is as the source has it.
 */
export function knownDate(iso) {
  const [, about, kind] = iso.match(/^(-?\d+)([scm])$/) || []
  if (kind) return roughDate(+about, kind)
  const [, year, month, day] = iso.match(/^(-?\d+)(?:-(\d\d))?(?:-(\d\d))?$/)
  if (day) return dateName(Date.parse(iso + 'T00:00:00Z'))
  return month ? withYear(t(monthName(+month)), yearName(+year)) : yearName(+year)
}

const yearOf = iso => {
  if (/[scm]$/.test(iso)) return knownDate(iso)
  const [, year, , day] = iso.match(/^(-?\d+)(?:-(\d\d))?(?:-(\d\d))?$/)
  return yearName(day ? dateOf(Date.parse(iso + 'T00:00:00Z')).year : +year)
}

/** "1879 – 1955", "born 1961", or for whom no birth is known "died 270", "lived around 1100" or nothing. `life` is there where the years are not known. */
export function lifeYears({ birth, death, life, precision }) {
  if (life) return life
  if (precision === 'unknown') return death && t`died ${yearOf(death)}`
  if (precision === 'active') return t`lived around ${yearOf(birth)}`
  return death ? `${yearOf(birth)} – ${yearOf(death)}` : t`born ${yearOf(birth)}`
}

// `second` is the id of the other person of a synastry.
export const chartAddress = (id, transits, second) => '/cosmogram?' + new URLSearchParams({ person: id, ...(transits && { transits: transits === true || transits === 'transits' ? 1 : transits }), ...(second && { with: second }) })

// How far to each side of its place at midday a body can be when only the day is known, in degrees.
export const dayRange = body => Math.abs(body.birth_speed_deg_per_day ?? body.speed_deg_per_day) / 2

// Charts that the person has saved are kept only in this browser, and never sent anywhere but for
// the calculation of the moment. The "chronos." prefix is the one of all the other saved things.
const SAVED_KEY = 'chronos.savedCharts'
const OWN = 'own-'
export const isOwn = id => id.startsWith(OWN)

const isText = value => typeof value === 'string'

// A file can come from anywhere, so nothing in it is trusted to be there.
function isChart(chart) {
  return Boolean(chart) && isText(chart.id) && isOwn(chart.id) && isText(chart.name) && Boolean(chart.name.trim())
    && isText(chart.datetime) && !Number.isNaN(Date.parse(chart.datetime + ':00Z'))
    && /^[+-]\d\d:\d\d(:\d\d)?$/.test(chart.offset) && typeof chart.timeUnknown === 'boolean'
    && Number.isFinite(chart.lat) && Math.abs(chart.lat) <= 90 && Number.isFinite(chart.lon) && Math.abs(chart.lon) <= 180
    && isText(chart.place) && (chart.city === null || (isText(chart.city?.name) && isText(chart.city.timezone)
      && Number.isFinite(chart.city.latitude) && Number.isFinite(chart.city.longitude)))
}

export function loadCharts() {
  try {
    const charts = JSON.parse(localStorage.getItem(SAVED_KEY))
    return Array.isArray(charts) ? charts.filter(isChart) : []
  } catch {
    return []
  }
}

/** Says whether the browser allowed it. */
function store(charts) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(charts))
    return true
  } catch {
    return false
  }
}

/** Gives the saved chart, or null where the browser does not allow saving. */
export function saveChart(chart) {
  const saved = { ...chart, id: OWN + crypto.randomUUID() }
  return store([...loadCharts(), saved]) ? saved : null
}

export function deleteChart(id) {
  store(loadCharts().filter(chart => chart.id !== id))
}

export const chartsAsFile = charts => new Blob([JSON.stringify({ synchro_charts: charts }, null, 2)], { type: 'application/json' })

/** Adds the charts of a file to the saved ones. Gives their number, or throws where there are none. */
export async function addFromFile(file) {
  const found = JSON.parse(await file.text())?.synchro_charts
  const charts = Array.isArray(found) ? found.filter(isChart) : []
  if (!charts.length) throw new Error('No charts')
  const known = loadCharts()
  const added = charts.filter(chart => !known.some(item => item.id === chart.id))
  if (!store([...known, ...added])) throw new Error('Not saved')
  return added.length
}
