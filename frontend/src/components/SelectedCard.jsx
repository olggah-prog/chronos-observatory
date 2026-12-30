import { Suspense, lazy } from 'react'
import { ANGLE_FACTS, ASPECT_MEANINGS, BODY_FACTS, POINT_FACTS, SEASON_FACTS, SIGN_FACTS, SPECTRUM_COLOR, STAR_FACTS } from '../data/facts'
import { aspectColor, isByDeclination } from '../utils/aspects'
import { brightPlanet, brightRetrograde, neutral } from '../utils/brightness'
import { QUALITY, cometColor, utcDate, whyUnseen } from '../utils/comets'
import { movingAngle } from '../utils/directions'
import { mansionTitle, palaceOf, partAt, partOfPlanet } from '../utils/mansions'
import { eclipseName } from '../utils/eclipse'
import { moonElongation, moonPhase } from '../utils/moon'
import { hasCycle } from '../utils/planetCycle'
import { PLANET_META } from '../utils/planets'
import { POINT_COLOR } from '../utils/points'
import { isMarkedRetrograde } from '../utils/retrograde'
import { isEquinox } from '../utils/seasons'
import { placeOnDay, signAt } from '../utils/selection'
import { isRoyal } from '../utils/stars'
import { spokenName } from '../utils/transits'
import AstroGlyph from './AstroGlyph'
import CometGlyph from './CometGlyph'
import PlanetCycle from './PlanetCycle'
import RetrogradeLetter from './RetrogradeLetter'
import { StarSample } from './StarDot'
import Voices from './Voices'
import { t } from '../i18n'

const JupiterSaturn = lazy(() => import('./JupiterSaturn')) // with a table of 7000 years

const KM_PER_AU = 149597870.7
const SIGN_COLOR = 'rgba(214,223,236,0.85)' // as on the wheel, a little stronger

function capital(text) {
  const own = t(text)
  return own[0].toUpperCase() + own.slice(1)
}
const sideOf = degrees => t(degrees < 0 ? 'south@side' : 'north@side')
const declinationText = degrees => `${Math.abs(degrees).toFixed(2)}° ${sideOf(degrees)}`
const place = longitude => `${signAt(longitude)} · ${longitude.toFixed(4)}°`

function bodyCard({ body, name, natal }, { chart, natalChart, pair, dayOnly, outerDayOnly, angles, starContacts, season, mansionRings, brightness }) {
  const own = natal ? natalChart : chart
  const directed = natal ? null : chart.directed // its planets move in years of life
  const elongation = moonElongation(own.planets)
  const facts = BODY_FACTS[body.name]
  const unsure = Boolean(natal) === Boolean(natalChart) ? dayOnly : !natal && outerDayOnly
  const isNode = Boolean(facts.what)
  const phase = body.name === 'Moon' && elongation !== null && moonPhase(elongation)
  const eclipse = own.eclipse?.body === body.name ? own.eclipse : null
  const contacts = starContacts.filter(contact => contact.body === spokenName(name, pair))
  return {
    kind: isNode ? 'Lunar node' : ['Sun', 'Moon'].includes(body.name) ? 'Luminary' : body.name === 'Pluto' ? 'Dwarf planet' : 'Planet',
    symbol: <AstroGlyph name={body.name} size={40} color={brightPlanet(body.name, PLANET_META[body.name].color, brightness)} moonElongation={elongation} eclipse={own.eclipse} brightness={brightness}/>,
    title: facts.title || body.name,
    mark: isMarkedRetrograde(body) && <RetrogradeLetter color={brightRetrograde(brightness)}/>,
    lines: [
      unsure ? placeOnDay(body) : `${body.zodiac_sign} · ${body.longitude.toFixed(4)}°${angles ? t` · House ${body.house ?? '—'}` : ''}`,
      directed?.kind === 'solar_arc' ? t`${directed.arc.toFixed(4)}° from the place at birth`
        : directed ? t`${body.retrograde ? 'Retrograde' : 'Direct'} · ${body.speed_deg_per_day.toFixed(4)}° in a year of life`
          : t`${body.retrograde ? 'Retrograde' : 'Direct'} · ${body.speed_deg_per_day.toFixed(4)}°/day`,
    ],
    notes: [
      phase && phase.name + (eclipse ? '' : t` · ${phase.percent}% lit`),
      eclipse && eclipseName(eclipse),
      body.name === 'Sun' && !natal && !pair && season?.name,
    ],
    rows: [
      ['What it is', facts.what],
      ['Distance', !isNode && body.distance_au !== undefined && (body.name === 'Moon'
        ? t`${(Math.round(body.distance_au * KM_PER_AU / 1000) * 1000).toLocaleString('en-US')} km`
        : t`${body.distance_au.toFixed(2)} × Earth to Sun`)],
      ['Declination', !(unsure && body.name === 'Moon') && body.declination !== undefined && t`${declinationText(body.declination)} of the celestial equator`],
      ...(unsure && body.name === 'Moon' ? [] : mansionRings.map(ring => [MANSION_KIND[ring.culture], mansionTitle(partOfPlanet(ring, body, own.mansions.places))])),
      ['Full circle', facts.circle],
      ['Near stars', contacts.map(contact => `${contact.star} ${contact.orb.toFixed(2)}°`).join(', ')],
      ['Rules', Object.entries(SIGN_FACTS).filter(([, sign]) => [sign.ruler, sign.modernRuler].includes(body.name)).map(([sign]) => sign).join(', ')],
      ['In astrology', capital(facts.meaning)],
    ],
  }
}

