import { aspectKey, seasonKey, signKey, starKey } from './highlight'
import { cometId, isComet } from './comets'
import { movingAngle } from './directions'
import { dayRange } from './people'
import { ZODIAC_META } from './planets'
import { isNatal, natalName, plainName } from './transits'
import { t } from '../i18n'

/**
 * What a key of the wheel (see highlight.js) stands for in the chart on the screen: { kind, ... }, or null if
 * it is not there, such as a planet that is switched off. `name` is there for what can have aspects.
 * `points` are the calculated ones on the wheel; with transits they are those of the birth chart.
 * `mansionRings` are from shownMansions().
 * An aspect that has passed as time moved is still given, without `aspect`.
 */
export function findSelected(key, { mansionRings = [], comets = [], points = [], planets, natalPlanets, angles, stars, seasons, aspects }) {
  const [kind, ...rest] = key.split(':')
  const name = rest.join(':') // birth planets have a colon in their names
  if (kind === 'body' && isComet(name)) {
    const comet = comets.find(item => item.id === cometId(name))
    return comet ? { kind: 'comet', comet } : null
  }
  if (kind === 'body') {
    const point = points.find(item => item.name === plainName(name))
    if (point) return { kind: 'point', name, point }
    const list = isNatal(name) ? natalPlanets : planets
    const body = list.find(planet => planet.name === plainName(name))
    if (body && movingAngle(name)) return { kind: 'angle', name, longitude: body.longitude }
    if (body) return { kind, name, body, natal: isNatal(name) }
    const longitude = angles?.[name.toLowerCase()]
    return longitude === undefined ? null : { kind: 'angle', name, longitude }
  }
  if (kind === 'sign') return { kind, sign: ZODIAC_META.find(sign => signKey(sign.name) === key) }
  if (kind === 'star') {
    const star = stars.find(item => starKey(item.name) === key)
    return star ? { kind, star } : null
  }
  if (kind === 'season') {
    const season = seasons.find(item => seasonKey(item.name) === key)
    return season ? { kind, season } : null
  }
  if (kind === 'mansion') {
    const part = mansionRings.flatMap(ring => ring.parts).find(item => item.key === key)
    return part ? { kind, part } : null
  }
  if (kind === 'aspect') {
    const [type, planet1, ...second] = rest
    const known = [...planets.map(item => item.name), ...natalPlanets.map(item => natalName(item.name)), ...points.flatMap(item => [item.name, natalName(item.name)]), ...Object.keys(angles || {}).map(item => item.toUpperCase())]
    const planet2 = second.join(':')
    if (![planet1, planet2].every(item => known.includes(item))) return null
    return { kind, type, planet1, planet2, aspect: aspects.find(item => aspectKey(item) === key) }
  }
  return null
}

export const signAt = longitude => ZODIAC_META[Math.floor(((longitude % 360 + 360) % 360) / 30)].name

/** Without the hour of birth: the signs that the body can be in, and how far it can be from the middle. */
export function placeOnDay(body) {
  const range = dayRange(body)
  const signs = [...new Set([-range, range].map(away => signAt(body.longitude + away)))]
  return `${signs.length > 1 ? t`${signs[0]} or ${signs.at(-1)}` : t(signs[0])} · ${body.longitude.toFixed(range < 0.1 ? 2 : 1)}° ± ${range.toFixed(range < 0.1 ? 2 : 1)}°`
}
