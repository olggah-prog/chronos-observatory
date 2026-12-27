import { useEffect, useRef, useState } from 'react'
import LanguageChoice from './components/LanguageChoice'
import { dateName, localOf, clockOf } from './utils/calendar'
import { FIELDS, addFromFile, chartAddress, chartsAsFile, deleteChart, knownDate, lifeYears, loadCharts } from './utils/people'
import { language, t } from './i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const SEARCH_DELAY_MS = 200
const TITLE = 'text-[10px] tracking-[0.25em] text-slate-500 uppercase'
const LINK = 'underline underline-offset-2 hover:text-slate-100 disabled:opacity-40'
const ROW = 'border-b border-white/[0.06] grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_9.5rem_5.5rem] items-center gap-x-4'
const TRANSITS = 'text-right text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100'

// The list of the server for this search; `more()` adds the next part to it.
function usePeople(query, field, withTime) {
  const [state, setState] = useState({ people: [], more: false, status: 'loading' })
  const request = useRef(null)

  async function load(start) {
    request.current?.abort()
    const { signal } = request.current = new AbortController()
    setState(before => ({ ...before, status: 'loading' }))
    try {
      const params = new URLSearchParams({ q: query, start, lang: language, with_time: withTime, ...(field && { field }) })
      const response = await fetch(`${API_BASE}/api/people?${params}`, { signal })
      if (!response.ok) throw new Error('Search failed')
      const { people, more } = await response.json()
      setState(before => ({ people: start ? [...before.people, ...people] : people, more, status: 'done' }))
    } catch {
      if (!signal.aborted) setState(before => ({ ...before, status: 'failed' }))
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(0), query ? SEARCH_DELAY_MS : 0)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
    }
  }, [query, field, withTime])

  return { ...state, loadMore: () => load(state.people.length) }
}

// Nobody knows the date of birth, so there is a chart for each date that has been proposed.
function PersonWithProposedDates({ person: { name, matched_name, life, description, proposed } }) {
  return (
    <li className="border-b border-white/[0.06] py-2.5">
      <span className="block text-[14px] text-slate-100">{name}{matched_name && <span className="text-slate-400"> · {matched_name}</span>}</span>
      <span className="block text-[11px] text-slate-400">{life} · {description}</span>
      <p className="mt-1.5 text-[11px] text-slate-400">The date of birth is not known. These dates have been proposed; each has its own chart:</p>
      <ul className="mt-1 pl-3 border-l border-white/10">
        {proposed.map(({ id, birth, by, why }) => (
          <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-4">
            <a href={chartAddress(id)} title={t`Chart for ${knownDate(birth)}`} className="min-w-0 py-1.5 sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] hover:bg-white/[0.04]">
              <span className="block text-[12px] text-slate-200">{knownDate(birth)}</span>
              <span className="block text-[11px] leading-relaxed text-slate-400">{by}<span className="block text-slate-500">{why}</span></span>
            </a>
            <a href={chartAddress(id, true)} title={t`Today’s planets around the chart for ${knownDate(birth)}`} className={TRANSITS}>Transits</a>
          </li>
        ))}
      </ul>
    </li>
  )
}

function Person({ person }) {
  const { id, name, matched_name, description, field, birth, precision, time_known } = person
  const text = (
    <>
      <span className="block text-[14px] text-slate-100">{name}{matched_name && <span className="text-slate-400"> · {matched_name}</span>}</span>
      <span className="block text-[11px] text-slate-400 truncate">{lifeYears(person)} · {description || FIELDS[field]}</span>
    </>
  )
  // The planets of a whole month or year are not one chart, so there is none.
  const exact = precision === 'day'
  return (
    <li className={ROW}>
      {exact ? <a href={chartAddress(id)} title={t`Chart of ${name}`} className="min-w-0 py-2.5 hover:bg-white/[0.04]">{text}</a> : <div className="min-w-0 py-2.5 opacity-60">{text}</div>}
      <span className="hidden sm:block text-[11px] text-slate-400">{knownDate(birth)}<span className="block text-slate-500">{!exact ? 'day not known, no chart' : time_known ? 'time known' : ''}</span></span>
      {exact ? <a href={chartAddress(id, true)} title={t`Today’s planets around the chart of ${name}`} className={TRANSITS}>Transits</a> : <span className="sm:hidden text-[11px] text-slate-500">no chart</span>}
    </li>
  )
}