function pointCard({ point }, { natalChart, pointOrb, angles, dayOnly, brightness }) {
  const facts = POINT_FACTS[point.name]
  const isLilith = point.name === 'Lilith'
  return {
    kind: 'Calculated point',
    symbol: <AstroGlyph name={point.name} size={40} color={neutral(POINT_COLOR, brightness)}/>,
    title: facts.title,
    lines: [
      dayOnly ? placeOnDay(point) : `${place(point.longitude)}${angles ? t` · House ${point.house}` : ''}`,
      isLilith && (point.osculating ? 'True Lilith' : 'Mean Lilith'),
    ].filter(Boolean),
    rows: [
      ['What it is', isLilith ? facts.what[point.osculating ? 'true' : 'mean'] : facts.what],
      ['Calculated', facts.formula && t`${point.by_day ? t`By day: ${facts.formula.day}` : t`By night: ${facts.formula.night}`}. ${point.by_day ? 'By night' : 'By day'} the Sun and Moon change places`],
      [point.osculating ? 'Mean Lilith' : 'True Lilith', isLilith && `${signAt(point.other.longitude)} · ${point.other.longitude.toFixed(2)}°`],
      ['Full circle', facts.circle],
      ['Aspects', dayOnly && point.osculating ? 'Left out, as the hour is not known' : t`Only conjunctions${natalChart ? '' : t`, up to ${pointOrb}°`}`],
      ['In astrology', capital(facts.meaning)],
    ],
  }
}

function angleCard({ name, longitude }, { starContacts, mansionRings }) {
  const decans = mansionRings.find(({ culture }) => culture === 'egyptian')
  const { title, what, meaning } = ANGLE_FACTS[movingAngle(name) || name]
  return {
    kind: 'Angle of the chart',
    symbol: <span className="w-10 text-center text-base text-slate-200">{movingAngle(name) || name}</span>,
    title,
    lines: [place(longitude)],
    rows: [
      ['What it is', movingAngle(name) ? 'The angle of the birth chart, moved on to this age' : what],
      ['Decan', decans && mansionTitle(partAt(decans, longitude))],
      ['Near stars', starContacts.filter(contact => contact.body === name).map(contact => `${contact.star} ${contact.orb.toFixed(2)}°`).join(', ')],
      ['In astrology', capital(meaning)],
    ],
  }
}

