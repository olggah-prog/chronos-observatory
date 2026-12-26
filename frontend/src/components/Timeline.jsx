import { useEffect, useRef, useState } from 'react'
import { clockOf, dateName, dateOf, monthName, yearName } from '../utils/calendar'
import { addUnits, inRange, localTime, moveTime, unitStart } from '../utils/time'
import CometPassages from './CometPassages'
import Dropdown from './Dropdown'
import EclipseList from './EclipseList'

// `speed`: steps a second while an arrow is held. It is even, and slow enough to follow the
// planets by eye: a day moves little but the Moon, the larger steps and hours move much more. Only minutes may be skipped, because the wheel hardly moves in one.
const UNITS = {
  minute: { label: 'Minute', speed: 10, skip: true },
  hour: { label: 'Hour', speed: 1 },
  day: { label: 'Day', speed: 2 },
  week: { label: 'Week', speed: 0.5 },
  month: { label: 'Month', speed: 0.5 },
  year: { label: 'Year', speed: 0.5 },
}
const HOLD_AFTER = 350 // ms: a shorter press is a single step
const CLICK_TIME = 600 // ms: the longest the wheel takes for a single step
const SETTLE_TIME = 200 // ms: from where the wheel was stopped to the nearest moment it can rest at
const TICK = 10 // pixels between two marks of the ruler
const TICKS_ASIDE = 34
const EDGES = 'linear-gradient(to right, transparent, #000 36px, #000 calc(100% - 36px), transparent)' // no dates cut in half

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// The text at a long mark of the ruler, or nothing for a short one.
function markLabel(local, unit) {
  const time = new Date(local)
  const { year, month, day } = dateOf(local)
  if (unit === 'minute') return time.getUTCMinutes() % 10 ? null : clockOf(local)
  if (unit === 'hour') return time.getUTCHours() % 12 ? null : time.getUTCHours() ? clockOf(local) : `${day} ${monthName(month)}`
  if (unit === 'day') return time.getUTCDay() === 1 ? `${day} ${monthName(month)}` : null
  if (unit === 'week') { // the first Monday of a month
    if (day > 7) return null
    return month > 1 ? monthName(month) : yearName(year)
  }
  if (unit === 'month') return month > 1 ? null : yearName(year)
  return (year < 1 ? 1 - year : year) % 10 ? null : yearName(year)
}

function Ruler({ local, unit, aside }) {
  const { start, passed } = unitStart(local, unit)
  const marks = []
  for (let i = -TICKS_ASIDE; i <= TICKS_ASIDE; i++) {
    const time = addUnits(start, unit, i)
    const label = markLabel(time, unit)
    marks.push(
      <g key={time} transform={`translate(${(i - passed - aside) * TICK} 0)`}>
        <line y1="10" y2={label ? 20 : 15} stroke="rgba(210,220,235,0.5)" strokeWidth="1"/>
        {label && <text y="33" textAnchor="middle" fontSize="10" fill="rgb(148,163,184)">{label}</text>}
      </g>
    )
  }
  return (
    <svg aria-hidden="true" className="block w-full h-10 overflow-hidden pointer-events-none" style={{ maskImage: EDGES, WebkitMaskImage: EDGES }}>
      <svg x="50%" className="overflow-visible">
        {marks}
        <line y1="2" y2="20" stroke="#f1f5f9" strokeWidth="1.5"/>
      </svg>
    </svg>
  )
}

function Arrow({ direction, unit, disabled, onPress, onRelease, onStep }) {
  return (
    <button type="button" disabled={disabled} aria-label={direction < 0 ? `One ${unit} back` : `One ${unit} forward`} title="Click for one step, hold to go fast"
      onPointerDown={event => {
        if (event.button) return
        event.currentTarget.setPointerCapture(event.pointerId)
        onPress(direction)
      }}
      onPointerUp={onRelease} onPointerCancel={onRelease} onLostPointerCapture={onRelease}
      onClick={event => { if (!event.detail) onStep(direction) }} // from the keyboard; the pointer is handled above
      onContextMenu={event => event.preventDefault()}
      style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitTapHighlightColor: 'transparent' }}
      className="shrink-0 w-12 h-12 flex items-center justify-center rounded-full select-none text-slate-300 hover:text-white active:bg-white/10 disabled:opacity-40">
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-3 h-5">
        <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  )
}

