import { kindOfDay, span, temperatures } from '../utils/weather'
import WeatherIcon from './WeatherIcon'

/** The weather in one word beside the date and the city. A click opens the window with the rest. `weather` is from useWeather(). */
export default function WeatherMark({ weather, pressed, onClick }) {
  const answer = weather.state === 'ready' ? weather.answer : null
  const warmth = answer && temperatures(answer)
  const { icon, words } = answer ? kindOfDay(answer) : {}
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed} title={words || 'The weather of this day'}
      className={'shrink-0 flex items-center gap-2 px-1 py-1.5 text-xs text-slate-200 underline-offset-[6px] hover:text-white ' + (pressed ? 'underline' : 'hover:underline')}>
      <WeatherIcon icon={icon} className="w-[18px] h-[18px]"/>
      <span className="whitespace-nowrap tabular-nums" dir={warmth ? 'ltr' : undefined}>{warmth ? span(warmth.low, warmth.high) : 'Weather'}</span>
    </button>
  )
}
