import { useEffect, useRef, useState } from 'react'
import { FIRST_YEAR, LAST_YEAR, isRealDate, isoOf, midnightOf, partsOf } from '../utils/calendar'
import { t } from '../i18n'

// Five plain text boxes instead of the browser's own date and time field: Safari restarts or
// replaces a number there while it is still being typed.
const PARTS = [
  { name: 'day', label: 'Day', length: 2, placeholder: 'DD', width: 'w-5', after: '.' },
  { name: 'month', label: 'Month', length: 2, placeholder: 'MM', width: 'w-5', after: '.' },
  { name: 'year', label: 'Year', length: 4, placeholder: 'YYYY', width: 'w-9' },
  { name: 'hour', label: 'Hour', length: 2, placeholder: 'HH', width: 'w-5 ms-auto', after: ':' },
  { name: 'minute', label: 'Minute', length: 2, placeholder: 'MM', width: 'w-5' },
]
const MIDDAY = { hour: '12', minute: '00' }
const EMPTY = { day: '', month: '', year: '', era: 'AD', hour: '', minute: '' }

const split = value => value ? partsOf(value) : EMPTY
const yearOf = ({ year, era }) => era === 'BC' ? 1 - year : +year

const isComplete = draft => PARTS.every(part => draft[part.name].length === part.length)

// The part that cannot be right, and why.
function findProblem(draft) {
  const { day, month, hour, minute } = draft
  const year = yearOf(draft)
  if (+month < 1 || +month > 12) return { part: 'month', text: 'The month is a number from 01 to 12.' }
  if (!+draft.year) return { part: 'year', text: 'There was no year 0: 1 BC was followed by 1 AD.' }
  if (year < FIRST_YEAR || year > LAST_YEAR) return { part: 'year', text: t`The years go from ${1 - FIRST_YEAR} BC to ${LAST_YEAR} AD.` }
  if (year === 1582 && +month === 10 && +day > 4 && +day < 15) return { part: 'day', text: 'The days from 5 to 14 October 1582 were left out when the calendar changed.' }
  if (!isRealDate(year, +month, +day)) return { part: 'day', text: 'There is no such day in this month.' }
  if (+hour > 23) return { part: 'hour', text: 'The hour is a number from 00 to 23.' }
  if (+minute > 59) return { part: 'minute', text: 'The minutes are a number from 00 to 59.' }
  return null
}

function join(draft) {
  if (!isComplete(draft) || findProblem(draft)) return ''
  return isoOf(midnightOf(yearOf(draft), +draft.month, +draft.day) + (draft.hour * 60 + +draft.minute) * 60000)
}

// A whole date copied from elsewhere, with or without a time: 1990-05-20T14:30 or 20.05.1990 14:30.
function parsePasted(text) {
  const time = String.raw`(?:[T,\s]+(\d{1,2}):(\d{2}))?`
  const iso = text.trim().match(new RegExp(String.raw`^(\d{4})-(\d{1,2})-(\d{1,2})${time}`))
  const dayFirst = text.trim().match(new RegExp(String.raw`^(\d{1,2})[./-](\d{1,2})[./-](\d{4})${time}`))
  if (!iso && !dayFirst) return null
  const [first, month, last, hour, minute] = (iso || dayFirst).slice(1)
  const [year, day] = iso ? [first, last] : [last, first]
  const parts = { day: day.padStart(2, '0'), month: month.padStart(2, '0'), year, era: 'AD' }
  return hour ? { ...parts, hour: hour.padStart(2, '0'), minute } : parts
}

/** `value` is a local time such as 1990-05-20T14:30, in the terms of utils/calendar.js; `onChange` gets '' while it is not a whole, real one.
 *  With `timeUnknown` there are only boxes for the day, and the time is midday; to turn it off, empty the value too. */
