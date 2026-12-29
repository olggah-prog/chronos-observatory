import { t } from '../i18n'

const TURN = { tropical: 800, sidereal: 880 } // years until the meetings of Jupiter and Saturn are back in the same element
const LINK = 'underline underline-offset-2 hover:text-white'
const SOURCES = [
  ['Kepler’s drawing', 'https://www.lindahall.org/about/news/scientist-of-the-day/johannes-kepler-3/'],
  ['Abu Ma’shar', 'https://iranicaonline.org/articles/abu-masar-jafar-b'],
]
const BARBAULT = 'https://www.uraniatrust.org/celebrated-astrologers/andre-barbault'

// The numbers are from the table of meetings, see tests/test_planet_meetings.py. `loose` pairs have dates that are less certain in antiquity.
const NOTES = {
  'Jupiter-Uranus': { text: 'Jupiter overtakes Uranus once in about 14 years, each time about 59° farther along the zodiac, which is almost two signs. Six meetings make almost a hexagon.' },
  'Jupiter-Neptune': { text: 'Jupiter overtakes Neptune once in about 13 years, each time about 28° farther along the zodiac, so the meetings go through almost every sign in turn. Thirteen of them lead once around, in about 166 years.' },
  'Jupiter-Pluto': { text: 'Jupiter overtakes Pluto once in 12 or 13 years. Pluto moves unevenly, so the next meeting is from 10° to 35° farther along the zodiac. Twenty of them lead once around, in about 250 years.' },
  'Saturn-Uranus': { text: 'Saturn overtakes Uranus once in about 45 years, each time nearly on the opposite side of the zodiac. So the meetings go to and fro between two places, which move on slowly.' },
  'Saturn-Neptune': { text: 'Saturn overtakes Neptune once in about 36 years, each time about 78° farther along the zodiac. Five meetings make almost a pentagon.' },
  'Saturn-Pluto': { text: 'Saturn overtakes Pluto once in 31 to 39 years. Pluto moves unevenly, so the next meeting is from 29° to 93° farther along the zodiac.' },
  'Uranus-Neptune': { text: 'Uranus overtakes Neptune once in about 171 years, each time only about half a sign farther along the zodiac. In 7000 years they have met 40 times.', loose: true },
  'Uranus-Pluto': { text: 'Uranus overtakes Pluto after 111 to 143 years, long and short times in turn, as Pluto moves unevenly. Each meeting is roughly opposite the one before.', loose: true },
  'Neptune-Pluto': { text: 'Neptune overtakes Pluto once in about 495 years, always in the same part of the sky: while Neptune goes around the Sun three times, Pluto does so twice. All 14 meetings of these 7000 years are in the sidereal Taurus.', loose: true },
}

/** What there is to tell about the cycle of two planets. `id` is that of the cycle. */
export default function PairNotes({ id, zodiac }) {
  const first = 'mt-3 text-[11px] leading-relaxed text-slate-400'
  const then = 'mt-2 text-[11px] leading-relaxed text-slate-400'
  if (id === 'Jupiter-Saturn') return <>
    <p className={first}>Jupiter overtakes Saturn once in about 20 years, each time about 117° back along the zodiac. Three meetings make almost a triangle, in signs of one element. The triangle turns slowly, and after two centuries or so it comes to the next element. {t`In this zodiac it is back in the same one after about ${TURN[zodiac]} years.`}</p>
    <p className={then}>Astrologers of Sasanian Iran and Baghdad read the rise and fall of dynasties from these meetings. Kepler drew the triangle in his book on the new star of 1604. An age is counted here from the first two meetings in a row in a new element.{' '}
      {SOURCES.map(([name, url], i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}</p>
  </>
  const { text, loose } = NOTES[id]
  return <>
    <p className={first}>{text}{id === 'Neptune-Pluto' && <> In the figure the earlier ones stand nearer to the middle.</>}</p>
    <p className={then}>Uranus was discovered in 1781, Neptune in 1846 and Pluto in 1930, so before that nobody knew of this cycle. Astrologers of the 20th century began to compare the long cycles with ages of history. <a href={BARBAULT} target="_blank" rel="noreferrer" className={LINK}>André Barbault</a></p>
    {loose && <p className={then}>These planets have been observed for a few centuries at most, so in antiquity the dates of their meetings can be wrong by about a week.</p>}
  </>
}
