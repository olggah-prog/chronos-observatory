import { useEffect, useState } from 'react'
import CometGlyph from './components/CometGlyph'
import CometOrbit from './components/CometOrbit'
import CometTimeline from './components/CometTimeline'
import PageHeader from './components/PageHeader'
import { usePhone } from './hooks/usePhone'
import { clockOf } from './utils/calendar'
import { CATEGORIES, QUALITY, cometColor, cosmogramAt, recordDate, shortDate, utcDate } from './utils/comets'
import { t } from './i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const FIRST_COMET = '1P'
const PANEL = 'border border-white/10 rounded p-4 bg-white/[0.025]'
const TITLE = 'text-[10px] tracking-[0.25em] text-slate-500 uppercase'
const LINK = 'underline underline-offset-2 hover:text-slate-100'

const QUALITY_TITLE = {
  measured: 'Measured',
  linked: 'Calculated from another return',
  predicted: 'Predicted',
  reconstructed: 'Reconstructed',
}

const CONFIDENCE = {
  certain: 'Certain',
  probable: 'Probable',
  possible: 'Possible',
  unidentified: 'Not identified',
}

async function get(path, params, signal) {
  const response = await fetch(`${API_BASE}/api/${path}${params ? '?' + new URLSearchParams(params) : ''}`, { signal })
  const payload = await response.json()
  if (!response.ok) throw new Error(typeof payload.detail === 'string' ? payload.detail : 'The server could not answer')
  return payload
}

function useData(path, params) {
  const key = path + JSON.stringify(params || {})
  const [state, setState] = useState({ key: null, data: null, error: '' })
  useEffect(() => {
    const request = new AbortController()
    get(path, params, request.signal)
      .then(data => { if (!request.signal.aborted) setState({ key, data, error: '' }) })
      .catch(err => { if (!request.signal.aborted) setState({ key, data: null, error: err.message }) })
    return () => request.abort()
  }, [key])
  return state.key === key ? state : { data: null, error: '' }
}

