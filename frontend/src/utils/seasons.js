import { clockAt } from './time'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * The solstice and equinox points of a chart, with the date and time of the nearest one by the given clock.
 * `today` says that the Sun gets there on the day of the chart.
 */
export function seasonPoints(data, clock) {
  if (!data?.season_points || !clock) return []
  const today = clockAt(Date.parse(data.timestamp_utc), clock).datetime.slice(0, 10)
  return data.season_points.map(point => {
    if (!point.exact_utc) return { ...point, today: false }
    const [day, time] = clockAt(Date.parse(point.exact_utc), clock).datetime.split('T')
    const [year, month, date] = day.split('-').map(Number)
    return { ...point, today: day === today, time: time.slice(0, 5), date: `${date} ${MONTHS[month - 1]} ${year}` }
  })
}

export const isEquinox = ({ name }) => name.endsWith('equinox')