// Charts saved in this browser. Browsers may clear what a site has stored, so they can also be kept as a file.
function MyCharts() {
  const [charts, setCharts] = useState(loadCharts)
  const [deleting, setDeleting] = useState(null)
  const [note, setNote] = useState('')
  const picker = useRef(null)

  function download() {
    const address = URL.createObjectURL(chartsAsFile(charts))
    Object.assign(document.createElement('a'), { href: address, download: 'my-charts.json' }).click()
    setTimeout(() => URL.revokeObjectURL(address), 10000)
  }

  async function upload(event) {
    const [file] = event.target.files
    event.target.value = ''
    if (!file) return
    try {
      const added = await addFromFile(file)
      setNote(added ? t`Added: ${added}` : 'All charts of this file are here already.')
    } catch {
      setNote('No charts could be read from this file.')
    }
    setCharts(loadCharts())
  }

  return (
    <section aria-label="My charts" className="border border-white/10 rounded p-4 bg-white/[0.025]">
      <h2 className={TITLE}>My charts{charts.length > 0 && ` · ${charts.length}`}</h2>
      {charts.length > 0 && (
        <ul className="mt-2">
          {charts.map(({ id, name, datetime, timeUnknown, place }) => (
            <li key={id} className="py-2.5 border-b border-white/[0.06]">
              <a href={chartAddress(id)} className="block text-[14px] text-slate-100 hover:text-white">{name}</a>
              <div className="text-[11px] text-slate-400">{dateName(localOf(datetime))}{timeUnknown ? '' : `, ${clockOf(localOf(datetime))}`} · {place}</div>
              <div className="mt-1 flex gap-4 text-[11px] text-slate-400">
                <a href={chartAddress(id, true)} className={LINK}>Transits</a>
                {deleting === id ? <>
                  <span className="text-slate-300">Delete for good?</span>
                  <button type="button" onClick={() => { deleteChart(id); setDeleting(null); setCharts(loadCharts()) }} className={LINK}>Yes</button>
                  <button type="button" onClick={() => setDeleting(null)} className={LINK}>{t('No@answer')}</button>
                </> : <button type="button" onClick={() => setDeleting(id)} className={LINK}>Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
        {charts.length ? 'Kept only in this browser; nobody else sees them. The browser may clear them, so keep a copy in a file.'
          : <>To add one, enter a birth on the <a href="/cosmogram" className={LINK}>cosmogram</a> and press “Save this chart”. It stays in this browser; nobody else sees it.</>}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
        {charts.length > 0 && <button type="button" onClick={download} className={LINK}>Save to a file</button>}
        <button type="button" onClick={() => picker.current.click()} className={LINK}>Add from a file</button>
        <input ref={picker} type="file" accept=".json,application/json" onChange={upload} className="hidden" aria-label="File with charts"/>
      </div>
      {note && <p role="status" className="mt-2 text-[11px] text-slate-300">{note}</p>}
    </section>
  )
}

export default function PeoplePage() {
  const [text, setText] = useState('')
  const [field, setField] = useState('')
  const [withTime, setWithTime] = useState(false)
  const query = text.trim()
  const { people, more, status, loadMore } = usePeople(query, field, withTime)
  const chip = on => 'px-3 py-1 rounded-full border text-[11px] ' + (on ? 'border-slate-300/60 bg-slate-300/20 text-slate-100' : 'border-white/10 text-slate-400 hover:text-slate-200')
  return (
    <main className="min-h-screen text-slate-100" style={{ background: 'radial-gradient(ellipse at 50% 30%, #101b29 0%, #070e18 54%, #03070d 100%)' }}>
      <header className="max-w-7xl mx-auto px-5 py-5 flex items-center justify-between border-b border-white/10">
        <div>
          <div className="text-[10px] tracking-[0.38em] text-slate-300 uppercase">Synchro Observatory</div>
          <h1 className="text-xl sm:text-2xl tracking-[0.18em] text-white mt-1">PEOPLE</h1>
          <p className="text-[9px] tracking-[0.2em] text-slate-500 uppercase mt-1">Birth charts from open sources</p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row items-end sm:items-center gap-x-5 gap-y-1">
          <LanguageChoice/>
          <a href="/cosmogram" className="text-[9px] tracking-[0.18em] text-slate-500 hover:text-slate-200 uppercase whitespace-nowrap">← Cosmogram</a>
        </div>
      </header>
      <div className="max-w-7xl mx-auto px-5 py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem] gap-8 items-start">
        <section aria-label="People">
          <input type="search" value={text} autoFocus autoComplete="off" spellCheck="false" aria-label="Name" placeholder="Type a name, in English or Russian"
            onChange={event => setText(event.target.value)} className="w-full bg-[#091321] border border-white/15 rounded px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-white/40"/>
          <div role="group" aria-label={t('Field@people')} className="mt-3 flex flex-wrap gap-1.5">
            {[['', 'All'], ...Object.entries(FIELDS)].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={field === value} onClick={() => setField(value)} className={chip(field === value)}>{label}</button>
            ))}
            <button type="button" aria-pressed={withTime} onClick={() => setWithTime(!withTime)} className={chip(withTime) + ' sm:ml-auto'}>Birth time known</button>
          </div>
          <ul className="mt-3" aria-busy={status === 'loading'}>{people.map(person => person.proposed.length ? <PersonWithProposedDates key={person.id} person={person}/> : <Person key={person.id} person={person}/>)}</ul>
          <p role="status" className="mt-4 text-[12px] text-slate-400">
            {status === 'failed' ? 'The list is not available right now. Try again a little later.'
              : status === 'loading' && !people.length ? 'Searching…'
                : status === 'done' && !people.length ? 'Nobody found. Try the last name alone, or another spelling.' : ''}
          </p>
          {more && <button type="button" disabled={status === 'loading'} onClick={loadMore} className="px-4 py-2 rounded border border-slate-400/30 text-[11px] text-slate-100 hover:bg-white/10 disabled:opacity-40">Show more</button>}
        </section>
        <div className="space-y-5">
          <MyCharts/>
          <p className="px-1 text-[11px] leading-relaxed text-slate-500">
            People: <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer" className={LINK}>Wikidata</a>, CC0. Birth times: <a href="https://opengauquelin.org/" target="_blank" rel="noreferrer" className={LINK}>Open Gauquelin Database</a>, CC BY-SA 4.0. Where the time is not known, the chart has no Ascendant or houses.
          </p>
        </div>
      </div>
    </main>
  )
}