export default function DateTimeFields({ label = 'Date and local time', value, timeUnknown = false, onChange, className }) {
  const [draft, setDraft] = useState(() => split(value))
  const [inUse, setInUse] = useState(false)
  const latest = useRef(draft) // up to date also between two events of one key press
  const inputs = useRef({})
  const movedOn = useRef(false) // the cursor has just gone to the next box by itself

  // Only a time set from outside is written into the boxes, never the one being typed.
  useEffect(() => {
    if (!value || value === join(latest.current)) return
    latest.current = split(value)
    setDraft(latest.current)
  }, [value])

  // Midday stands in for an unknown time. The page empties the value when the time is to be entered after all.
  useEffect(() => {
    const { hour, minute } = latest.current
    if (timeUnknown) {
      if (hour !== MIDDAY.hour || minute !== MIDDAY.minute) update(MIDDAY)
    }
    else if (!value) update({ hour: '', minute: '' })
  }, [timeUnknown])

  const parts = timeUnknown ? PARTS.slice(0, 3) : PARTS
  const complete = isComplete(draft)
  const problem = complete ? findProblem(draft) : null
  useEffect(() => {
    for (const { name, length } of parts) {
      const short = draft[name] && draft[name].length < length
      inputs.current[name].setCustomValidity(
        problem?.part === name ? problem.text : short && name === 'year' ? 'Enter the year as four digits, for example 1990.' : ''
      )
    }
  })

  function update(parts) {
    latest.current = { ...latest.current, ...parts }
    setDraft(latest.current)
    onChange(join(latest.current))
  }

  function goTo(index) {
    const input = inputs.current[PARTS[index]?.name]
    if (!input) return
    input.focus()
    input.select()
  }

  function handleChange(event, index) {
    const { name, length } = PARTS[index]
    const typed = event.target.value
    let digits = typed.replace(/\D/g, '')
    // One more digit in a full box starts the number again, so no key press is lost.
    if (digits.length > length) digits = (event.nativeEvent.data || '').replace(/\D/g, '') || digits
    digits = digits.slice(0, length)
    movedOn.current = false
    const added = digits !== latest.current[name] || /\d/.test(event.nativeEvent.data || '')
    update({ [name]: digits })
    // A dot, a space or the like ends the number early.
    const ended = digits && /[^\d]$/.test(typed)
    if (ended || (added && digits.length === length)) {
      goTo(index + 1)
      movedOn.current = !ended && index < PARTS.length - 1
    }
  }

  function handleKeyDown(event, index) {
    if (event.key === 'Tab' && !event.shiftKey && movedOn.current) event.preventDefault() // already in the next box
    if (event.key === 'Backspace' && !event.target.value && index) {
      event.preventDefault()
      goTo(index - 1)
    }
    if (event.key.length > 1 && event.key !== 'Shift') movedOn.current = false
  }

  function handlePaste(event) {
    const parts = parsePasted(event.clipboardData.getData('text'))
    if (!parts) return
    event.preventDefault()
    update(timeUnknown ? { ...parts, ...MIDDAY } : parts)
  }

  // A short year is taken as it is only with BC: with AD, 90 is more likely meant to be 1990.
  function handleBlur({ name, length }) {
    movedOn.current = false
    const digits = latest.current[name]
    if (digits && digits.length < length && (length === 2 || latest.current.era === 'BC')) update({ [name]: digits.padStart(length, '0') })
  }

  function changeEra() {
    const { year, era } = latest.current
    update(era === 'BC' ? { era: 'AD' } : { era: 'BC', year: year && year.padStart(4, '0') })
  }

  return (
    <div role="group" aria-label={label} onFocus={()=>setInUse(true)}
      onBlur={e=>{ if (!e.currentTarget.contains(e.relatedTarget)) setInUse(false) }}>
      <div dir="ltr" className={className + ' flex items-center focus-within:border-white/40'}>
        {parts.map((part, index) => (
          <span key={part.name} className="contents">
            <input ref={node=>{inputs.current[part.name] = node}} required type="text" inputMode="numeric" autoComplete="off"
              aria-label={part.label} placeholder={part.placeholder} value={draft[part.name]}
              onChange={e=>handleChange(e, index)} onKeyDown={e=>handleKeyDown(e, index)} onPaste={handlePaste}
              onFocus={e=>e.target.select()} onClick={e=>e.target.select()} onBlur={()=>handleBlur(part)}
              className={part.width + ' shrink-0 p-0 text-center tabular-nums bg-transparent rounded-sm outline-none focus:bg-white/15 placeholder:text-slate-600'}/>
            {part.name === 'year' && (
              <button type="button" onClick={changeEra} aria-label={t`Era: ${draft.era}`} title="Click to change between AD and BC (before our era)"
                className="shrink-0 ms-1 px-1 rounded-sm text-[10px] text-slate-300 bg-white/10 hover:bg-white/20 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40">
                {draft.era}
              </button>
            )}
            {part.after && <span aria-hidden="true" className="text-slate-500">{part.after}</span>}
          </span>
        ))}
        {timeUnknown && <span className="ms-auto text-slate-500">no time</span>}
      </div>
      {problem && !inUse && <span role="status" className="block text-[10px] text-amber-200 mt-1">{problem.text}</span>}
    </div>
  )
}
