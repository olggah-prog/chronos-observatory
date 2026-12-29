import { useEffect, useRef, useState } from 'react'
import { greatPeriods, loadStyle, nakshatraOf, partAt, partsOf, signOf } from '../utils/jyotish'
import { dateName } from '../utils/calendar'
import { localTime } from '../utils/time'
import BesideWindow, { PICTURE } from './BesideWindow'
import JyotishChart from './JyotishChart'
import { t } from '../i18n'

const SETTLE = 400 // ms: the wheel comes to rest first
const NONE = []
const nothing = () => {}
const nameOf = name => ({ NNode: 'Rahu', SNode: 'Ketu' }[name] || name)

/** The chart in the manner of Jyotish in the small window; a click opens the large one. `birth`, `day`, `nakshatras` and `load` are as in JyotishWindow. */
export default function JyotishBeside({ birth, day, nakshatras, brightness, load, onOpen, onHide }) {
  const [found, setFound] = useState(null) // { chart, birth }; the last one stays until the next has come
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const latest = useRef(birth)
  latest.current = birth
  const { instant, latitude, longitude } = birth

  useEffect(() => {
    let isOver = false
    const timer = setTimeout(() => {
      const asked = latest.current
      load(asked).then(chart => { if (!isOver) { setFound({ chart, birth: asked }); setFailed(false) } }, () => { if (!isOver) setFailed(true) })
    }, found ? SETTLE : 0)
    return () => {
      isOver = true
      clearTimeout(timer)
    }
  }, [instant, latitude, longitude, tries])

  let picture = null
  let rows = NONE
  if (found) {
    const { chart, birth: born } = found
    const hasAscendant = born.hasTime && born.hasPlace
    const [, moon] = chart.grahas
    const bodies = [
      ...(hasAscendant ? [{ key: 'asc', name: 'ASC', longitude: chart.ascendant }] : []),
      ...chart.grahas.map(({ name, longitude: at, speed }) => ({ key: name, name, longitude: at, backwards: speed < 0 && !name.endsWith('Node') })),
    ].map(body => ({ ...body, sign: signOf(body.longitude) }))
    const { index, pada } = nakshatraOf(moon.longitude)
    const great = greatPeriods(born.instant, chart.dasha)
    const wanted = day ?? Date.now()
    const at = wanted > born.instant && wanted < great.at(-1).end ? wanted : born.instant
    const now = partAt(great, at)
    const within = partAt(partsOf(now), at)
    rows = [
      ['Nakshatra of the Moon', t`${nakshatras[index].name}, quarter ${pada}`],
      [t`Period on ${dateName(localTime(at, born.clock))}`, [now, within].map(({ lord }) => t(nameOf(lord))).join(' · ')],
    ]
    picture = <JyotishChart bare degrees style={loadStyle()} first={signOf(hasAscendant ? chart.ascendant : moon.longitude)} inside={bodies} outside={NONE} chosen={null} lit={NONE}
      elongation={born.hasTime ? ((moon.longitude - chart.grahas[0].longitude) % 360 + 360) % 360 : undefined} brightness={brightness} onChoose={nothing} label=""/>
  }
  return (
    <BesideWindow inRow title={birth.name ? t`Jyotish · ${birth.name}` : 'Jyotish'} label="Jyotish chart" more="Open the large chart" onOpen={onOpen} onHide={onHide}>
      <button type="button" onClick={onOpen} title="Open the large chart" className={'block w-full max-w-[20rem] mx-auto aspect-square hover:brightness-110 ' + PICTURE}>
        {picture ? <span aria-hidden="true" className="absolute inset-0 pointer-events-none [&_*]:!pointer-events-none">{picture}</span>
          : <span role="status" className="text-[11px] text-slate-300">{failed ? 'Could not calculate this chart.' : 'Calculating…'}</span>}
      </button>
      {failed && <div className="mt-2 text-center"><button type="button" onClick={() => setTries(tries + 1)} className="text-[11px] text-slate-200 underline underline-offset-2 hover:text-white">Try again</button></div>}
      <dl className="mt-3 space-y-1 text-[11px]">
        {rows.map(([name, value]) => <div key={name} className="flex justify-between gap-3"><dt className="text-slate-400">{name}</dt><dd className="text-end text-slate-100">{value}</dd></div>)}
      </dl>
    </BesideWindow>
  )
}
