import { clockOf, dateName } from './calendar'
import { localTime } from './time'

/**
 * The solstice and equinox points of a chart, with the date and time of the nearest one by the given clock.
 * `today` says that the Sun gets there on the day of the chart.
 */
export function seasonPoints(data, clock) {
  if (!data?.season_points || !clock) return []
  const today = dateName(localTime(Date.parse(data.timestamp_utc), clock))
  return data.season_points.map(point => {
    const local = localTime(Date.parse(point.exact_utc), clock)
    const date = dateName(local)
    return { ...point, today: date === today, time: clockOf(local), date }
  })
}

export const isEquinox = ({ name }) => name.endsWith('equinox')
