import { useState } from 'react'
import { dateName } from '../utils/calendar'
import { meetingAt, meetings } from '../utils/greatConjunctions'
import { localTime } from '../utils/time'
import JupiterSaturnWindow from './JupiterSaturnWindow'
import TrigonFigure from './TrigonFigure'
import { t } from '../i18n'

/** The cycle that Jupiter and Saturn have together, small in the card of either. A click opens a large one. `onPick(instant)`, if there is one, moves the chart. */
export default function JupiterSaturn({ instant, zodiac, clock, brightness, onPick }) {
  const [open, setOpen] = useState(false)
  const index = meetingAt(instant)
  const dateOfMeeting = i => dateName(localTime(meetings[i].time, clock))
  const title = 'Meetings of Jupiter and Saturn'
  return (
    <div data-cycle="Jupiter-Saturn" className="mt-4 pt-4 border-t border-white/10 text-center">
      <div className="text-[9px] tracking-[0.2em] text-slate-500 uppercase mb-3">{title}</div>
      <button type="button" onClick={() => setOpen(true)} title="Open the large figure" className="block mx-auto rounded-full hover:brightness-125">
        <TrigonFigure small index={index} zodiac={zodiac} size={200} label={t(title)}/>
      </button>
      <p className="mt-2 text-[11px] text-slate-300 tabular-nums">{t`Last: ${dateOfMeeting(index)}`}{meetings[index + 1] && <> · {t`next: ${dateOfMeeting(index + 1)}`}</>}</p>
      <button type="button" onClick={() => setOpen(true)} className="mt-1 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open their cycle</button>
      {open && <JupiterSaturnWindow instant={instant} zodiac={zodiac} clock={clock} brightness={brightness} onPick={onPick} onClose={() => setOpen(false)}/>}
    </div>
  )
}
