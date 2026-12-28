import Dropdown from './Dropdown'
import { ORBS } from '../utils/orbs'
import { t } from '../i18n'

const look = on => 'rounded-full border text-[11px] tracking-[0.08em] transition-colors ' + (on ? 'border-slate-300/60 bg-slate-300/30 text-slate-100' : 'border-transparent text-slate-300 hover:border-slate-500/60 hover:text-slate-100')

/** Sets how far from exact an aspect can be. With `hasUsual` there is also null, an orb of its own for each kind of aspect. */
export default function OrbChoice({ value, hasUsual, onChange }) {
  return (
    <Dropdown atLeft id="orb-panel" buttonLabel="Choose the orb" panelLabel="Orb" panelClass="w-60"
      text={<>{t('Orb')} <span className="text-white">{value ? `${value}°` : t('Usual')}</span></>}>
      <div className="grid grid-cols-6 gap-1">
        {ORBS.map(orb => (
          <button key={orb} type="button" title={t`Show aspects up to ${orb}° from exact`} aria-pressed={value === orb} onClick={() => onChange(orb)} className={'py-1.5 ' + look(value === orb)}>{orb}°</button>
        ))}
      </div>
      {hasUsual && <div className="mt-2 pt-2 border-t border-white/10">
        <button type="button" aria-pressed={!value} onClick={() => onChange(null)} className={'px-3 py-1.5 uppercase ' + look(!value)}>Usual</button>
        <p className="mt-1 px-1 text-[11px] leading-relaxed text-slate-400">Conjunction 10°, opposition 8°, trine and square 6°, sextile 4°</p>
      </div>}
    </Dropdown>
  )
}