function starCard({ star }, { chart, starContacts, brightness }) {
  const facts = STAR_FACTS[star.name] || {}
  return {
    kind: facts.cluster ? 'Star cluster' : isRoyal(star) ? 'Royal star' : 'Fixed star',
    symbol: <StarSample star={star} brightness={brightness} className="w-10 h-10" reach={8}/>,
    title: star.name,
    lines: [place(star.longitude)],
    rows: [
      ['What it is', facts.cluster || (facts.spectrum && t`${capital(SPECTRUM_COLOR[facts.spectrum])} star`)],
      ['Constellation', facts.constellation],
      ['Brightness', t`Magnitude ${star.magnitude.toFixed(2)}${star.name === 'Pleiades' ? ' (Alcyone, the brightest)' : ''}`],
      ['Distance', facts.ly && t`About ${facts.ly.toLocaleString('en-US')} light years`],
      ['Name', facts.name && capital(facts.name)],
      ['Conjunct', starContacts.filter(contact => contact.star === star.name).map(contact => `${contact.body} ${contact.orb.toFixed(2)}°`).join(', ')
        || t`Nothing within ${chart.meta.star_orb}°`],
      ['In astrology', facts.ptolemy && t`Like ${facts.ptolemy} (Ptolemy, 2nd century)`],
    ],
  }
}

function signCard({ sign }, { natalChart, moving, pair, planets, natalPlanets, points, angles, stars, brightness }) {
  const { image, quality, ruler, modernRuler } = SIGN_FACTS[sign.name]
  const inSign = list => list.filter(item => signAt(item.longitude) === sign.name).map(item => item.name).join(', ')
  const angleList = Object.entries(angles || {}).map(([name, longitude]) => ({ name: name.toUpperCase(), longitude }))
  return {
    kind: 'Zodiac sign',
    symbol: <AstroGlyph name={sign.name} size={40} color={neutral(SIGN_COLOR, brightness)}/>,
    title: sign.name,
    lines: [image],
    rows: [
      ['Element', capital(sign.element)],
      ['Quality', capital(quality)],
      ['Ruler', modernRuler ? t`${ruler}, in modern astrology ${modernRuler}` : ruler],
      [pair ? pair.outer : natalChart ? moving.here : 'Planets here', inSign(planets) || 'None'],
      [pair ? pair.inner : 'Birth planets', natalChart && (inSign(natalPlanets) || 'None')],
      ['Points here', inSign(points)],
      ['Angles here', inSign(angleList)],
      ['Stars here', inSign(stars)],
    ],
  }
}

const MANSION_KIND = { egyptian: 'Decan', chinese: 'Lunar mansion', indian: 'Nakshatra' }

function mansionCard({ part }, { chart, natalChart, moving, pair, dayOnly, outerDayOnly, planets, natalPlanets, angles, mansionRings, unequalNakshatras, brightness }) {
  const isChinese = part.culture === 'chinese'
  const ring = mansionRings.find(({ culture }) => culture === part.culture)
  const names = list => list.map(item => item.name).join(', ')
  // The Moon can be anywhere on its arc when the hour is not known.
  const inside = (list, own, unsure) => names(list.filter(body => !(unsure && body.name === 'Moon') && partOfPlanet(ring, body, own.mansions.places)?.key === part.key)) || 'None'
  const angleList = Object.entries(angles || {}).map(([name, longitude]) => ({ name: name.toUpperCase(), longitude }))
  const here = [
    [pair ? pair.outer : natalChart ? moving.here : 'Planets here', inside(planets, chart, natalChart ? outerDayOnly : dayOnly)],
    [pair ? pair.inner : 'Birth planets', natalChart && inside(natalPlanets, natalChart, dayOnly)],
    ['Angles here', names(angleList.filter(({ longitude }) => partAt(ring, longitude)?.key === part.key))],
  ]
  if (part.culture === 'egyptian') return {
    kind: t`Egyptian decan · ${part.number} of 36`,
    symbol: <span className="w-10 text-center text-base text-slate-200">{part.short}</span>,
    title: part.name,
    lines: [t`${part.sign}, from ${part.longitude % 30}° to ${part.longitude % 30 + 10}°`],
    rows: [
      ...here,
      ['What it is', 'A third of a sign. The Egyptians told the hours of the night by 36 decans, stars that rise one after another. Later each of them got ten degrees of the zodiac'],
      ['Star', part.name === 'Sothis' && 'Sirius. This is Sopdet of the Egyptian Night, the star of Isis'],
      ['Face', t`${part.face}. In Greek astrology every decan is the face of a planet`],
      ['Name', 'Egyptian, as Hephaistio of Thebes wrote it in Greek in the 5th century'],
    ],
  }
  const starHome = !isChinese && partAt(ring, part.starAt)
  return {
    kind: isChinese ? t`Lunar mansion of China · ${part.number} of 28` : t`Nakshatra of India · ${part.number} of 27`,
    symbol: <span lang={isChinese ? 'zh-Hant' : undefined} className={'w-10 text-center text-slate-200 ' + (isChinese ? 'text-2xl' : 'text-base')}>{isChinese ? part.chinese : part.short}</span>,
    title: isChinese ? part.pinyin : part.name,
    lines: [isChinese ? part.meaning : part.sanskrit, part.span ? t`${place(part.longitude)}, ${part.span.toFixed(1)}° long` : place(part.longitude)],
    notes: [!part.span && 'It has no width now: precession has moved its star past that of the next mansion'],
    rows: [
      ['Begins at', isChinese && t`The star ${part.star}`],
      ['Width', isChinese && t`${part.width.toFixed(1)}° along the equator. In the Han dynasty it was measured as ${part.han_width} of 365¼ degrees`],
      ['Palace', isChinese && palaceOf(part)],
      ['Its star', !isChinese && `${part.star}${starHome.key === part.key ? '' : t`; it stands in ${starHome.name} in this division`}`],
      ['Deity', !isChinese && capital(part.deity)],
      ['Division', !isChinese && (unequalNakshatras ? 'Unequal, as in Garga' : 'Equal, as in the Vedanga Jyotisha')],
      ...here,
    ],
  }
}

