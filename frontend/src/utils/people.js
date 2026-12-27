import { dateName, dateOf, monthName, withYear, yearName } from './calendar'
import { t } from '../i18n'

export const FIELDS = {
  science: 'Science', philosophy: 'Philosophy', religion: 'Religion', politics: 'Rulers and politics', military: 'Military',
  exploration: 'Exploration', literature: 'Literature', art: 'Art', music: 'Music', stage: 'Film and theatre',
  sport: 'Sport', business: 'Business', other: 'Other',
}

/**
 * The date of birth or death as far as it is known: "14 Mar 1879", "Apr 1564" or "69 BC".
 * A whole date is ISO text in the Gregorian calendar; one without a day or month is as the source has it.
 */
export function knownDate(iso) {
  const [, year, month, day] = iso.match(/^(-?\d+)(?:-(\d\d))?(?:-(\d\d))?$/)
  if (day) return dateName(Date.parse(iso + 'T00:00:00Z'))
  return month ? withYear(t(monthName(+month)), yearName(+year)) : yearName(+year)
}

const yearOf = iso => {
  const [, year, , day] = iso.match(/^(-?\d+)(?:-(\d\d))?(?:-(\d\d))?$/)
  return yearName(day ? dateOf(Date.parse(iso + 'T00:00:00Z')).year : +year)
}

/** "1879 – 1955", or "born 1961". `life` is there where the years are not known. */
export const lifeYears = ({ birth, death, life }) => life ? life : death ? `${yearOf(birth)} – ${yearOf(death)}` : t`born ${yearOf(birth)}`

// `second` is the id of the other person of a synastry.
export const chartAddress = (id, transits, second) => '/cosmogram?' + new URLSearchParams({ person: id, ...(transits && { transits: 1 }), ...(second && { with: second }) })

// How far to each side of its place at midday a body can be when only the day is known, in degrees.
export const dayRange = body => Math.abs(body.speed_deg_per_day) / 2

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
