import { useState } from 'react'
import { cometColor, switchComet } from '../utils/comets'
import Choice from './Choice'
import CometGlyph from './CometGlyph'
import CometPassages from './CometPassages'
import Dropdown from './Dropdown'
import PageLink from './PageLink'
import Switch from './Switch'
import { t } from '../i18n'

const PARTS = [
  { value: 'dates', label: 'By date', hint: 'Go to the time when a comet was nearest to the Sun' },
  { value: 'wheel', label: 'On the wheel', hint: 'Switch comets on and off' },
]

/**
 * Everything about comets: the way to their page, the dates to go to and which of them stand on the wheel.
 * `comets` are all those with a reliable orbit at the moment of the chart, `shown` those that are on the wheel now; for `choice` see shownComets().
 * `passages` are the properties of CometPassages, except the brightness; without them the chart cannot be moved in time.
 * `noneHere` says that comets have no place on this wheel.
 */
export default function CometControls({ comets, shown, choice, onChange, passages, noneHere, brightness }) {
  const [part, setPart] = useState('dates')
  const isShown = id => shown.some(comet => comet.id === id)
  return (
    <Dropdown id="comet-panel" text="Comets" buttonLabel="Comets" panelLabel="Comets" panelClass="w-80 max-w-full">
      {close => <>
        <div className="mb-1 pb-1 border-b border-white/10"><PageLink href="/comets" name="All comets" about="Their orbits and history"/></div>
        {passages && <div className="flex py-1.5"><Choice name="Comets" options={PARTS} value={part} onChange={setPart}/></div>}
        {noneHere ? <p className="py-1 text-[11px] text-slate-400">Comets are shown with transits, not with progressions and solar arcs.</p> : passages && part === 'dates' ? <CometPassages {...passages} brightness={brightness} onPick={(...comet) => { close(); passages.onPick(...comet) }}/> : <>
          <Switch on={choice.bright} onChange={on => onChange({ ...choice, bright: on })}>
            <span className="text-start tracking-[0.04em] normal-case">Bright comets appear by themselves</span>
          </Switch>
          <div className="mt-1 pt-2 pb-1 border-t border-white/10 text-[9px] tracking-[0.2em] text-slate-500 uppercase">On the wheel at this time</div>
          <div className="max-h-[45vh] overflow-y-auto">
            {comets.map(comet => (
              <div key={comet.id} className="flex items-center gap-2">
                <Switch on={isShown(comet.id)} onChange={() => onChange(switchComet(choice, comet, !isShown(comet.id)))}>
                  <CometGlyph size={16} color={cometColor(brightness)}/>
                  <span className="text-start tracking-[0.04em] normal-case">{comet.name}</span>
                </Switch>
                <span className="ms-auto text-[10px] tabular-nums text-slate-500">{comet.magnitude === null ? '' : t`mag ${comet.magnitude.toFixed(0)}`}</span>
              </div>
            ))}
            {!comets.length && <p className="py-1 text-[11px] text-slate-400">No comet of the catalogue has a reliable orbit for this date.</p>}
          </div>
        </>}
      </>}
    </Dropdown>
  )
}