function seasonCard({ season }, { brightness }) {
  const color = neutral('rgba(225,230,238,0.85)', brightness)
  return {
    kind: isEquinox(season) ? 'Equinox' : 'Solstice',
    symbol: <svg viewBox="-12 -12 24 24" aria-hidden="true" className="w-10 h-10 shrink-0"><path d="M0,6 L-6,-5 L6,-5Z" fill={isEquinox(season) ? 'none' : color} stroke={color} strokeLinejoin="round"/></svg>,
    title: season.name,
    lines: [place(season.longitude)],
    rows: [
      ['Sun is here', `${season.date}, ${season.time}`],
      ['What it is', SEASON_FACTS[season.name]],
    ],
  }
}

const ANGLE_OF = {
  conjunction: 0, semisextile: 30, semisquare: 45, sextile: 60, quintile: 72, square: 90,
  trine: 120, sesquiquadrate: 135, biquintile: 144, quincunx: 150, opposition: 180,
}

function aspectCard({ type, planet1, planet2, aspect }, { pair, brightness }) {
  return {
    kind: 'Aspect',
    symbol: <AstroGlyph name={type} size={40} reach={420} color={aspectColor(type, brightness)}/>,
    title: capital(type),
    lines: [`${spokenName(planet1, pair)} — ${spokenName(planet2, pair)}`],
    rows: isByDeclination(type) ? [
      ['What it is', t`Equally far from the celestial equator, on ${type === 'parallel' ? 'the same side' : 'opposite sides'} of it`],
      ['Now', aspect ? t`${declinationText(aspect.declination1)} and ${declinationText(aspect.declination2)}, orb ${aspect.orb.toFixed(2)}°` : 'Not in aspect at this moment'],
      ['In astrology', capital(ASPECT_MEANINGS[type])],
    ] : [
      ['Exact at', `${ANGLE_OF[type]}°`],
      ['Now', aspect ? t`${aspect.separation.toFixed(2)}° apart, orb ${aspect.orb.toFixed(2)}°` : 'Not in aspect at this moment'],
      ['In astrology', capital(ASPECT_MEANINGS[type])],
    ],
  }
}

