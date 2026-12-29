import { useEffect, useRef } from 'react'
import { dateName, dateOf, yearName } from '../utils/calendar'
import { meetingAt, signOf } from '../utils/pairCycle'
import { localTime } from '../utils/time'

/** All meetings of a cycle by years, in a short list that opens at the latest one before `instant`. `onPick(instant)`, if there is one, moves the chart to a meeting. */
export default function MeetingYears({ cycle: { meetings }, cycle, instant, zodiac, clock, onPick }) {
  const list = useRef(null)
  const now = instant < meetings[0].at[0] ? -1 : meetingAt(cycle, instant)
  const yearOf = time => yearName(dateOf(localTime(time, clock)).year)

  useEffect(() => { list.current.parentElement.scrollIntoView({ block: 'nearest' }) }, [])
  useEffect(() => {
    const { scrollTop, clientHeight, children } = list.current
    const { offsetTop, offsetHeight } = children[Math.max(0, now)]
    if (offsetTop < scrollTop || offsetTop + offsetHeight > scrollTop + clientHeight) list.current.scrollTop = offsetTop - (clientHeight - offsetHeight) / 2
  }, [now])

  return (
    <ul ref={list} aria-label="Years of their meetings" className="relative mt-1 mb-2 ms-[4rem] me-2 h-[8.25rem] overflow-y-auto border-s border-white/10 text-[11px] tabular-nums">
      {meetings.map(({ at, time, place }, i) => {
        const [first, last] = [yearOf(at[0]), yearOf(at.at(-1))]
        const longitude = place[zodiac]
        return (
          <li key={time}>
            <button type="button" disabled={!onPick} aria-current={i === now || undefined} title={at.map(one => dateName(localTime(one, clock))).join(', ')} onClick={() => onPick(time)}
              className="w-full px-2 py-[3px] flex justify-between gap-3 text-start text-slate-300 hover:bg-white/10 aria-[current]:bg-white/10 aria-[current]:text-white">
              <span>{first === last ? first : <>{first} – {last}</>}</span>
              <span className="text-slate-400">{signOf(longitude).name} {Math.floor(longitude % 30)}°</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
