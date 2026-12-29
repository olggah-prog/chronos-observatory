import { useEffect, useRef, useState } from 'react'
import { usePlay } from '../hooks/usePlay'
import { brightPlanet } from '../utils/brightness'
import { dateName, dateOf, yearName } from '../utils/calendar'
import { cycleOf, instantOfPart, partOf, readCycle, stateAt } from '../utils/planetCycle'
import { PLANET_META } from '../utils/planets'
import { localTime } from '../utils/time'
import CycleFigure from './CycleFigure'
import PictureWindow from './PictureWindow'
import PlayBar from './PlayBar'
import { t } from '../i18n'

const SMALL = 200
const PLAY_TIME = 20000 // ms for the whole cycle
const SETTLE = 600 // ms: the wheel comes to rest first
const LEAST_BRIGHTNESS = 0.5 // thin lines in the quiet colours of the wheel would be hard to see
const MARGIN = 0.2 // the next cycle is asked for when the moment is this near to an end of the one that is drawn

const WHY = {
  true: 'A loop is made each time the planet passes between the Earth and the Sun: it comes near and seems to go backwards.',
  false: 'A loop is made each time the Earth passes between the planet and the Sun: the planet seems to go backwards for a while.',
}

function CycleWindow({ body, cycle, instant, clock, color, brightness, onPick, onClose }) {
  const { years, loops } = cycleOf(body)
  const play = usePlay(Math.max(0, Math.min(1, partOf(cycle, instant))), PLAY_TIME, true)
  const shown = play.moved ? instantOfPart(cycle, play.part) : instant
  const { sign, degree, retrograde, distance } = stateAt(cycle, play.part)
  const yearAt = part => yearName(dateOf(localTime(instantOfPart(cycle, part), clock)).year)
  const date = dateName(localTime(shown, clock))
  const title = t`${body} seen from the Earth`
  return (
    <PictureWindow title={title} note={t`${years} years, ${loops} loops` + t` · ${yearAt(0)} to ${yearAt(1)}`} label={title} room={290} brightness={brightness} onClose={onClose}>
      {(size, close) => <>
        <CycleFigure cycle={cycle} part={play.part} color={color} size={size} detailed label={t`${title}: a figure of ${loops} loops. ${date}: ${sign} ${degree}°`}/>
        <PlayBar play={play} name="Draw the figure" label="Moment of the cycle" text={date}>
          <span className="w-[6.5rem] text-end text-[12px] tabular-nums whitespace-nowrap text-slate-100">{date}</span>
        </PlayBar>
        <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          <p className="text-[12px] text-slate-100 tabular-nums">{sign} {degree}° · {retrograde ? 'retrograde' : 'direct'} · {distance.toFixed(2)} × Earth to Sun</p>
          <p style={{ textWrap: 'balance' }}>{WHY[['Mercury', 'Venus'].includes(body)]} {t`After ${years} years the figure begins again, a little shifted.`}</p>
          {onPick && <button type="button" disabled={!play.moved} onClick={() => { onPick(Math.round(shown / 60000) * 60000); close() }}
            className="py-1 text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>}
        </div>
      </>}
    </PictureWindow>
  )
}

/** The cycle of a planet around the moment `instant`, or null until it has come, and whether it could not be loaded. `load(body, instant, zodiac, signal)` gets it. */
function useCycle(body, instant, zodiac, load) {
  const [cycle, setCycle] = useState(null)
  const [failed, setFailed] = useState(false)
  const settled = useRef(false)
  const part = cycle && partOf(cycle, instant)
  // Near the ends of the calendar there is no later or earlier one, and the same comes again.
  const fits = cycle?.zodiac === zodiac && (cycle.askedFor === instant || (part > MARGIN && part < 1 - MARGIN))

  useEffect(() => {
    if (fits) return
    const request = new AbortController()
    setFailed(false)
    const timer = setTimeout(async () => {
      try {
        const next = readCycle(await load(body, instant, zodiac, request.signal))
        if (!request.signal.aborted) setCycle({ ...next, askedFor: instant })
      } catch {
        if (!request.signal.aborted) setFailed(true)
      }
    }, settled.current ? SETTLE : 0)
    settled.current = true
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [fits, fits || instant, zodiac])
  return { cycle, part, failed }
}

const colorOf = (body, brightness) => brightPlanet(body, PLANET_META[body].color, Math.max(LEAST_BRIGHTNESS, brightness))

/** The large figure by itself. The rest is as for PlanetCycle. */
export function PlanetCycleWindow({ body, instant, zodiac, clock, brightness, load, onPick, onClose }) {
  const { cycle, failed } = useCycle(body, instant, zodiac, load)
  if (!cycle) return <p role="status" className="mt-2 text-center text-[11px] text-slate-300">{failed ? 'Could not load the figure' : 'Calculating…'}</p>
  return <CycleWindow body={body} cycle={cycle} instant={instant} clock={clock} color={colorOf(body, brightness)} brightness={brightness} onPick={onPick} onClose={onClose}/>
}

/**
 * The figure that a planet draws around the Earth in one whole cycle around the moment `instant`; a click opens a large one.
 * `load(body, instant, zodiac, signal)` gets it. `onPick(instant)`, if there is one, moves the chart. Give a `key` for each planet.
 */
export default function PlanetCycle({ body, instant, zodiac, clock, brightness, load, onPick }) {
  const { cycle, part, failed } = useCycle(body, instant, zodiac, load)
  const [open, setOpen] = useState(false)
  const { years, loops } = cycleOf(body)
  const color = colorOf(body, brightness)
  return (
    <div data-cycle={body} className="mt-4 pt-4 border-t border-white/10 text-center">
      <div className="text-[9px] tracking-[0.2em] text-slate-500 uppercase mb-3">Seen from the Earth · {t`${years} years, ${loops} loops`}</div>
      {cycle ? <>
        <button type="button" onClick={() => setOpen(true)} title="Open the large figure" className="block mx-auto rounded-full hover:brightness-125">
          <CycleFigure cycle={cycle} part={part} color={color} size={SMALL} label={t`The way of ${body} around the Earth in ${years} years, with ${loops} loops`}/>
        </button>
        <button type="button" onClick={() => setOpen(true)} className="mt-1 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open the large figure</button>
      </> : <div style={{ width: SMALL, height: SMALL }} className="mx-auto flex items-center justify-center rounded-full border border-white/10 text-[11px] text-slate-500">{failed ? 'Could not load the figure' : 'Calculating…'}</div>}
      {open && <CycleWindow body={body} cycle={cycle} instant={instant} clock={clock} color={color} brightness={brightness} onPick={onPick} onClose={() => setOpen(false)}/>}
    </div>
  )
}