function cometCard({ comet }, { chart, cometContacts, brightness }) {
  const mansion = comet.lunar_mansion
  const contacts = cometContacts.filter(contact => contact.comet === comet.id)
  return {
    kind: 'Comet',
    symbol: <CometGlyph size={40} color={cometColor(brightness)}/>,
    title: comet.name,
    lines: [
      place(comet.longitude),
      t`${Math.abs(comet.latitude).toFixed(1)}° ${sideOf(comet.latitude)} of the ecliptic`,
    ],
    notes: [whyUnseen(comet), comet.quality !== 'measured' && QUALITY[comet.quality]],
    rows: [
      ['From Earth', t`${comet.distance_au.toFixed(2)} × Earth to Sun`],
      ['From Sun', t`${comet.sun_distance_au.toFixed(2)} × Earth to Sun, ${comet.elongation_from_sun.toFixed(0)}° away in the sky`],
      ['Nearest Sun', utcDate(comet.perihelion_utc)],
      ['Brightness', comet.magnitude !== null && t`Magnitude ${comet.magnitude.toFixed(1)}, estimated${comet.bright ? '; within reach of the naked eye' : ''}`],
      ['Same degree', contacts.map(contact => t`${contact.body} ${contact.orb.toFixed(2)}°, in the sky ${contact.separation.toFixed(0)}° apart`).join('; ') || t`Nothing within ${chart.meta.star_orb}°`],
      ['Lunar mansion', t`${mansion.pinyin} ${mansion.chinese}, ${mansion.meaning} (${mansion.number} of 28), ${mansion.degrees.toFixed(1)}° inside`],
    ],
    link: { href: `/comets?comet=${encodeURIComponent(comet.id)}`, text: 'Orbit and history →' },
  }
}

const CARDS = { body: bodyCard, point: pointCard, angle: angleCard, star: starCard, sign: signCard, season: seasonCard, mansion: mansionCard, aspect: aspectCard, comet: cometCard }

/** Tells about what was clicked last on the wheel. `selected` is from findSelected(), and `season` is the
 *  solstice or equinox of the day, if any. `pair` has the names of the two people of a synastry, { inner, outer }.
 *  `loadCycle` gets the figure of a planet, and `onPickMoment` moves the chart to a moment chosen on it. */
export default function SelectedCard({ selected, clock, loadCycle, onPickMoment, ...chart }) {
  const { kind, symbol, title, mark, lines, notes = [], rows, link } = CARDS[selected.kind](selected, chart)
  const { directed } = chart.chart
  // With transits and in a synastry the same planet is on the wheel twice.
  const inner = chart.pair ? chart.pair.inner : 'birth chart'
  const outer = chart.pair ? chart.pair.outer : chart.moving?.whose
  const whose = chart.natalChart && (selected.kind === 'body' ? ` · ${selected.natal ? inner : outer}` : selected.kind === 'angle' && movingAngle(selected.name) ? ` · ${outer}` : ['angle', 'point'].includes(selected.kind) ? ` · ${inner}` : '')
  const hasFigure = selected.kind === 'body' && hasCycle(selected.body.name) && (selected.natal || directed?.kind !== 'solar_arc')
  const figure = hasFigure && {
    instant: Date.parse(selected.natal ? chart.natalChart.timestamp_utc : directed?.progressed_utc || chart.chart.timestamp_utc),
    zodiac: chart.chart.meta.zodiac, clock, brightness: chart.brightness, onPick: selected.natal || chart.pair || directed ? undefined : onPickMoment,
  }
  return (
    <section data-card={selected.kind} className="border border-white/10 rounded p-4 bg-white/[0.025]">
      <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">{kind}{whose}</div>
      <div className="flex items-center gap-3">
        {symbol}
        <div>
          <div className="flex items-center gap-1.5 text-sm tracking-widest text-slate-100">{title}{mark}</div>
          {lines.map(line => <div key={line} className="text-[10px] text-slate-400 mt-1">{line}</div>)}
          {notes.filter(Boolean).map(note => <div key={note} className="text-[10px] text-slate-300 mt-1">{note}</div>)}
        </div>
      </div>
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 mt-4 text-[11px] leading-snug">
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="text-slate-300">{value}</dd>
          </div>
        ))}
      </dl>
      <Voices selected={selected} isCouple={Boolean(chart.pair)}/>
      {hasFigure && <PlanetCycle key={selected.body.name} body={selected.body.name} {...figure} load={loadCycle}/>}
      {hasFigure && ['Jupiter', 'Saturn'].includes(selected.body.name) && <Suspense fallback={null}><JupiterSaturn {...figure}/></Suspense>}
      {link && <a href={link.href} className="inline-block mt-3 text-[11px] text-slate-300 underline underline-offset-2 hover:text-slate-100">{link.text}</a>}
    </section>
  )
}
