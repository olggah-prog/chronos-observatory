import { useEffect, useRef, useState } from 'react'
import { addUnits, inRange, localTime, moveTime, unitStart } from '../utils/time'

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
const CLICK_TIME = 1000 // ms: the longest the wheel takes for a single step
const TICK = 10 // pixels between two marks of the ruler
const TICKS_ASIDE = 34
const EDGES = 'linear-gradient(to right, transparent, #000 36px, #000 calc(100% - 36px), transparent)' // no dates cut in half

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clock = date => date.toISOString().slice(11, 16)
const dayMonth = date => `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`

// The text at a long mark of the ruler, or nothing for a short one.
function markLabel(date, unit) {
  if (unit === 'minute') return date.getUTCMinutes() % 10 ? null : clock(date)
  if (unit === 'hour') return date.getUTCHours() % 12 ? null : date.getUTCHours() ? clock(date) : dayMonth(date)
  if (unit === 'day') return date.getUTCDay() === 1 ? dayMonth(date) : null
  if (unit === 'week') { // the first Monday of a month
    if (date.getUTCDate() > 7) return null
    return date.getUTCMonth() ? MONTHS[date.getUTCMonth()] : String(date.getUTCFullYear())
  }
  if (unit === 'month') return date.getUTCMonth() ? null : String(date.getUTCFullYear())
  return date.getUTCFullYear() % 10 ? null : String(date.getUTCFullYear())
}

function Ruler({ local, unit, aside }) {
  const { start, passed } = unitStart(local, unit)
  const marks = []
  for (let i = -TICKS_ASIDE; i <= TICKS_ASIDE; i++) {
    const time = addUnits(start, unit, i)
    const label = markLabel(new Date(time), unit)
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

/**
 * Moves the chart through time. `start` ({ instant }) is where it stands; a new object puts the line there.
 * `isBehind()` says that the wheel has yet to begin the latest step.
 * `onMove(instant, stepTime)` is called for every step on the way, with the time in ms for the wheel to get there, 0 for as fast as it can;
 * `onStop(instant)` when the line has come to rest.
 */
export default function Timeline({ start, place, disabled, isBehind, onMove, onStop, onNow, onReturn }) {
  const [unit, setUnit] = useState('hour')
  // The line is `position` steps away from the anchor; it is a whole number when at rest.
  const [state, setState] = useState({ anchor: start.instant, position: 0 })
  const live = useRef(state) // the same, up to date between two frames
  const motion = useRef(null) // { goal }, { direction } or { drag }
  const frame = useRef(0)

  const instantAt = position => moveTime(live.current.anchor, unit, Math.round(position), place)

  function stepTime() {
    if (motion.current.drag) return 0
    const held = 1000 / UNITS[unit].speed
    return motion.current.direction ? held : Math.min(held, CLICK_TIME)
  }

  // Says whether the line could go there.
  function show(position) {
    const before = Math.round(live.current.position)
    const instant = instantAt(position)
    if (!inRange(instant)) return false
    live.current = { ...live.current, position }
    setState(live.current)
    if (Math.round(position) !== before) onMove(instant, stepTime())
    return true
  }

  function halt() {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    motion.current = null
  }

  function rest() {
    halt()
    live.current = { ...live.current, position: Math.round(live.current.position) }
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
        if (!skip && Math.round(next) !== Math.round(position) && isBehind()) next = position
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
      motion.current = { direction }
      animate()
    }, HOLD_AFTER)
  }

  function release() {
    clearTimeout(holdTimer.current)
    if (!motion.current?.direction) return
    motion.current = { goal: Math.round(live.current.position) } // the wheel is already going there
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
    live.current = { anchor: instant, position: 0 }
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

  const steps = Math.round(state.position)
  const local = localTime(moveTime(state.anchor, unit, steps, place), place)
  const date = new Date(local)
  const arrow = { unit, disabled, onPress: press, onRelease: release, onStep: step }
  const link = 'py-1.5 underline underline-offset-2 text-slate-300 hover:text-slate-100 disabled:opacity-40'

  return (
    <div role="group" aria-label="Timeline" className="mt-3">
      <div className="flex items-center">
        <Arrow direction={-1} {...arrow}/>
        <div className="flex-1 min-w-0 cursor-grab active:cursor-grabbing select-none" style={{ touchAction: 'pan-y' }}
          onPointerDown={startDrag} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <div className="text-center text-[13px] text-slate-100 whitespace-nowrap">
            {WEEKDAYS[date.getUTCDay()]} {dayMonth(date)} {date.getUTCFullYear()} · {clock(date)}
          </div>
          <Ruler local={local} unit={unit} aside={state.position - steps}/>
        </div>
        <Arrow direction={1} {...arrow}/>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 mt-1 text-[11px]">
        <div role="group" aria-label="Size of one step" className="flex rounded-full border border-slate-500/60 p-0.5">
          {Object.entries(UNITS).map(([value, { label }]) => (
            <button key={value} type="button" aria-pressed={unit === value} onClick={() => changeUnit(value)}
              className={'px-2.5 py-1 rounded-full text-[11px] tracking-[0.08em] uppercase transition-colors ' + (unit === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-x-4">
          <button type="button" disabled={disabled} onClick={onNow} className={link}>Now</button>
          <button type="button" disabled={disabled || !onReturn} onClick={onReturn} className={link} title="Back to the moment the chart was calculated for">Back to start</button>
        </div>
      </div>
    </div>
  )
}