// A word between two small arrows, to the previous and the next event of that kind.
// Instead of the word there can be a drop-down list, as `children`.
function EventJump({ label, what, disabled, onJump, children }) {
  return (
    <div role="group" aria-label={label} className="flex items-center text-slate-300">
      {[-1, 1].map(direction => {
        const name = `${direction < 0 ? 'Previous' : 'Next'} ${what}`
        return (
          <button key={direction} type="button" disabled={disabled} onClick={() => onJump(direction)} aria-label={name} title={name}
            className={'px-2 py-1.5 hover:text-slate-100 disabled:opacity-40 ' + (direction < 0 ? 'order-first' : 'order-last')}>
            <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5">
              <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        )
      })}
      {children || <span>{label}</span>}
    </div>
  )
}

/**
 * Moves the chart through time. `start` ({ instant }) is where it stands; a new object puts the line there.
 * `label`, if any, stands before the date and says what it is the date of.
 * `isBehind()` says that the wheel has yet to begin the latest step.
 * `onMove(instant, { stepTime })` is called for every step on the way, with the time in ms for the wheel to get there.
 * `wheelAt()` gives the moment the wheel has reached, `haltWheel()` stops it there.
 * `onStop(instant)` is called when the line has come to rest.
 * `onEvent(kind, direction)` goes to the nearest 'eclipse', 'season' (a solstice or equinox) or 'comet' (nearest to the Sun), which are short enough to be stepped over.
 * `loadComets` and `onPickComet` are for the list of comets, see CometPassages.
 * `loadEclipses` and `onPickEclipse` are for the list of eclipses, see there.
 */
