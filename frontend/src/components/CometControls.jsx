import { cometColor } from '../utils/comets'
import CometGlyph from './CometGlyph'
import Dropdown from './Dropdown'
import Switch from './Switch'

/**
 * Which comets stand on the wheel. `comets` are all those with a reliable orbit at the moment of the chart;
 * `choice` is { bright, chosen, visited }, see shownComets(): whether bright ones appear by themselves while they are near,
 * and the ids of those that are always there.
 */
export default function CometControls({ comets, choice, onChange, brightness }) {
  const { bright, chosen } = choice
  const toggle = id => onChange({ ...choice, chosen: chosen.includes(id) ? chosen.filter(item => item !== id) : [...chosen, id] })
  return (
    <Dropdown id="comet-panel" text="Comets" buttonLabel="Choose comets" panelLabel="Comets shown on the wheel" panelClass="w-80 max-w-full">
      <Switch on={bright} onChange={on => onChange({ ...choice, bright: on })}>
        <span className="text-left tracking-[0.04em] normal-case">Bright comets, while they are near</span>
      </Switch>
      <div className="mt-1 pt-2 pb-1 border-t border-white/10 text-[9px] tracking-[0.2em] text-slate-500 uppercase">Always show</div>
      <div className="max-h-[45vh] overflow-y-auto">
        {comets.map(comet => (
          <div key={comet.id} className="flex items-center gap-2">
            <Switch on={chosen.includes(comet.id)} onChange={() => toggle(comet.id)}>
              <CometGlyph size={16} color={cometColor(brightness)}/>
              <span className="text-left tracking-[0.04em] normal-case">{comet.name}</span>
            </Switch>
            <span className="ml-auto text-[10px] tabular-nums text-slate-500">{comet.magnitude === null ? '' : `mag ${comet.magnitude.toFixed(0)}`}</span>
          </div>
        ))}
        {!comets.length && <p className="py-1 text-[11px] text-slate-400">No comet of the catalogue has a reliable orbit for this date.</p>}
      </div>
      <a href="/comets" className="block mt-2 pt-2 pb-1 border-t border-white/10 text-[11px] text-slate-300 underline underline-offset-2 hover:text-slate-100">All comets, orbits and history</a>
    </Dropdown>
  )
}
