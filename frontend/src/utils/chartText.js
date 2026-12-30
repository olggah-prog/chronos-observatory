import { BODY_FACTS, POINT_FACTS } from '../data/facts'
import { language, t } from '../i18n'
import { clockOf, dateName } from './calendar'
import { HOUSE_SYSTEM_LABELS } from './houses'
import { mansionTitle, partOfPlanet } from './mansions'
import { isMarkedRetrograde } from './retrograde'
import { placeOnDay, signAt } from './selection'
import { isNatal, natalName, plainName, spokenName } from './transits'

// The chart as plain text, to be kept in a file or put into a letter. Every line can be read by itself, without columns,
// because most places where it may be put have letters of different widths.

/** "0°27′" inside a sign. Minutes are not rounded, so that the end of a sign never becomes its 30th degree. */
function inSign(longitude) {
  const minutes = Math.floor(((longitude % 30 + 30) % 30) * 60 + 1e-6)
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`
}

const AYANAMSHAS = { fagan_bradley: 'Fagan / Bradley' }

const joined = parts => parts.filter(Boolean).join(' · ')
const place = longitude => `${t(signAt(longitude))} ${inSign(longitude)}`
const line = (name, ...parts) => `${name}: ${joined(parts)}`
const inHouse = number => number && t`House ${number}`
const section = (title, lines) => lines.length ? [[title, ...lines].join('\n')] : []

const titleOf = name => (BODY_FACTS[name] || POINT_FACTS[name])?.title || name

/** As spokenName(), with whole names in place of short ones: "North Node" for "NNode". */
function called(name, pair) {
  const title = titleOf(plainName(name))
  return t(spokenName(isNatal(name) ? natalName(title) : title, pair))
}

function bodyLine(body, unsure, hasHouses, name = titleOf(body.name)) {
  return line(t(name), ...(unsure ? [placeOnDay(body)] : [place(body.longitude), hasHouses && inHouse(body.house), `${body.longitude.toFixed(4)}°`]),
    body.declination !== undefined && !(unsure && body.name === 'Moon') && t`declination ${body.declination.toFixed(2)}°`, isMarkedRetrograde(body) && 'R')
}

/** When and where: `moment` is { local, offset, place, placeUnknown, timeUnknown, lat, lon }. Transits have no place, only a clock.
 *  `note` says what day after the birth, or what solar arc, stands for that moment. */
function momentLines({ local, offset, place: where, placeUnknown, timeUnknown, lat, lon, note }) {
  const [latitude, longitude] = [lat, lon].map(value => String(Number(Number(value).toFixed(4))))
  const isNamed = where && where !== `${lat}, ${lon}`
  return [
    joined([dateName(local), timeUnknown ? t('time not known') : `${clockOf(local)} UTC${offset}`]),
    timeUnknown && t('The time is not known, so the planets stand as at midday.'),
    placeUnknown ? t('Place not known') : isNamed && t(where),
    !placeUnknown && lat !== undefined && joined([line(t('Latitude'), latitude), line(t('Longitude'), longitude)]),
    note && t(note),
  ].filter(Boolean)
}

/**
 * The text of what is on the wheel. `inner` is the chart that has the houses and `outer`, if any, the transits or the second person
 * of a synastry: { title, name, moment, planets, mansions, unsure }. `pair` has the names in a synastry, see spokenName().
 * `angles` and `houses` are left out where there are none. The lists are those on the screen, without what is switched off.
 */
export function chartText({ inner, outer, pair, meta, houseSystem, angles, houses, points, unsurePoints, mansionRings, aspects, stars, starContacts, comets, source }) {
  const people = [inner, outer].filter(Boolean)
  const titled = (title, person) => outer ? `${t(title)}: ${t(person.title)}` : t(title)
  const parts = [
    ...people.map(({ title, name, moment }) => [name ? t(name) : outer && t(title), ...momentLines(moment)].filter(Boolean).join('\n')),
    [
      line(t('Zodiac'), t(meta.zodiac), meta.ayanamsha && `${t(AYANAMSHAS[meta.ayanamsha] || meta.ayanamsha)} ${meta.ayanamsha_value.toFixed(4)}°`),
      houses && line(t('House system'), t(HOUSE_SYSTEM_LABELS[houseSystem] || houseSystem)),
    ].filter(Boolean).join('\n'),
    ...people.flatMap(person => section(titled('Planets', person), person.planets.map(body => bodyLine(body, person.unsure, Boolean(houses))))),
    ...section(t('Angles'), Object.entries(angles || {}).map(([name, longitude]) => line(name.toUpperCase(), place(longitude), `${longitude.toFixed(4)}°`))),
    ...section(t('Houses'), (houses || []).map(({ number, cusp }) => line(inHouse(number), place(cusp), `${cusp.toFixed(4)}°`))),
    ...section(t('Points'), points.map(point => bodyLine(point, unsurePoints, Boolean(houses), point.name === 'Lilith' ? (point.osculating ? 'True Lilith' : 'Mean Lilith') : titleOf(point.name)))),
    ...section(t('Aspects'), aspects.map(({ planet1, planet2, type, orb }) => t`${called(planet1, pair)} — ${called(planet2, pair)}: ${type}, orb ${orb.toFixed(2)}°`)),
    ...section(t('Star conjunctions'), starContacts.map(({ star, key, orb }) => t`${star} — ${called(key, pair)}: ${'conjunction'}, orb ${orb.toFixed(2)}°`)),
    ...section(t('Stars'), stars.map(({ name, longitude }) => line(t(name), place(longitude), `${longitude.toFixed(4)}°`))),
    ...section(t('Comets'), comets.map(({ name, longitude }) => line(t(name), place(longitude), `${longitude.toFixed(4)}°`))),
    ...mansionRings.flatMap(ring => people.flatMap(person => section(titled({ egyptian: 'Decan', chinese: 'Lunar mansion', indian: 'Nakshatra' }[ring.culture], person),
      person.planets.filter(({ name }) => !(person.unsure && name === 'Moon')).map(body => [body, partOfPlanet(ring, body, person.mansions?.places || {})]).filter(([, part]) => part)
        .map(([body, part]) => line(t(titleOf(body.name)), t(mansionTitle(part))))))),
    source,
  ]
  return parts.join('\n\n') + '\n'
}

/** A name for the file that every system allows. */
export function fileName(name, local, timeUnknown) {
  const text = `${name}, ${dateName(local)}${timeUnknown ? '' : ' ' + clockOf(local).replace(':', '.')}`
  return text.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).replace(/\.$/, '') + '.txt'
}

/** Gives the text to the browser as a file. The mark at the start tells every editor that it is in UTF-8. */
export function saveText(name, text) {
  const address = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: address, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(address), 10000)
}

/** Says whether the text could be copied. It has to be called at once on a click, or Safari refuses. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // An older browser, or one that does not allow it: as a selection, the way it was done before.
    const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, lang: language })
    field.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(field)
    field.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
    }
  }
}
