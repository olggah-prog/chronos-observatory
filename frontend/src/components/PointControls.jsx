import { POINT_FACTS } from '../data/facts'
import { neutral } from '../utils/brightness'
import { HORIZON_POINTS, POINT_COLOR } from '../utils/points'
import AstroGlyph from './AstroGlyph'
import Choice from './Choice'
import Dropdown from './Dropdown'
import Switch from './Switch'

const LILITHS = [
  { value: false, label: 'Mean', hint: 'The usual one: the far end of the Moon’s orbit, evened out over time' },
  { value: true, label: 'True', hint: 'The far end of the orbit at this very moment; up to 30° from the mean one' },
]

/**
 * Switches for the calculated points of astrology. For `choice` see shownPoints(). `noHorizon` is the reason
 * why there is no Ascendant now, if there is none. `onShow(name)` is called when a point is switched on.
 */
export default function PointControls({ choice, onChange, onShow, noHorizon, brightness }) {
  const { shown, trueLilith } = choice
  function toggle(name, on) {
    onChange({ ...choice, shown: on ? [...shown, name] : shown.filter(item => item !== name) })
    if (on) onShow(name)
  }
  const row = name => {
    const disabled = Boolean(noHorizon) && HORIZON_POINTS.includes(name)
    return (
      <Switch key={name} on={shown.includes(name) && !disabled} disabled={disabled} onChange={on => toggle(name, on)}>
        <AstroGlyph name={name} size={18} color={neutral(POINT_COLOR, brightness)}/>
        <span className="text-start tracking-[0.04em] normal-case">{POINT_FACTS[name].title}</span>
      </Switch>
    )
  }
  return (
    <Dropdown id="point-panel" text="Points" buttonLabel="Choose calculated points" panelLabel="Calculated points shown on the wheel" panelClass="w-72 max-w-full">
      <p className="pt-1 pb-2 text-[11px] leading-relaxed text-slate-400">Calculated by astrologers. Nothing stands in the sky at these places.</p>
      {row('Lilith')}
      {shown.includes('Lilith') && <div className="flex ps-9 pb-1"><Choice name="Kind of Lilith" options={LILITHS} value={trueLilith} onChange={value => { onChange({ ...choice, trueLilith: value }); onShow('Lilith') }}/></div>}
      {row('Selena')}
      <div className="mt-2 pt-1 border-t border-white/10">
        {noHorizon && <p className="pt-1 text-[11px] leading-relaxed text-slate-400">{noHorizon}</p>}
        {HORIZON_POINTS.map(row)}
      </div>
      <button type="button" disabled={!shown.length} onClick={() => onChange({ ...choice, shown: [] })}
        className="mt-2 pt-2 pb-1 w-full border-t border-white/10 text-start text-[10px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:text-slate-600 disabled:no-underline">
        Hide all
      </button>
    </Dropdown>
  )
}
