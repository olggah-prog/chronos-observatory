import { useMemo, useState } from 'react'
import CosmogramWheel from './components/CosmogramWheel'
import { PLANET_META, ZODIAC_META } from './utils/planets'

const API_BASE = import.meta.env.VITE_API_URL || ''

const HOUSE_SYSTEMS = [
  {value:'P',label:'Placidus'},
  {value:'W',label:'Whole Sign'},
  {value:'A',label:'Equal'},
  {value:'K',label:'Koch'},
  {value:'R',label:'Regiomontanus'},
  {value:'C',label:'Campanus'},
]

const HOUSE_SYSTEM_LABELS = Object.fromEntries(HOUSE_SYSTEMS.map(item => [item.value, item.label]))

function formatOffset(minutes) {
  const sign = minutes >= 0 ? '+' : '-'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const remainder = String(absolute % 60).padStart(2, '0')
  return sign + hours + ':' + remainder
}

function localIso(value, offset) {
  if (!value || !offset) return ''
  return value + ':00' + offset
}

export default function CosmogramPage() {
  const [datetime, setDatetime] = useState('')
  const [utcOffset, setUtcOffset] = useState(() => formatOffset(-new Date().getTimezoneOffset()))
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [houseSystem, setHouseSystem] = useState('P')
  const [data, setData] = useState(null)
  const [selectedPlanet, setSelectedPlanet] = useState('Sun')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const selected = useMemo(
    () => data?.planets.find(p => p.name === selectedPlanet),
    [data, selectedPlanet]
  )

  async function calculate(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({
        dt: localIso(datetime, utcOffset),
        lat: latitude,
        lon: longitude,
        house_system: houseSystem,
      })
      const response = await fetch(API_BASE + '/api/cosmogram?' + params.toString())
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.detail || 'Calculation failed')
      setData(payload)
      setSelectedPlanet('Sun')
    } catch (err) {
      setError(err.message || 'Unable to calculate cosmogram')
    } finally {
      setLoading(false)
    }
  }

  function handleDatetimeChange(value) {
    setDatetime(value)
    if (value) setUtcOffset(formatOffset(-new Date(value).getTimezoneOffset()))
  }

  return (
    <main className="min-h-screen text-slate-100" style={{background:'radial-gradient(ellipse at 50% 30%, #101b29 0%, #070e18 54%, #03070d 100%)'}}>
      <header className="max-w-7xl mx-auto px-5 py-5 flex items-center justify-between border-b border-white/10">
        <div>
          <div className="text-[10px] tracking-[0.38em] text-slate-300 uppercase">Chronos Observatory</div>
          <h1 className="text-xl sm:text-2xl tracking-[0.18em] text-white mt-1">COSMOGRAM</h1>
          <p className="text-[9px] tracking-[0.2em] text-slate-500 uppercase mt-1">Sidereal · Fagan / Bradley · Swiss Ephemeris</p>
        </div>
        <a href="/" className="text-[9px] tracking-[0.18em] text-slate-500 hover:text-slate-200 uppercase">← Real Sky</a>
      </header>

      <div className="max-w-7xl mx-auto px-5 py-5">
        <form onSubmit={calculate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end p-4 rounded border border-white/10 bg-white/[0.025]">
          <label className="block">
            <span className="block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1">Local birth date and time</span>
            <input required type="datetime-local" value={datetime} onChange={e=>handleDatetimeChange(e.target.value)}
              className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200"/>
          </label>
          <label className="block">
            <span className="block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1">UTC offset at birthplace</span>
            <input required type="text" value={utcOffset} onChange={e=>setUtcOffset(e.target.value)}
              pattern="^([+-](0[0-9]|1[0-3]):[0-5][0-9]|[+-]14:00)$" placeholder="+01:00"
              title="Enter the UTC offset in force at the birthplace on that date, for example +02:00."
              className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200"/>
            <span className="block text-[8px] text-slate-600 mt-1">Use the offset valid on that date.</span>
          </label>
          <label className="block">
            <span className="block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1">Latitude</span>
            <input required type="number" step="any" min="-90" max="90" value={latitude} onChange={e=>setLatitude(e.target.value)}
              placeholder="e.g. 54.35" className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200"/>
          </label>
          <label className="block">
            <span className="block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1">Longitude</span>
            <input required type="number" step="any" min="-180" max="180" value={longitude} onChange={e=>setLongitude(e.target.value)}
              placeholder="e.g. 18.65" className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200"/>
          </label>
          <label className="block">
            <span className="block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1">House system</span>
            <select value={houseSystem} onChange={e=>setHouseSystem(e.target.value)}
              className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200">
              {HOUSE_SYSTEMS.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <button disabled={loading} className="px-4 py-2 rounded text-[9px] tracking-[0.2em] uppercase border border-slate-400/30 text-slate-100 hover:bg-white/10 disabled:opacity-40">
            {loading?'Calculating…':'Calculate'}
          </button>
        </form>

        {error && <div className="mt-4 p-3 border border-red-400/20 bg-red-400/5 text-red-300 text-xs">{error}</div>}

        {!data && !error && (
          <div className="text-center py-24 text-slate-600 text-[10px] tracking-[0.25em] uppercase">
            Enter local birth time, UTC offset and birthplace coordinates
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)] gap-8 mt-6 items-start">
            <div className="rounded border border-white/10 bg-black/10 p-2 sm:p-4">
              <CosmogramWheel data={data} selectedPlanet={selectedPlanet} onSelectPlanet={setSelectedPlanet}/>
              <div className="text-center mt-4 text-[8px] tracking-[0.18em] text-slate-600 uppercase">
                {datetime.replace('T', ' ')} UTC{utcOffset} · {HOUSE_SYSTEM_LABELS[data.meta.house_system] || data.meta.house_system} · {data.meta.zodiac}
              </div>
            </div>

            <aside className="space-y-5">
              <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
                <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">Selected body</div>
                {selected && <div className="flex items-center gap-3">
                  <span className="text-3xl" style={{color:PLANET_META[selected.name]?.color,fontFamily:'serif'}}>{PLANET_META[selected.name]?.symbol}</span>
                  <div>
                    <div className="text-sm tracking-widest text-slate-100">{selected.name}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{selected.zodiac_sign} · {selected.longitude.toFixed(4)}°</div>
                    <div className="text-[9px] text-slate-600 mt-1">{selected.retrograde?'Retrograde':'Direct'} · {selected.speed_deg_per_day.toFixed(4)}°/day</div>
                  </div>
                </div>}
              </section>

              <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
                <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">Planets</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {data.planets.map(p=>{
                    const meta=PLANET_META[p.name]
                    const sign=ZODIAC_META.find(s=>s.name===p.zodiac_sign)
                    return <button key={p.name} onClick={()=>setSelectedPlanet(p.name)}
                      className={'text-left flex items-center gap-2 py-1 border-b border-white/[0.04] '+(selectedPlanet===p.name?'text-white':'text-slate-500 hover:text-slate-200')}>
                      <span style={{color:meta?.color,fontFamily:'serif'}}>{meta?.symbol}</span>
                      <span className="text-[9px] tracking-wider truncate">{p.name}</span>
                      <span className="ml-auto text-[9px]" style={{color:sign?.color}}>{p.longitude.toFixed(1)}°</span>
                    </button>
                  })}
                </div>
              </section>

              <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
                <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">Aspects · {data.aspects.length}</div>
                <div className="space-y-2 max-h-64 overflow-auto">
                  {data.aspects.map((a,i)=><div key={i} className="flex items-center justify-between gap-2 text-[9px]">
                    <span className="text-slate-400">{a.planet1} — {a.planet2}</span>
                    <span className="text-slate-300 uppercase tracking-wider">{a.type}</span>
                    <span className="text-slate-600">{a.orb.toFixed(2)}°</span>
                  </div>)}
                  {!data.aspects.length && <div className="text-[9px] text-slate-600">No major aspects within selected orbs.</div>}
                </div>
              </section>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}
