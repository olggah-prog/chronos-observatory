import { useEffect, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import Choice from './Choice'

const PLACES = [
  { value: 'whole', label: 'Whole screen' },
  { value: 'top', label: 'Top half' },
  { value: 'bottom', label: 'Bottom half' },
]

// Where on the screen a view is.
function Place({ where }) {
  return (
    <svg viewBox="0 0 12 18" aria-hidden="true" className="shrink-0 w-3 h-[18px]" fill="none" stroke="currentColor" strokeWidth="1">
      <rect x="0.5" y="0.5" width="11" height="17" rx="2"/>
      <rect x="2.5" y={where === 'bottom' ? 9.5 : 2.5} width="7" height={where === 'whole' ? 13 : 6} fill="currentColor" stroke="none"/>
    </svg>
  )
}

function Row({ name, about, pressed, disabled, onClick, children }) {
  return (
    <button type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick} className={'w-full min-h-12 py-2.5 flex items-center gap-3 text-start disabled:opacity-40 ' + (pressed ? 'text-white' : 'text-slate-300')}>
      <span className="flex-1 min-w-0">
        <span className={'block text-[13px] tracking-[0.04em] underline-offset-4 ' + (pressed ? 'underline decoration-slate-500' : '')}>{name}</span>
        {about && <span className="block mt-0.5 text-[11px] leading-snug text-slate-400">{about}</span>}
      </span>
      {children}
    </button>
  )
}

const Group = ({ name, children }) => (
  <section className="mt-6 first:mt-0">
    <h2 className="pb-2 border-b border-white/20 text-[10px] tracking-[0.25em] uppercase text-slate-400">{name}</h2>
    {children}
  </section>
)

/**
 * All that a phone's screen can show, sliding in from the side. `charts` are the kinds of chart and `views` what can stand on the screen: { id, name, about, pressed, disabled, where }.
 * `place` is the part of the screen to begin with, and `onView(id, place)` puts a view there. `children` are the settings at the end.
 */
export default function PhoneMenu({ charts, views, place: first, brightness, onChart, onView, onClose, children }) {
  const dialog = useRef(null)
  const [place, setPlace] = useState(first)
  useEffect(() => { dialog.current.showModal() }, [])
  const close = () => dialog.current.close()
  return (
    <dialog ref={dialog} aria-label="Menu" onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }}
      style={neutralPart(brightness)} className="phone-menu m-0 ms-auto p-0 w-[86vw] max-w-sm h-[100dvh] max-h-none border-s border-white/15 bg-[#0b1726] text-slate-100 backdrop:bg-black/60">
      <div className="h-full overflow-y-auto overscroll-contain px-5 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] tracking-[0.25em] uppercase text-slate-300">Synchro Observatory</span>
          <button type="button" onClick={close} aria-label="Close" className="-me-3 w-11 h-11 flex items-center justify-center text-slate-300">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        {views && <Group name="On the screen">
          <div className="phone-places flex pt-3 pb-1"><Choice name="Part of the screen" options={PLACES} value={place} onChange={setPlace}/></div>
          <div className="sheet-list">{views.map(({ id, name, about, where, disabled }) => (
            <Row key={id} name={name} about={about} pressed={Boolean(where)} disabled={disabled} onClick={() => { close(); onView(id, place) }}>{where && <Place where={where}/>}</Row>
          ))}</div>
        </Group>}
        {charts && <Group name="Kind of chart">
          <div className="sheet-list">{charts.map(({ id, name, about, pressed, disabled }) => <Row key={id} name={name} about={about} pressed={pressed} disabled={disabled} onClick={() => { close(); onChart(id) }}/>)}</div>
        </Group>}
        <Group name="Settings">{children}</Group>
      </div>
    </dialog>
  )
}
