import { t } from '../i18n'

// Life periods, see periods.py: a slow planet in aspect to a planet or angle of the birth chart, from the first day within the orb to the last.
export const SMOOTH = ['trine', 'sextile'] // shown only when they are asked for

export const startOf = period => Date.parse(period.visits[0][0])
export const endOf = period => Date.parse(period.visits.at(-1)[1])
export const periodKey = period => [period.body, period.aspect, period.point, period.visits[0][0]].join()

/** The moments that a period has besides its beginning and end: { at, name }. A planet that turns back passes the same place more than once. */
export function peaksOf({ passes, nearest, from_birth: fromBirth }) {
  if (nearest) return [{ at: Date.parse(nearest.utc), name: t`Nearest, ${nearest.orb.toFixed(1)}° away` }]
  if (passes.length === 1) return [{ at: Date.parse(passes[0]), name: fromBirth ? t('Exact for the last time') : t('Exact@period') }]
  return passes.map((utc, i) => ({
    at: Date.parse(utc),
    name: i === passes.length - 1 ? t('Exact for the last time') : i === 0 && !fromBirth ? t('Exact for the first time')
      : (passes.length - i) % 2 ? t('Exact again, moving forward') : t('Exact again, moving back'),
  }))
}

/** The one that tells most about the moment: among those that last at `instant`, the one that is exact soonest before or after it. */
export function mainPeriod(periods, instant) {
  const away = period => Math.min(...peaksOf(period).map(({ at }) => Math.abs(at - instant)))
  return periods.filter(period => startOf(period) <= instant && endOf(period) >= instant).sort((a, b) => away(a) - away(b))[0]
}

// Of a planet with its own place at the birth. Everybody has these at about the same age. The ages are checked in tests/test_periods.py.
const OWN = {
  Saturn: {
    conjunction: 'The Saturn return: a whole round, at about 29, 58 and 88. Tradition sees in it a time to grow up and to take stock.',
    opposition: 'Half of Saturn’s round, at about 14, 44 and 73. Tradition sees in it a time when what has been built is put to the test.',
    square: 'A quarter of Saturn’s round. Together with the half and the return, such a turn comes about every seven years.',
  },
  Uranus: {
    conjunction: 'The Uranus return: a whole round, at about 84.',
    opposition: 'Half of Uranus’ round, between 38 and 45. Tradition calls it the turn of the middle of life.',
    square: 'A quarter of Uranus’ round, at about 20 and again at about 62.',
  },
  Neptune: {
    opposition: 'Half of Neptune’s round, at about 81.',
    square: 'A quarter of Neptune’s round, at about 40. It often comes close to the half of Uranus’ round.',
  },
  Pluto: {
    opposition: 'Half of Pluto’s round. Few people live to see it.',
    square: 'A quarter of Pluto’s round. Pluto moves unevenly: for those born around 1970 it comes at about 35, for those born in 1900 only after 60.',
  },
}
export const ownNote = ({ body, point, aspect }) => body === point ? OWN[body][aspect] : undefined
