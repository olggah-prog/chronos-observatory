// The 36 decans of the Egyptian star tables on coffin lids of about 2100 BC, and the hours of the night.
// Names, order and meanings: S. Symons and others, Ancient Egyptian Astronomy Database, McMaster University ("T" list).
//
// Few decans are known as stars of today. Each of those stands where its star is. The others are put at even steps between
// the known ones, in the order in which they rise over Egypt, so their places are reckoned and not observed.

import { halfDay } from './astrolabe'
import { between, dayOf, direction, equatorial, norm } from './skyYear'

export const EGYPT = { name: 'Luxor', latitude: 25.6872, longitude: 32.6396, timeZone: 'Africa/Cairo' }
export const DARK = -12 // height of the Sun at which the decans are taken to be seen; our choice
const HORIZON = -0.833

// `sure`: how sure it is which star the decan was. The four stars marked 'proposed' are by J. Lull, Aula Orientalis 36 (2018).
const star = (title, sure, ra, dec, east, north) => ({ title, sure, place: [ra * 15, dec], moves: [east, north] })
const orion = { title: 'part of Orion', sure: 'constellation' }

export const DECANS = [
  { name: 'Weshaty Bekaty' },
  { name: 'Ipedes' },
  { name: 'Sebshesen' },
  { name: 'Khentet Heret', meaning: 'Upper Khentet', star: star('Zubenelgenubi in Libra', 'proposed', 14.847977, -16.041778, -105.69, -69) },
  { name: 'Khentet Kheret', meaning: 'Lower Khentet', star: star('gamma Librae', 'proposed', 15.592105, -14.789537, 65.67, 6.93) },
  { name: 'Tjemes en Khentet', meaning: 'The red one of Khentet', star: star('Antares, the red star of Scorpius', 'probable', 16.490128, -26.432002, -10.16, -23.21) },
  { name: 'Qedty' },
  { name: 'Khenuy', meaning: 'Fish, or reeds', star: star('Shaula and Lesath, the sting of Scorpius', 'proposed', 17.560145, -37.103821, -8.9, -29.95) },
  { name: 'Hery-ib Wia', meaning: 'Middle of the ship', star: star('Kaus Australis in Sagittarius', 'proposed', 18.402868, -34.384616, -39.61, -124.05) },
  { name: 'The Crew', meaning: 'The crew of the ship', unread: true },
  { name: 'Kenmu' },
  { name: 'Semed Seret' },
  { name: 'Seret', meaning: 'The sheep' },
  { name: 'Sawy Seret', meaning: 'Children of the sheep' },
  { name: 'Khery Kheped Seret', meaning: 'The one under the hind part of the sheep' },
  { name: 'Tepy-a Akhuy', meaning: 'Predecessor of the two spirits' },
  { name: 'Imy-khet Akhuy', meaning: 'Follower of the two spirits' },
  { name: 'Akhuy', meaning: 'The two spirits' },
  { name: 'Bauy', meaning: 'The two souls' },
  { name: 'Qed' },
  { name: 'Khau', meaning: 'Perhaps “the thousands”', star: star('the Pleiades', 'probable', 3.79141, 24.105137, 19.35, -43.11) },
  { name: 'Aret' },
  { name: 'Khery Aret', meaning: 'The one under Aret' },
  { name: 'Remen Hery', meaning: 'Upper arm', part: orion },
  { name: 'Remen Khery', meaning: 'Lower arm', part: orion },
  { name: 'Abut', meaning: 'A sceptre', part: orion },
  { name: 'Khery Waret', meaning: 'The one under the leg', part: orion },
  { name: 'Tepy-a Sopdet', meaning: 'Predecessor of Sopdet' },
  { name: 'Sopdet', meaning: 'Sothis in Greek, a goddess', note: 'When it came back before dawn in summer, the flood of the Nile was near and the year began.', star: star('Sirius, the brightest star of the sky', 'sure', 6.752481, -16.716116, -546.01, -1223.08) },
  { name: 'Kenmet', meaning: 'An animal or a bird' },
  { name: 'Sawy Kenmet', meaning: 'Children of Kenmet' },
  { name: 'Khery Kheped en Kenmet', meaning: 'The one under the hind part of Kenmet' },
  { name: 'Hat Khau', meaning: 'Beginning of Khau' },
  { name: 'Pehuy Khau', meaning: 'End of Khau' },
  { name: 'Temat Heret', meaning: 'Upper Temat' },
  { name: 'Temat Kheret', meaning: 'Lower Temat' },
].map((decan, id) => ({ ...decan, id }))

// Degrees from the rising to the highest point: 0 for what never rises, 180 for what never sets.
const halfWay = (dec, latitude) => halfDay(dec, latitude) ?? (dec * latitude > 0 ? 180 : 0)