function Rows({ rows }) {
  return (
    <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[12px] leading-snug">
      {rows.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-slate-300">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function CometList({ comets, chosen, onChoose }) {
  return Object.entries(CATEGORIES).map(([category, title]) => {
    const list = comets.filter(comet => comet.category === category)
    return list.length > 0 && (
      <div key={category} className="mb-4">
        <div className={TITLE + ' mb-1'}>{title}</div>
        {list.map(comet => (
          <button key={comet.id} type="button" aria-current={comet.id === chosen || undefined} onClick={() => onChoose(comet.id)}
            className={'w-full px-2 py-1.5 flex items-baseline gap-2 rounded text-start text-[12px] hover:bg-white/10 ' + (comet.id === chosen ? 'bg-white/10 text-white' : 'text-slate-300')}>
            <span className="truncate">{comet.name}</span>
            <span className="ms-auto shrink-0 text-[10px] tabular-nums text-slate-500">{comet.passages.length > 1 ? t`${comet.passages.length} returns` : shortDate(comet.passages[0].perihelion_utc)}</span>
          </button>
        ))}
      </div>
    )
  })
}

// On a phone the whole catalogue would push the comet itself off the screen.
function CometSelect({ comets, chosen, onChoose, records }) {
  return (
    <select value={chosen} onChange={event => onChoose(event.target.value)} aria-label="Catalogue of comets" className="w-full bg-[#091321] border border-white/15 rounded px-3 py-2.5 text-slate-100">
      {!comets.some(comet => comet.id === chosen) && chosen !== RECORDS && <option value={chosen}/>}
      {Object.entries(CATEGORIES).map(([category, title]) => (
        <optgroup key={category} label={t(title)}>
          {comets.filter(comet => comet.category === category).map(comet => <option key={comet.id} value={comet.id}>{comet.name}</option>)}
        </optgroup>
      ))}
      <option value={RECORDS}>All historical records · {records}</option>
    </select>
  )
}

const au = value => value == null ? null : t`${value.toFixed(value < 0.1 ? 4 : 3)} × Earth to Sun`

function years(value) {
  if (!value) return null
  return value < 1000 ? t`${value.toFixed(value < 100 ? 2 : 0)} years` : t`About ${Number(value.toPrecision(2)).toLocaleString('en-US')} years`
}

function Record({ record, mansions }) {
  const { identification } = record
  return (
    <li data-record={record.id} className="py-4 border-t border-white/10">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[13px] text-slate-100">{recordDate(record.date)}</span>
        <span className="text-[12px] text-slate-400">{record.region}{record.region !== record.civilization && ` · ${record.civilization}`}</span>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-slate-300">{record.description}</p>
      {record.quote && <blockquote className="mt-2 ps-3 border-s border-white/20 text-[12px] leading-relaxed text-slate-400">“{record.quote}”</blockquote>}
      <div className="mt-2">
        <Rows rows={[
          ['Called', record.original_name.text ? `${record.original_name.text}, “${t(record.original_name.meaning)}”` : `“${t(record.original_name.meaning)}”`],
          ['Lunar mansions', record.positions?.filter(place => place.lunar_mansion).map(place => {
            const mansion = mansions[place.lunar_mansion - 1]
            return t`${mansion.pinyin} ${mansion.chinese}, from ${mansion.leading_star} (${mansion.number} of 28)`
          }).join('; ')],
          ['Seen for', record.duration_days && t`${record.duration_days} days`],
          ['Source', t(record.primary_source.work) + (record.primary_source.passage ? `, ${t(record.primary_source.passage)}` : '')],
          ['Which comet', `${t(CONFIDENCE[identification.confidence])}: ${t(identification.by)}`],
          ['Note', record.note],
          ['Read in', record.read_in.map((source, i) => <span key={source.url}>{i > 0 && '; '}<a href={source.url} target="_blank" rel="noreferrer" className={LINK}>{source.title}</a></span>)],
        ]}/>
      </div>
    </li>
  )
}

function Comet({ id, mansions }) {
  const { data: comet, error } = useData('comet', { comet: id })
  const [picked, setPicked] = useState(null)
  useEffect(() => setPicked(null), [id])
  if (error) return <p className="text-red-300 text-xs">{error}</p>
  if (!comet) return <p className="py-24 text-center text-[11px] tracking-[0.2em] uppercase text-slate-500">Calculating…</p>

  // Opens with the last return that has been measured, not with a prediction.
  const chosen = picked ?? Math.max(comet.passages.findLastIndex(({ quality }) => quality === 'measured'), 0)
  const passage = comet.passages[chosen]
  const { elements } = passage
  const exact = passage.quality !== 'reconstructed'
  const load = async (start, end, signal) => {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    return (await get('comet/track', { comet: id, start: iso(start), end: iso(end) }, signal)).points
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CometGlyph size={44} color={cometColor(0)}/>
        <div>
          <h2 className="text-lg text-white">{comet.name}</h2>
          <div className="text-[12px] text-slate-400">{comet.designation} · {CATEGORIES[comet.category]}</div>
        </div>
        <a href={cosmogramAt(passage.perihelion_utc, comet.id)} className="sm:ms-auto px-4 py-2 rounded border border-slate-400/30 text-[11px] text-slate-100 hover:bg-white/10">Show on the cosmogram, {shortDate(passage.perihelion_utc)}</a>
      </div>

      <section className={PANEL}>
        <div className={TITLE + ' mb-2'}>Through time</div>
        <div className="overflow-x-auto"><CometTimeline comet={comet} chosen={chosen} onChoose={setPicked}/></div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-500">
          {comet.passages.length > 1 && (
            <label className="flex items-center gap-2 text-slate-400">Nearest to the Sun
              <select value={chosen} onChange={event => setPicked(Number(event.target.value))} className="bg-[#091321] border border-white/15 rounded px-2 py-1.5 text-slate-200">
                {comet.passages.map((item, i) => <option key={item.perihelion_utc} value={i}>{shortDate(item.perihelion_utc)}</option>)}
              </select>
            </label>
          )}
          <span>● measured</span><span>○ calculated or reconstructed</span><span>◌ predicted</span><span>❘ historical record</span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className={PANEL}>
          <div className={TITLE + ' mb-3'}>Orbit</div>
          <CometOrbit passage={passage} load={load}/>
        </section>
        <div className="space-y-6">
          <section className={PANEL}>
            <div className={TITLE + ' mb-3'}>{QUALITY_TITLE[passage.quality]}</div>
            <p className="mb-3 text-[12px] text-slate-400">{QUALITY[passage.quality]}. The numbers are for the day nearest to the Sun; planets change them with time.{passage.note && ` ${passage.note}`}</p>
            <Rows rows={[
              ['Discovered', comet.discovery],
              ['Observed since', comet.first_observation && t`${comet.first_observation} (the first observation used for the orbit)`],
              ['Nearest to the Sun', exact ? t`${utcDate(passage.perihelion_utc)}, ${clockOf(Date.parse(passage.perihelion_utc))} UTC` : utcDate(passage.perihelion_utc)],
              ['Distance then', au(elements.q)],
              ['Kind of orbit', comet.orbit_class],
              ['Period', years(elements.period_years)],
              ['Eccentricity', elements.e.toFixed(exact ? 6 : 3)],
              ['Inclination', `${elements.i.toFixed(exact ? 3 : 1)}°${elements.i > 90 ? t(', against the planets') : ''}`],
              ['Half of the long axis', elements.a > 0 ? au(elements.a) : elements.e > 1 ? 'None: the orbit is not closed' : 'Too close to a parabola to tell'],
              ['Observations used', passage.observations],
              ['What became of it', comet.fate],
              ['Source', <a key="s" href={comet.source.url} target="_blank" rel="noreferrer" className={LINK}>{comet.source.title}</a>],
            ]}/>
          </section>
          <section className={PANEL}>
            <div className={TITLE + ' mb-3'}>Calculated</div>
            <Rows rows={[
              ['Nearest to the Earth', t`${utcDate(passage.closest_approach_utc)}, ${passage.closest_approach_au.toFixed(exact ? 3 : 2)} × Earth to Sun`],
              ['Brightest', passage.brightest_magnitude !== null && t`Magnitude ${passage.brightest_magnitude.toFixed(0)}, estimated by a formula; real comets differ`],
              ['Brightest, as reported', comet.reported_magnitude && <span key="m">Magnitude {comet.reported_magnitude.value.toFixed(1)} (<a href={comet.reported_magnitude.source.url} target="_blank" rel="noreferrer" className={LINK}>{comet.reported_magnitude.source.title}</a>)</span>],
              ['Note', comet.photometry_note],
              ['Could be seen', passage.visibility.map(({ from_utc, to_utc }) => t`${utcDate(from_utc)} to ${utcDate(to_utc)}`).join('; ') || (comet.photometry ? 'Not with the naked eye, by the formula' : 'Not calculated: there is no reliable formula for the brightness of this comet')],
            ]}/>
          </section>
        </div>
      </div>

      {comet.records.length > 0 && (
        <section className={PANEL}>
          <div className={TITLE}>Historical records · {comet.records.length}</div>
          <p className="mt-2 mb-3 text-[12px] text-slate-400">Dates are in the Julian calendar. The names in the sources are kept apart from modern star names.</p>
          <ol>{comet.records.map(record => <Record key={record.id} record={record} mansions={mansions}/>)}</ol>
        </section>
      )}
    </div>
  )
}

const RECORDS = 'records' // chosen instead of a comet

export default function CometsPage() {
  const { data: list, error } = useData('comets')
  const { data: history } = useData('comets/records')
  const [chosen, setChosen] = useState(() => new URLSearchParams(window.location.search).get('comet') || FIRST_COMET)

  function choose(id) {
    setChosen(id)
    window.history.replaceState(null, '', '/comets?' + new URLSearchParams({ comet: id }))
  }

  const phone = usePhone()
  const known = list?.comets.some(comet => comet.id === chosen) || chosen === RECORDS
  return (
    <main className="min-h-screen pb-[env(safe-area-inset-bottom)] text-slate-100" style={{ background: 'radial-gradient(ellipse at 50% 30%, #101b29 0%, #070e18 54%, #03070d 100%)' }}>
      <PageHeader title="COMETS" note="JPL orbits"/>
      <div className="max-w-7xl mx-auto px-5 py-6">
        {error && <p className="text-red-300 text-xs">{error}</p>}
        {list && history && (
          <div className="grid grid-cols-1 lg:grid-cols-[17rem_minmax(0,1fr)] gap-8 items-start">
            {phone ? <CometSelect comets={list.comets} chosen={chosen} onChoose={choose} records={history.records.length}/> : <nav aria-label="Catalogue of comets" className="max-h-64 lg:max-h-none overflow-y-auto">
              <CometList comets={list.comets} chosen={chosen} onChoose={choose}/>
              <button type="button" aria-current={chosen === RECORDS || undefined} onClick={() => choose(RECORDS)}
                className={'w-full px-2 py-1.5 rounded text-start text-[12px] hover:bg-white/10 ' + (chosen === RECORDS ? 'bg-white/10 text-white' : 'text-slate-300')}>All historical records · {history.records.length}</button>
            </nav>}
            {!known ? <p className="text-[12px] text-slate-400">This comet is not in the catalogue. Choose one from the list.</p>
              : chosen !== RECORDS ? <Comet key={chosen} id={chosen} mansions={history.lunar_mansions}/>
                : <section className={PANEL}>
                  <div className={TITLE}>Historical records · {history.records.length}</div>
                  <p className="mt-2 mb-3 text-[12px] leading-relaxed text-slate-400">Comets as people of different civilizations wrote them down. Dates are in the Julian calendar. That a comet and an event on Earth stand together in time does not mean that one caused the other.</p>
                  <ol>{history.records.map(record => <Record key={record.id} record={record} mansions={history.lunar_mansions}/>)}</ol>
                  <div className={TITLE + ' pt-5 mb-3 border-t border-white/10'}>Names in the sources</div>
                  <Rows rows={history.terms.map(term => [term.name, `${term.meaning}${term.modern ? t`. Now: ${term.modern}` : ''}`])}/>
                </section>}
          </div>
        )}
      </div>
    </main>
  )
}
