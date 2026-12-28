import { t } from '../i18n'
import { dateOf, isJulian } from './calendar'
import { instantOf } from './time'

const DAY = 86400000

export const FIRST_YEAR = 1706 // of the oldest measurements; the oldest calculation is from 1806

/** The local day of a moment: { day: '1961-04-12', start, end } with instants in milliseconds, or null for times without any records. */
export function weatherDay(local, clock) {
  if (isJulian(local) || dateOf(local).year < FIRST_YEAR) return null
  const midnight = Math.floor(local / DAY) * DAY
  return { day: new Date(midnight).toISOString().slice(0, 10), start: instantOf(midnight, clock), end: instantOf(midnight + DAY, clock) }
}

const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export const windName = degrees => t(`${WINDS[Math.round(degrees / 45) % 8]}@wind`)

// In a text written from right to left the minus would go to the other side of its number without this unseen mark.
const MINUS = (document.documentElement.dir === 'rtl' ? '\u200e' : '') + '−'

/** "−4.2" with a true minus */
export const signed = (value, digits = 1) => {
  const text = value.toFixed(digits)
  return Number(text) < 0 ? MINUS + text.slice(1) : text.replace('-', '')
}
export const degrees = (value, digits = 0) => signed(value, digits) + '°'
export const span = (low, high, digits = 0) => low.toFixed(digits) === high.toFixed(digits) ? degrees(low, digits) : `${degrees(low, digits)} … ${degrees(high, digits)}`

// mm in a day: models have a little drizzle on most cloudy days, and the mean of 80 calculations has it on nearly all days (compared with old stations)
const DRY = { ERA5: 0.3, ECMWF: 0.3, '20CR': 2.5 }

const skyOf = cloud => cloud < 20 ? { icon: 'clear', words: 'Clear' } : cloud < 60 ? { icon: 'partly', words: 'Partly cloudy' } : cloud < 90 ? { icon: 'cloudy', words: 'Mostly cloudy' } : { icon: 'cloudy', words: 'Overcast' }

/** What the sky was like: { icon, words }, from the calculation, or from what a station saw and measured. */
export function kindOfDay({ calculated, measured = [] }) {
  if (calculated) {
    const { precipitation, snowfall, cloud } = calculated.day
    if (precipitation >= DRY[calculated.source]) {
      const snowy = snowfall / precipitation
      const size = precipitation < 2.5 ? 0 : precipitation < 10 ? 1 : 2
      if (snowy > 0.7) return { icon: 'snow', words: ['Light snow', 'Snow', 'Heavy snow'][size] }
      if (snowy > 0.25) return { icon: 'sleet', words: 'Rain and snow' }
      return { icon: 'rain', words: ['Light rain', 'Rain', 'Heavy rain'][size] }
    }
    // Some of the 80 calculations have rain or snow, and others have none.
    if (calculated.source === '20CR' && precipitation >= 1) return { icon: 'cloudy', words: snowfall / precipitation > 0.5 ? 'Cloudy, perhaps a little snow' : 'Cloudy, perhaps a little rain' }
    if (cloud === null) return { icon: null, words: '' }
    return skyOf(cloud)
  }
  const seen = measured.flatMap(station => station.seen || [])
  const wet = measured.find(station => station.precipitation !== undefined)
  if (measured.some(station => station.new_snow_cm > 0)) return { icon: 'snow', words: 'Snow' }
  if (wet?.precipitation > 0) return seen.includes('snow') ? { icon: 'snow', words: 'Snow' } : { icon: 'rain', words: 'Rain or snow' }
  if (!wet && seen.includes('snow')) return { icon: 'snow', words: 'Snow' }
  if (!wet && (seen.includes('rain') || seen.includes('drizzle'))) return { icon: 'rain', words: 'Rain' }
  if (seen.includes('fog')) return { icon: 'fog', words: 'Fog' }
  const cloud = measured.find(station => station.cloud !== undefined)?.cloud
  if (cloud !== undefined && !wet?.trace) return skyOf(cloud)
  return wet && !wet.trace ? { icon: null, words: 'No rain or snow' } : { icon: null, words: '' }
}

/** The lowest and the highest temperature: { low, high }, or null. Measured numbers only where nothing is calculated, as the station can be far away. */
export function temperatures({ calculated, measured = [] }) {
  if (calculated) return calculated.day
  const station = measured[0]
  if (station?.readings) return { low: Math.min(...station.readings), high: Math.max(...station.readings) }
  if (!station || (station.high ?? station.low ?? station.mean) === undefined) return null
  return { low: station.low ?? station.mean ?? station.high, high: station.high ?? station.mean ?? station.low }
}

/** The step of the calculation that is nearest to a moment in milliseconds. */
export function hourNear(calculated, instant) {
  const away = hour => Math.abs(hour.utc * 1000 - instant)
  return calculated.hours.reduce((best, hour) => away(hour) < away(best) ? hour : best)
}

export const MM_OF_MERCURY = 0.750062
