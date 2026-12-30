import { useMemo, useState } from 'react'
import { aspectColor } from '../utils/aspects'
import { brightComet, brightEclipse, brightPlanet, brightRetrograde, neutral } from '../utils/brightness'
import { clockOf, dateName } from '../utils/calendar'
import { eclipseName } from '../utils/eclipse'
import { orbNow } from '../utils/orbs'
import { PLANET_META } from '../utils/planets'
import { articleAddress, awayName, gather } from '../utils/synchronies'
import { kindOfDay, span, temperatures } from '../utils/weather'
import AstroGlyph from './AstroGlyph'
import CometGlyph from './CometGlyph'
import WeatherIcon from './WeatherIcon'
import { t } from '../i18n'

const LINK = 'underline-offset-2 decoration-slate-600 hover:text-white hover:underline'
const SKY = 16 // the same for the sky of the day, whose order says what is striking
const [FEW, MANY] = [5, 8] // rows of a part before "Show more", in the small window and in the large one
const ELONGATION = { 'New Moon': 0, 'First Quarter': 90, 'Full Moon': 180, 'Last Quarter': 270 }
const HEADING = 'text-[9px] tracking-[0.2em] uppercase text-slate-500'

const STAR = <svg viewBox="0 0 16 16" aria-hidden="true" className="w-[15px] h-[15px]"><path d="M8 2.5 9.2 6.8 13.5 8 9.2 9.2 8 13.5 6.8 9.2 2.5 8 6.8 6.8Z" fill="currentColor"/></svg>

/** The symbols of something in the sky. */
function Symbols({ event, brightness }) {
  const planet = (name, size = 15) => <AstroGlyph name={name} size={size} color={brightPlanet(name, PLANET_META[name].color, brightness)}/>
  const { kind } = event
  if (kind === 'retrogrades') return <span style={{ color: brightRetrograde(brightness) }} className="text-[11px]">R</span>
  if (event.bodies) return event.bodies.slice(0, 4).map(name => <span key={name}>{planet(name, event.bodies.length > 3 ? 10 : 15)}</span>)
  if (kind === 'paran') return <>{planet(event.body1)}{event.star ? STAR : planet(event.body2)}</>
  if (kind === 'star') return <>{planet(event.planet1)}<AstroGlyph name={event.type} size={12} color={aspectColor(event.type, brightness)}/>{STAR}</>
  if (kind === 'aspect') return <>{planet(event.planet1)}<AstroGlyph name={event.type} size={12} color={aspectColor(event.type, brightness)}/>{planet(event.planet2)}</>
  if (kind === 'station') return <>{planet(event.body)}<span style={{ color: event.retrograde ? brightRetrograde(brightness) : undefined }} className="text-[10px]">{event.retrograde ? 'R' : 'D'}</span></>
  if (kind === 'sign') return <>{planet(event.body)}<AstroGlyph name={event.sign} size={13} color={neutral('rgba(203,213,225,0.8)', brightness)}/></>
  if (kind === 'phase') return <AstroGlyph name="Moon" size={15} moonElongation={ELONGATION[event.name]} color={brightPlanet('Moon', PLANET_META.Moon.color, brightness)}/>
  if (kind === 'eclipse') return <svg viewBox="0 0 16 16" aria-hidden="true" className="w-[15px] h-[15px]"><circle cx="8" cy="8" r="5.6" fill={event.body === 'Moon' ? brightEclipse(brightness) : '#000'} stroke={neutral('#e8edf5', brightness)} strokeWidth="1"/></svg>
  if (kind === 'comet_perihelion' || kind === 'comet_seen') return <CometGlyph size={16} color={brightComet(brightness)}/>
  return planet('Sun')
}

const names = bodies => bodies.map(body => t(body)).join(', ')

