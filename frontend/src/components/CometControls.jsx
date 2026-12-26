import { cometColor, switchComet } from '../utils/comets'
import CometGlyph from './CometGlyph'
import Dropdown from './Dropdown'
import Switch from './Switch'

/**
 * Which comets stand on the wheel. `comets` are all those with a reliable orbit at the moment of the chart,
 * `shown` those that are on the wheel now; for `choice` see shownComets().
 */
export default function CometControls({ comets, shown, choice, onChange, brightness }) {
  const isShown = id => shown.some(comet => comet.id === id)
  return (
    <Dropdown id="comet-panel" text="Comets" buttonLabel="Choose comets" panelLabel="Comets shown on the wheel" panelClass="w-80 max-w-full">
      <Switch on={choice.bright} onChange={on => onChange({ ...choice, bright: on })}>
        <span className="text-left tracking-[0.04em] normal-case">Bright comets appear by themselves</span>
      </Switch>
      <div className="mt-1 pt-2 pb-1 border-t border-white/10 text-[9px] tracking-[0.2em] text-slate-500 uppercase">On the wheel at this time</div>
      <div className="max-h-[45vh] overflow-y-auto">
        {comets.map(comet => (
          <div key={comet.id} className="flex items-center gap-2">
            <Switch on={isShown(comet.id)} onChange={() => onChange(switchComet(choice, comet, !isShown(comet.id)))}>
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