export default function Timeline({ label, start, place, disabled, isBehind, wheelAt, haltWheel, onMove, onStop, onNow, onReturn, onEvent, searching, loadEclipses, onPickEclipse, loadComets, onPickComet, brightness }) {
  const [unit, setUnit] = useState('hour')
  // The line is `position` steps away from the anchor; it is a whole number when at rest.
  // While an arrow is held, the wheel follows a little later, and the moment it has `reached` is shown.
  const [state, setState] = useState({ anchor: start.instant, position: 0, reached: null })
  const live = useRef(state) // the same, up to date between two frames
  const motion = useRef(null) // { goal }, { direction, first } or { drag }
  const asked = useRef(0) // the step that the wheel was last sent to
  const frame = useRef(0)

  const instantAt = position => moveTime(live.current.anchor, unit, Math.round(position), place)

  function stepTime() {
    if (motion.current.drag) return 0
    const held = 1000 / UNITS[unit].speed
    return motion.current.direction ? held : Math.min(held, CLICK_TIME)
  }

  // While an arrow is held, the wheel is sent to the next step as soon as the line leaves the last one.
  function stepAt(position) {
    const direction = motion.current?.direction
    if (!direction) return Math.round(position)
    return direction > 0 ? Math.ceil(position) : Math.floor(position)
  }

  // Says whether the line could go there.
  function show(position) {
    const step = stepAt(position)
    const instant = instantAt(step)
    if (!inRange(instant)) return false
    live.current = { ...live.current, position, reached: motion.current.direction ? reachedByWheel() : null }
    setState(live.current)
    if (step !== asked.current) {
      asked.current = step
      onMove(instant, { stepTime: stepTime() })
    }
    return true
  }

  function halt() {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    motion.current = null
  }

  function rest() {
    halt()
    live.current = { ...live.current, position: Math.round(live.current.position), reached: null }
    setState(live.current)
    onStop(instantAt(live.current.position))
  }

  function animate() {
    if (frame.current) return
    let last = performance.now()
    const draw = now => {
      const seconds = Math.min(0.1, Math.max(0, now - last) / 1000) // a stalled page does not jump ahead
      last = now
      const { position } = live.current
      const { goal, direction } = motion.current
      let next
      if (direction) {
        const { speed, skip } = UNITS[unit]
        next = position + direction * speed * seconds
        // With a slow connection the line waits for the wheel.
        if (!skip && stepAt(next) !== asked.current && isBehind()) next = position
      } else {
        const left = goal - position
        const step = Math.max(Math.abs(left) * 14, 3) * seconds
        next = Math.abs(left) <= step ? goal : position + Math.sign(left) * step
      }
      if (!show(next) || next === goal) return rest()
      frame.current = requestAnimationFrame(draw)
    }
    frame.current = requestAnimationFrame(draw)
  }

  function step(direction) {
    if (motion.current?.drag) return
    const from = motion.current?.goal ?? Math.round(live.current.position)
    motion.current = { goal: from + direction }
    animate()
  }

  const holdTimer = useRef(0)

  function press(direction) {
    step(direction)
    clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => {
      motion.current = { direction, first: motion.current?.goal ?? Math.round(live.current.position) }
      animate()
    }, HOLD_AFTER)
  }

  function release() {
    clearTimeout(holdTimer.current)
    if (!motion.current?.direction) return
    haltWheel()
    const reached = reachedByWheel()
    halt()
    const instant = restingPlace(reached, live.current)
    const step = nearestStep(reached, live.current)
    if (instantAt(step) === instant) {
      live.current = { ...live.current, position: step, reached: null }
      asked.current = step
      setState(live.current)
    } else moveAnchor(instant)
    onMove(instant, { glideTime: SETTLE_TIME })
    onStop(instant)
  }

  // A press moves by one whole step at least.
  function reachedByWheel() {
    const { direction, first } = motion.current
    const least = instantAt(first)
    return direction > 0 ? Math.max(least, wheelAt()) : Math.min(least, wheelAt())
  }

  function nearestStep(instant, { anchor, position }) {
    const distance = step => Math.abs(moveTime(anchor, unit, step, place) - instant)
    const near = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(away => Math.round(position) + away)
    return near.reduce((best, step) => distance(step) < distance(best) ? step : best)
  }

  // Where the wheel can rest: at a whole minute, or on a whole day at the same time. Between two
  // months or years it does not show the sky of a real day, so there it has to go to the nearer one.
  function restingPlace(instant, line) {
    const { anchor } = line
    if (unit === 'month' || unit === 'year') return moveTime(anchor, unit, nearestStep(instant, line), place)
    const passed = instant - anchor
    if (unit === 'minute' || unit === 'hour') return anchor + Math.round(passed / 60000) * 60000
    return moveTime(anchor, 'day', Math.round(passed / 86400000), place)
  }

  function startDrag(event) {
    if (event.button || disabled) return
    event.currentTarget.setPointerCapture(event.pointerId)
    halt()
    motion.current = { drag: { x: event.clientX, position: live.current.position } }
  }

  function drag(event) {
    const from = motion.current?.drag
    if (from) show(from.position - (event.clientX - from.x) / TICK)
  }

  function endDrag() {
    if (!motion.current?.drag) return
    motion.current = { goal: Math.round(live.current.position) }
    animate()
  }

  function moveAnchor(instant) {
    clearTimeout(holdTimer.current)
    halt()
    live.current = { anchor: instant, position: 0, reached: null }
    asked.current = 0
    setState(live.current)
  }

  function changeUnit(next) {
    if (next === unit) return
    const instant = instantAt(live.current.position)
    const moving = Boolean(motion.current)
    moveAnchor(instant)
    setUnit(next)
    if (moving) onStop(instant)
  }

  // The chart was calculated for another moment, not from here.
  const shownStart = useRef(start)
  useEffect(() => {
    if (shownStart.current === start) return
    shownStart.current = start
    moveAnchor(start.instant)
  }, [start])

  // A release cannot be noticed after the person has gone to another window or tab.
  const latestRelease = useRef(release)
  latestRelease.current = release
  useEffect(() => {
    const stop = () => latestRelease.current()
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
      clearTimeout(holdTimer.current)
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [])
  useEffect(() => { if (disabled) latestRelease.current() }, [disabled])

  const { anchor, position, reached } = state
  const steps = Math.round(position)
  const shown = reached === null ? moveTime(anchor, unit, steps, place) : restingPlace(reached, state)
  const local = localTime(shown, place)
  const arrow = { unit, disabled, onPress: press, onRelease: release, onStep: step }
  const link = 'py-1.5 underline underline-offset-2 text-slate-300 hover:text-slate-100 disabled:opacity-40'

  return (
    <div role="group" aria-label="Timeline" className="mt-3">
      <div className="flex items-center">
        <Arrow direction={-1} {...arrow}/>
        <div className="flex-1 min-w-0 cursor-grab active:cursor-grabbing select-none" style={{ touchAction: 'pan-y' }}
          onPointerDown={startDrag} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <div className="text-center text-[13px] text-slate-100 whitespace-nowrap">
            {label && <span className="mr-2 text-[10px] tracking-[0.15em] uppercase text-slate-400">{label}</span>}{WEEKDAYS[new Date(local).getUTCDay()]} {dateName(local)} · {clockOf(local)}
          </div>
          <Ruler local={localTime(reached ?? shown, place)} unit={unit} aside={reached === null ? position - steps : 0}/>
        </div>
        <Arrow direction={1} {...arrow}/>
      </div>
      <div className="relative sm:static flex flex-wrap items-center justify-center gap-x-5 gap-y-1 mt-1 text-[11px]">
        <div role="group" aria-label="Size of one step" className="flex rounded-full border border-slate-500/60 p-0.5">
          {Object.entries(UNITS).map(([value, { label }]) => (
            <button key={value} type="button" aria-pressed={unit === value} onClick={() => changeUnit(value)}
              className={'px-2.5 py-1 rounded-full text-[11px] tracking-[0.08em] uppercase transition-colors ' + (unit === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-x-4">
          <EventJump label="Eclipse" what="eclipse" disabled={disabled || searching} onJump={direction => onEvent('eclipse', direction)}>
            <Dropdown center id="eclipse-panel" text="Eclipse" buttonLabel="Choose an eclipse by year" panelLabel="Eclipses of a year" panelClass="w-[19rem]" disabled={disabled}>
              {close => <EclipseList instant={shown} place={place} brightness={brightness} disabled={disabled} load={loadEclipses}
                onPick={eclipse => { close(); onPickEclipse(eclipse) }}/>}
            </Dropdown>
          </EventJump>
          <EventJump label="Comet" what="passage of a comet by the Sun" disabled={disabled || searching} onJump={direction => onEvent('comet', direction)}>
            <Dropdown center id="comet-passages" text="Comet" buttonLabel="Choose a comet" panelLabel="Comets by the Sun" panelClass="w-[19rem]" disabled={disabled}>
              {close => <CometPassages instant={shown} brightness={brightness} disabled={disabled} load={loadComets}
                onPick={(comet, passage) => { close(); onPickComet(comet, passage) }}/>}
            </Dropdown>
          </EventJump>
          <EventJump label="Season" what="solstice or equinox" disabled={disabled || searching} onJump={direction => onEvent('season', direction)}/>
          <button type="button" disabled={disabled} onClick={onNow} className={link}>Now</button>
          <button type="button" disabled={disabled || !onReturn} onClick={onReturn} className={link} title={label ? 'Back to the moment the transits began with' : 'Back to the moment the chart was calculated for'}>Back to start</button>
        </div>
      </div>
    </div>
  )
}