function skyTitle(event) {
  const { kind } = event
  const more = text => <span className="text-slate-400"> · {text}</span>
  if (kind === 'retrogrades') return <>{t`${event.bodies.length} planets retrograde`}{more(names(event.bodies))}</>
  if (kind === 'figure' || kind === 'midpoint') {
    return <>{event.bodies.map(body => t(body)).join(' — ')}{more(<>{kind === 'midpoint' ? t('Midpoint') : t(event.type)}{event.middle && <>, {t`${event.middle} in the middle`}</>}</>)}</>
  }
  if (kind === 'close') return `${event.bodies.map(body => t(body)).join(' — ')}, ${t(event.type)}`
  if (kind === 'star') return `${t(event.planet1)} — ${t(event.star)}, ${t(event.type)}`
  if (kind === 'paran') {
    const sides = [[event.body1, event.angle1], [event.body2, event.angle2]]
    return <>{(event.star ? sides.reverse() : sides).map(([name, angle]) => `${t(name)} ${angle}`).join(' — ')}{more(t('Paran@one'))}</>
  }
  if (kind === 'aspect') return `${t(event.planet1)} — ${t(event.planet2)}, ${t(event.type)}`
  if (kind === 'station') return event.retrograde ? t`${event.body} turns back` : t`${event.body} goes forward again`
  if (kind === 'sign') return t`${event.body} enters ${event.sign}`
  if (kind === 'eclipse') return eclipseName(event)
  if (kind === 'comet_seen') return t`${event.name} is visible to the naked eye`
  if (kind === 'comet_perihelion') return t`${event.name} is nearest to the Sun`
  return event.name
}

/** One line: symbols, what it is, and when it was. */
function Row({ symbols, children, when }) {
  return (
    <li className="flex items-start gap-2.5 py-[3px] text-[11.5px] leading-4 text-slate-100">
      {symbols !== undefined && <span aria-hidden="true" className="shrink-0 w-12 h-4 flex items-center gap-0.5">{symbols}</span>}
      <span className="flex-1 min-w-0">{children}</span>
      {when && <span className="shrink-0 text-end tabular-nums text-[10.5px] text-slate-400">{when}</span>}
    </li>
  )
}

/** The rows of a part, the first `few` of them until more are asked for. In the order of `sort`, once it is chosen which are shown. */
function Rows({ items, few, sort, children }) {
  const [all, setAll] = useState(false)
  const shown = all || items.length <= few + 1 ? items : items.slice(0, few)
  return <>
    <ul>{(sort ? [...shown].sort(sort) : shown).map(children)}</ul>
    {items.length > shown.length && <button type="button" onClick={() => setAll(true)} className={'py-0.5 text-[10.5px] text-slate-400 underline ' + LINK}>{t`${items.length - shown.length} more`}</button>}
  </>
}

function People({ name, people, disabled, few, onPick }) {
  const [all, setAll] = useState(false)
  if (!people.length) return null
  const shown = all || people.length <= few + 1 ? people : people.slice(0, few)
  return (
    <p className="py-[3px] text-[11.5px] leading-relaxed text-slate-100">
      <span className="text-slate-400">{name}</span>{' '}
      {shown.map((person, i) => (
        <span key={person.id}>{i > 0 && ', '}<button type="button" disabled={disabled} title={person.description || undefined} onClick={() => onPick(person.id)} className={'text-start ' + LINK}><bdi>{person.name}</bdi></button>
          {person.away !== 0 && <span className="text-[10.5px] text-slate-400"> ({awayName(person.away)})</span>}</span>
      ))}
      {people.length > shown.length && <button type="button" onClick={() => setAll(true)} className={'ms-2 text-[10.5px] text-slate-400 underline ' + LINK}>{t`${people.length - shown.length} more`}</button>}
    </p>
  )
}