/** The places of the decans on the equator of the year, as [right ascension, declination]. */
export function decansOfYear(year) {
  const moved = year.years_from_2000 / 3600000
  const known = DECANS.filter(decan => decan.star).map(({ id, star: { place: [ra, dec], moves: [east, north] } }) => {
    const then = direction([ra + east * moved / Math.cos(dec * Math.PI / 180), dec + north * moved])
    const place = equatorial(year.from_j2000.map(row => row[0] * then[0] + row[1] * then[1] + row[2] * then[2]))
    return { id, place, rises: norm(place[0] - halfWay(place[1], EGYPT.latitude)) }
  })
  return DECANS.map(({ id }) => {
    const own = known.find(star => star.id === id)
    if (own) return own.place
    const next = known.find(star => star.id > id) || known[0]
    const last = known[(known.indexOf(next) + known.length - 1) % known.length]
    const steps = (next.id - last.id + DECANS.length) % DECANS.length
    const step = (id - last.id + DECANS.length) % DECANS.length
    const dec = last.place[1] + (next.place[1] - last.place[1]) * step / steps
    return [norm(last.rises + norm(next.rises - last.rises) * step / steps + halfWay(dec, EGYPT.latitude)), dec]
  })
}

/** Whether the middle star of Orion's Belt is over the horizon. */
export function isBeltUp(year, sidereal, latitude) {
  const [ra, dec] = equatorial(year.from_j2000.map(row => direction([84.053, -1.202]).reduce((sum, value, i) => sum + row[i] * value, 0)))
  return Math.abs(norm(sidereal - ra + 180) - 180) < halfWay(dec, latitude)
}

/** How far along the circle of the picture: 0 rising, 90 highest, 180 setting, from there to 360 below the Earth. */
function along(sinceRise, half) {
  return sinceRise < 2 * half ? sinceRise / (2 * half) * 180 : 180 + (sinceRise - 2 * half) / (360 - 2 * half) * 180
}

/**
 * The night around an instant, from noon to noon. Angles of the Sun are degrees from noon, so that 180 is midnight.
 * `twelve` are the decans that marked the hours in the star tables: the last one to rise before dawn, and the eleven before it.
 */
export function readNight(year, places, instant, sidereal, latitude) {
  const [ra, dec] = between(year.places.Sun, dayOf(year, instant))
  const now = norm(sidereal - ra)
  const RAD = Math.PI / 180
  const turnTo = height => { // degrees from noon at which the Sun has this height, null if it never has
    const cos = (Math.sin(height * RAD) - Math.sin(dec * RAD) * Math.sin(latitude * RAD)) / (Math.cos(dec * RAD) * Math.cos(latitude * RAD))
    return Math.abs(cos) >= 1 ? null : Math.acos(cos) / RAD
  }
  const height = Math.asin(Math.max(-1, Math.min(1, Math.sin(dec * RAD) * Math.sin(latitude * RAD) + Math.cos(dec * RAD) * Math.cos(latitude * RAD) * Math.cos(now * RAD)))) / RAD
  const lowest = -90 + Math.abs(latitude + dec)
  const sunset = turnTo(HORIZON)
  // Where it is dark at noon too, the night lasts from noon to noon.
  const dusk = turnTo(DARK) ?? (lowest < DARK ? 0 : null)
  const dawn = dusk === null ? null : 360 - dusk

  const decans = DECANS.map((decan, i) => {
    const [starRa, starDec] = places[i]
    const half = halfWay(starDec, latitude)
    const at = along(norm(sidereal - starRa + half), half)
    const rises = norm(starRa - half - ra) // where the Sun is when the decan rises
    const seen = dusk !== null && half > 0 && [rises, rises - 360].some(from => from < dawn && from + 2 * half > dusk)
    return { ...decan, at, half, isUp: half > 0 && at < 180, rises: half > 0 && half < 180 ? rises : null, seen }
  })
  const twelve = dusk === null ? [] : decans.filter(({ rises }) => rises !== null && rises > dusk && rises < dawn).sort((a, b) => a.rises - b.rises).slice(-12)
  // Counted from the end, because the last one is the twelfth.
  twelve.forEach((decan, i) => { decan.hour = 12 - twelve.length + i + 1 })

  const up = decans.filter(({ isUp, half }) => isUp && half < 180)
  const isNight = sunset === null ? lowest < HORIZON && height < HORIZON : now > sunset && now < 360 - sunset
  const part = sunset === null ? null : isNight ? (now - sunset) / (360 - 2 * sunset) : norm(now + sunset) / (2 * sunset)
  return {
    decans, twelve, isNight, part, height, now,
    hour: part === null ? null : Math.min(12, Math.floor(part * 12) + 1),
    hourLength: sunset === null ? null : (360 - 2 * sunset) / 12 * 4, // minutes
    darkness: Math.max(0, Math.min(1, height / DARK)),
    last: up.reduce((best, decan) => !best || decan.at < best.at ? decan : best, null),
    highest: up.reduce((best, decan) => !best || Math.abs(decan.at - 90) < Math.abs(best.at - 90) ? decan : best, null),
    dawn: twelve.at(-1) || null,
    hidden: dusk === null ? [] : decans.filter(({ seen }) => !seen),
  }
}

/** The instant at which the Sun is so many degrees from noon, in the same night. */
export const instantAt = (night, instant, turn) => instant + (turn - night.now) / 360 * 86400000
