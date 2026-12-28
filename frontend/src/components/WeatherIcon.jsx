const CLOUD = 'M7 17.5h10.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8-1A4.3 4.3 0 0 0 7 17.5z'
const HIGH_CLOUD = 'M7 14h10.2a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.8-1A4.3 4.3 0 0 0 7 14z'
const drop = x => `M${x} 16.8l-1.3 3.6`
const flake = x => `M${x} 17v3.4M${x - 1.5} 17.9l3 1.7M${x + 1.5} 17.9l-3 1.7`

const LINES = {
  clear: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2.2v2.3M12 19.5v2.3M2.2 12h2.3M19.5 12h2.3M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6',
  partly: 'M8.6 3.4v1.8M3.2 8.8H5M4.8 5l1.3 1.3M12.4 5l-1.2 1.2M5.6 11.2a3.6 3.6 0 0 1 5.6-4.4M8.4 19.5h8.7a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-.9 3.8 3.8 0 0 0 .3 7.5z',
  cloudy: CLOUD,
  rain: `${HIGH_CLOUD}${drop(8.6)}${drop(12.6)}${drop(16.6)}`,
  snow: `${HIGH_CLOUD}${flake(8)}${flake(12.4)}${flake(16.8)}`,
  sleet: `${HIGH_CLOUD}${drop(8.6)}${flake(12.4)}${drop(17)}`,
  fog: 'M4 8h16M6.5 12H20M4 16h13',
}

/** A drawing of the weather in thin lines: 'clear', 'partly', 'cloudy', 'rain', 'snow', 'sleet' or 'fog'. */
export default function WeatherIcon({ icon, className }) {
  if (!LINES[icon]) return null
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={'shrink-0 ' + className}><path d={LINES[icon]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
}