/** A part of the time, with the sky on one side and the Earth on the other, or above each other in a small window. */
function Part({ name, large, sky, earth }) {
  if (!sky && !earth) return null
  return (
    <section className="mt-4 first:mt-0">
      <h3 className="mb-1.5 pb-1 border-b border-white/10 text-[11px] tracking-[0.08em] text-slate-300">{name}</h3>
      <div className={large ? 'grid sm:grid-cols-2 gap-x-10 gap-y-3' : 'space-y-2.5'}>
        {[['Sky', sky], ['Earth', earth]].map(([side, rows]) => (rows || large) && (
          <div key={side} className={rows ? '' : 'max-sm:hidden'}>
            <h4 className={HEADING}>{side}</h4>
            {rows || <p className="py-[3px] text-[11.5px] text-slate-500">—</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

const degrees = orb => `${orb.toFixed(1)}°`
const nearest = (a, b) => Math.abs(a.away) - Math.abs(b.away) || a.away - b.away

/**
 * What fell together at the moment of the chart, in the sky and on the Earth: on the day itself and within a few days of it. `synchronies` is from useSynchronies(), `weather` from useWeather(), `planets` are those of the chart.
 * A click on a name leads to the thing: `onSky(event)` moves the wheel to an event in the sky, `onPerson(id)` and `onEvent(id)` open those of our own pages, `onWeather` the weather, and what is from Wikidata
 * has its article. A click on a date moves the wheel there: `onDay(local)` with a local midnight, or `onInstant(instant)`.
 */
export default function Synchronies({ synchronies, weather, planets, clock, brightness, large, disabled, onSky, onDay, onInstant, onPerson, onEvent, onWeather, className = '' }) {
  const { state, answer, retry } = synchronies
  const list = useMemo(() => answer && gather(answer, clock), [answer, clock])
  if (!list) {
    return state === 'failed'
      ? <div className={'text-[11px] text-slate-300 ' + className}><p>The list is not available right now.</p><button type="button" onClick={retry} className="py-1 underline underline-offset-2 hover:text-slate-100">Try again</button></div>
      : <p role="status" className={'text-[11px] text-slate-400 ' + className}>Looking at the sky and the Earth…</p>
  }
  const few = large ? MANY : FEW
  const date = ({ away, local }, go) => (
    <button type="button" disabled={disabled} onClick={go} title={t`Move the wheel to ${dateName(local)}`} className={'text-end ' + LINK}>{large && <span className="max-sm:hidden">{dateName(local)} · </span>}{awayName(away)}</button>
  )
  const measure = event => {
    if (event.away) return date(event, () => onSky(event))
    if (event.kind === 'aspect') return degrees(orbNow(planets, event)) // at the moment of the chart
    if (event.orb !== undefined && event.all_day) return degrees(event.orb)
    if (event.all_day) return typeof event.magnitude === 'number' && t`mag ${event.magnitude.toFixed(0)}`
    return clockOf(event.local)
  }
  const skyRow = event => (
    <Row key={event.id} symbols={<Symbols event={event} brightness={brightness}/>} when={measure(event)}>
      {event.all_day ? skyTitle(event) : <button type="button" disabled={disabled} onClick={() => onSky(event)} title={`${t('Move the wheel to the exact moment')} · ${clockOf(event.local)}`} className={'text-start ' + LINK}>{skyTitle(event)}</button>}
    </Row>
  )
  const earthRow = event => {
    const title = <>{event.title}{event.stage && <span className="text-slate-400"> · {event.stage}</span>}</>
    return (
      <Row key={event.id} when={event.away ? date(event, () => event.instant === undefined ? onDay(event.local) : onInstant(event.instant)) : null}>
        {event.own ? <button type="button" disabled={disabled} onClick={() => onEvent(event)} className={'text-start ' + LINK}>{title}</button>
          : event.article ? <a href={articleAddress(event.article)} target="_blank" rel="noreferrer" className={LINK}>{title}</a> : title}
      </Row>
    )
  }
  const { day, near } = list
  const found = weather.state === 'ready' ? kindOfDay(weather.answer) : {}
  const warmth = weather.state === 'ready' && temperatures(weather.answer)
  const hasEarth = Boolean(day.earth.length || day.born.length || day.died.length || found.words)
  const part = (items, sort, row, most = few) => items.length > 0 && <Rows items={items} few={most} sort={sort}>{row}</Rows>

  return (
    <div data-synchronies aria-busy={state === 'loading'} className={'transition-opacity ' + (state === 'loading' ? 'opacity-50 ' : '') + className}>
      <Part name="On this day" large={large} sky={part(day.sky, null, skyRow, SKY)} earth={hasEarth && <>
        {part(day.earth, null, earthRow)}
        <People name={t('Born@people')} people={day.born} few={few} disabled={disabled} onPick={onPerson}/>
        <People name={t('Died@people')} people={day.died} few={few} disabled={disabled} onPick={onPerson}/>
        {found.words && <button type="button" onClick={onWeather} className={'py-[3px] flex items-center gap-2 text-[11.5px] text-slate-100 ' + LINK}>
          <WeatherIcon icon={found.icon} className="w-4 h-4 text-slate-300"/><span>{found.words}{warmth && <> · <span className="tabular-nums" dir="ltr">{span(warmth.low, warmth.high)}</span></>}</span>
        </button>}
      </>}/>
      <Part name="Nearby in time" large={large} sky={part(near.sky, null, skyRow)} earth={part(near.earth, nearest, earthRow)}/>
      <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
        Synchronicity is Carl Gustav Jung’s word for things that fall together in time and in meaning. <span>Events and people</span>: <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Wikidata</a>, CC0.
      </p>
    </div>
  )
}
