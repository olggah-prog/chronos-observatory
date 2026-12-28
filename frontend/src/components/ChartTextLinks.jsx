import { useEffect, useRef, useState } from 'react'
import { copyText, saveText } from '../utils/chartText'

const LINK = 'py-1.5 underline underline-offset-2 hover:text-slate-100'
const SAID_FOR = 2500 // ms

/** The chart as text, in a file or ready to be put somewhere. `make()` gives { name, text } of what is on the wheel now. */
export default function ChartTextLinks({ make }) {
  const [said, setSaid] = useState('')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  function save() {
    const { name, text } = make()
    saveText(name, text)
  }

  async function copy() {
    const done = await copyText(make().text)
    clearTimeout(timer.current)
    setSaid(done ? 'Copied' : 'Could not copy')
    timer.current = setTimeout(() => setSaid(''), SAID_FOR)
  }

  // The answer stands in the place of the link, which keeps its width.
  return (
    <div className="flex flex-wrap justify-center gap-x-5 mt-2 text-[11px] text-slate-300">
      <button type="button" onClick={save} className={LINK}>Download as text</button>
      <span className="grid justify-items-center">
        <button type="button" onClick={copy} className={LINK + ' [grid-area:1/1]' + (said ? ' opacity-0' : '')}>Copy as text</button>
        <span role="status" className="[grid-area:1/1] self-center pointer-events-none text-slate-100">{said}</span>
      </span>
    </div>
  )
}
