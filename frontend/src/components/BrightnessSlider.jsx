// From black and white on the left, through the usual look in the middle, to bright colours.
export default function BrightnessSlider({ value, onChange }) {
  return (
    <label className="flex items-center gap-2 py-1.5 text-[11px] tracking-[0.12em] uppercase text-slate-100">
      Brightness
      <input type="range" min="-100" max="100" step="5" value={value} onChange={event => onChange(Number(event.target.value))}
        aria-valuetext={value === -100 ? 'Black and white' : value === 0 ? 'Usual colours' : `${value}%`} className="quiet-range"/>
    </label>
  )
}
