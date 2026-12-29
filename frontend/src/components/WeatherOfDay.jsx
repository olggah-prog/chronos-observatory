import { useState } from 'react'
import { t } from '../i18n'
import { useSize } from '../hooks/useSize'
import { clockOf, dateName } from '../utils/calendar'
import { localTime } from '../utils/time'
import { MM_OF_MERCURY, degrees, hourNear, kindOfDay, signed, span, temperatures, windName } from '../utils/weather'
import BesideWindow, { PICTURE } from './BesideWindow'
import OldWeather from './OldWeather'
import PictureWindow from './PictureWindow'
import WeatherHours from './WeatherHours'
import WeatherIcon from './WeatherIcon'

const TITLE = 'Weather of the day'
const LINK = 'underline underline-offset-2 hover:text-slate-100'
const FEW_MEASUREMENTS = Date.UTC(1836, 0, 1) // before that NOAA calls its calculation an experiment
const known = value => value !== null && value !== undefined

const windText = ({ wind, wind_from }) => known(wind_from) ? t`${wind.toFixed(1)} m/s, ${windName(wind_from)}` : t`${wind.toFixed(1)} m/s`
const pressureText = pressure => t`${Math.round(pressure)} hPa (${Math.round(pressure * MM_OF_MERCURY)} mm Hg)`
const waterText = amount => t`${amount.toFixed(1)} mm`
const snowText = depth => depth > 0 && depth < 1 ? t`under ${1} cm` : t`${Math.round(depth)} cm`

/** What the numbers are: a calculation or a forecast. */
function sourceNote({ source, ahead }) {
  if (source === '20CR') return 'Calculated by a weather model from the few measurements of air pressure of that time'
  return source === 'ERA5' ? 'Calculated by a weather model from the measurements of that time' : ahead ? 'Forecast' : 'From the latest forecasts; the final calculation comes about a week later'
}

/** Why there is nothing to show. `isPast` is for days before today. */
function Nothing({ weather, isPast }) {
  const { state, answer, retry } = weather
  const text = 'text-[11px] leading-relaxed text-slate-300'
  if (state === 'loading') return <p role="status" className={text + ' text-slate-400'}>Looking for the weather…</p>
  if (state === 'failed' || answer?.unavailable.length) {
    return <div className={text}><p>The weather archive does not answer now.</p><button type="button" onClick={retry} className={'py-1 ' + LINK}>Try again</button></div>
  }
  return (
    <div className={text + ' space-y-1.5'}>
      <p>{isPast ? 'We have found no records for this day and place.' : 'The forecast reaches 15 days ahead.'}</p>
      {isPast && <p className="text-slate-400">The calculated weather begins in 1806 for the whole Earth. For earlier days there are only measurements of a few places in Europe and America, the oldest from 1706.</p>}
    </div>
  )
}

function Head({ answer }) {
  const { icon, words } = kindOfDay(answer)
  const warmth = temperatures(answer)
  return (
    <div className="flex items-center gap-4">
      <WeatherIcon icon={icon} className="w-11 h-11 text-slate-200"/>
      <div className="min-w-0">
        {warmth && <p className="text-xl leading-7 tabular-nums text-white" dir="ltr">{span(warmth.low, warmth.high)}<span className="text-sm text-slate-400">{' C'}</span></p>}
        {words && <p className="text-[12px] text-slate-300">{words}</p>}
      </div>
    </div>
  )
}

function Hour({ hour, clock }) {
  return (
    <p className="text-[11px] tabular-nums text-slate-300 min-h-[1.5em]">
      {hour && <><span className="text-slate-100">{clockOf(localTime(hour.utc * 1000, clock))}</span>{` · ${degrees(hour.temperature, 1)}`}{known(hour.wind) && <> · {t`wind ${windText(hour)}`}</>}{hour.precipitation > 0 && <> · {waterText(hour.precipitation)}</>}</>}
    </p>
  )
}

/** The picture of the hours with a line that tells of the one that is pointed at. */
function Hours({ calculated, day, instant, clock, width, height }) {
  const [pointed, setPointed] = useState(null)
  return <>
    <WeatherHours calculated={calculated} day={day} instant={instant} clock={clock} width={width} height={height} onPoint={setPointed}/>
    <Hour hour={pointed || (instant === null ? null : hourNear(calculated, instant))} clock={clock}/>
  </>
}

function Row({ name, children }) {
  return <div className="flex justify-between gap-4 py-1 border-b border-white/[0.06]"><dt className="text-slate-400">{name}</dt><dd className="text-end tabular-nums text-slate-100">{children}</dd></div>
}

function DayRows({ day }) {
  return (
    <dl className="mt-3 grid sm:grid-cols-2 gap-x-8 text-[11px]">
      {known(day.mean) && <Row name="Mean temperature">{degrees(day.mean, 1)}</Row>}
      {known(day.precipitation) && <Row name="Rain and snow, as water">{day.precipitation ? waterText(day.precipitation) : 'none'}</Row>}
      {day.snowfall > 0 && <Row name="Of that, snow">{waterText(day.snowfall)}</Row>}
      {known(day.snow_depth_cm) && <Row name="Snow on the ground">{day.snow_depth_cm ? snowText(day.snow_depth_cm) : 'none'}</Row>}
      {known(day.cloud) && <Row name="Clouds">{day.cloud}%</Row>}
      {known(day.cloud_low) && <Row name="Low, middle, high clouds">{`${day.cloud_low}% / ${day.cloud_middle}% / ${day.cloud_high}%`}</Row>}
      {known(day.humidity) && <Row name="Humidity">{day.humidity}%</Row>}
      {known(day.pressure) && <Row name="Pressure at sea level">{pressureText(day.pressure)}</Row>}
      {known(day.wind) && <Row name="Wind">{windText(day)}</Row>}
      {known(day.gust) && <Row name="Strongest gust">{t`${day.gust.toFixed(1)} m/s`}</Row>}
    </dl>
  )
}

/** How far the calculation of the old days can be trusted. */
function Trust({ day, at }) {
  return (
    <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
      {known(day.spread) && <span>{t`80 calculations of this day differ from each other by about ±${day.spread.toFixed(1)}°; the numbers are their mean.`}{' '}</span>}
      <span>Compared with old stations, mostly in North America, the temperature is usually 2 to 3 degrees off, and on one day in ten more than 5.</span>
      {at < FEW_MEASUREMENTS && <span>{' '}{t('Before 1836 there were very few measurements, so take this as a rough picture.')}</span>}
    </p>
  )
}

function HourTable({ calculated, clock }) {
  const every = calculated.step_hours === 1 ? 3 : 1
  const cell = 'py-1 ps-3 text-end tabular-nums whitespace-nowrap'
  const hasGusts = calculated.hours.some(hour => known(hour.gust))
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-[11px] text-slate-200">
        <thead><tr className="text-slate-400">
          {['Time', '°C', 'Humidity', 'hPa', 'Wind, m/s', hasGusts && 'Gusts', 'Clouds', 'mm'].filter(Boolean).map((name, i) => <th key={name} scope="col" className={'font-normal ' + (i ? cell : 'py-1 text-start')}>{name}</th>)}
        </tr></thead>
        <tbody>{calculated.hours.filter((hour, i) => i % every === 0 && hour.temperature !== null).map((hour, i, rows) => {
          // Water fell during the whole time until the next row.
          const from = calculated.hours.indexOf(hour)
          const water = calculated.hours.slice(from, from + every).reduce((sum, item) => sum + (item.precipitation || 0), 0)
          return <tr key={hour.utc} className="border-t border-white/[0.06]">
            <th scope="row" className="py-1 text-start font-normal text-slate-400 tabular-nums">{clockOf(localTime(hour.utc * 1000, clock))}</th>
            <td className={cell}>{signed(hour.temperature)}</td>
            <td className={cell}>{known(hour.humidity) ? `${hour.humidity}%` : '–'}</td>
            <td className={cell}>{known(hour.pressure) ? Math.round(hour.pressure) : '–'}</td>
            <td className={cell}>{known(hour.wind) ? `${hour.wind.toFixed(1)} ${windName(hour.wind_from)}` : '–'}</td>
            {hasGusts && <td className={cell}>{known(hour.gust) ? hour.gust.toFixed(1) : '–'}</td>}
            <td className={cell}>{known(hour.cloud) ? `${hour.cloud}%` : '–'}</td>
            <td className={cell}>{water.toFixed(1)}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
  )
}

const stationName = station => t`${station.name}, ${station.distance_km} km away`

const readingsText = readings => readings.map(value => degrees(value, 1)).join(', ')

function StationShort({ station }) {
  const parts = [
    known(station.low) && known(station.high) ? span(station.low, station.high, 1) : known(station.high) ? t`highest ${degrees(station.high, 1)}` : known(station.low) ? t`lowest ${degrees(station.low, 1)}` : known(station.mean) && t`mean ${degrees(station.mean, 1)}`,
    station.readings && t`thermometer ${readingsText(station.readings)}`,
    station.precipitation === 0 ? t('no rain or snow') : known(station.precipitation) && waterText(station.precipitation),
  ].filter(Boolean)
  return <p>{t`Measured at the station ${stationName(station)}`}: {parts.map((part, i) => <span key={i} className="text-slate-100 tabular-nums whitespace-nowrap">{i ? ' · ' : ''}{part}</span>)}</p>
}

function Station({ station }) {
  return (
    <section className="mt-5">
      <h3 className="text-[11px] text-slate-100">{t`Measured at the station ${stationName(station)}`}{known(station.height) && <span className="text-slate-400">{t`, ${station.height} m above the sea`}</span>}</h3>
      <dl className="mt-1 grid sm:grid-cols-2 gap-x-8 text-[11px]">
        {known(station.high) && <Row name="Highest temperature">{degrees(station.high, 1)}</Row>}
        {known(station.low) && <Row name="Lowest temperature">{degrees(station.low, 1)}</Row>}
        {known(station.mean) && <Row name="Mean temperature">{degrees(station.mean, 1)}</Row>}
        {station.readings && <Row name="Thermometer during the day">{readingsText(station.readings)}</Row>}
        {known(station.precipitation) && <Row name="Rain and snow, as water">{station.trace ? 'a trace' : station.precipitation ? waterText(station.precipitation) : 'none'}</Row>}
        {known(station.new_snow_cm) && <Row name="New snow">{station.new_snow_cm ? snowText(station.new_snow_cm) : 'none'}</Row>}
        {known(station.snow_depth_cm) && <Row name="Snow on the ground">{station.snow_depth_cm ? snowText(station.snow_depth_cm) : 'none'}</Row>}
        {known(station.cloud) && <Row name="Clouds">{station.cloud}%</Row>}
        {known(station.sun_minutes) && <Row name="Sunshine">{t`about ${Math.round(station.sun_minutes / 60)} h`}</Row>}
        {known(station.humidity) && <Row name="Humidity">{station.humidity}%</Row>}
        {known(station.pressure) && <Row name="Pressure at sea level">{pressureText(station.pressure)}</Row>}
        {known(station.wind) && <Row name="Wind">{windText(station)}</Row>}
        {known(station.gust) && <Row name="Strongest gust">{t`${station.gust.toFixed(1)} m/s`}</Row>}
        {station.seen && <Row name="Seen on that day">{station.seen.map(name => t(name)).join(', ')}</Row>}
      </dl>
      {station.usual && <p className="mt-1.5 text-[11px] text-slate-400">{t`Usual there in these days of the year: ${span(station.usual.low, station.usual.high, 1)} (${station.usual.first_year} to ${station.usual.last_year})`}</p>}
    </section>
  )
}

// NOAA asks for these words.
const THANKS = 'Support for the Twentieth Century Reanalysis Project version 3 dataset is provided by the U.S. Department of Energy, Office of Science Biological and Environmental Research (BER), by the National Oceanic and Atmospheric Administration Climate Program Office, and by the NOAA Physical Sciences Laboratory.'

// From tools/build_old_stations.py, but for the first: name, link and licence.
const STATIONS_FROM = {
  GHCN: ['NOAA, GHCN-Daily', 'https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily'],
  AT: ['GeoSphere Austria', 'https://doi.org/10.60669/gs6w-jd70', 'CC BY 4.0'],
  CH: ['MeteoSwiss', 'https://www.meteoswiss.admin.ch/services-and-publications/service/open-data.html', 'CC BY 4.0'],
  CN: ['Png, Chen, Chu & Feng, NUS Republican China Weather Database', 'https://zenodo.org/records/3380868', 'CC BY 4.0'],
  CZ: ['Český hydrometeorologický ústav', 'https://opendata.chmi.cz/', 'CC BY 4.0'],
  DE: ['Deutscher Wetterdienst', 'https://opendata.dwd.de/climate_environment/CDC/', 'CC BY 4.0'],
  FR: ['Météo-France', 'https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes', 'Licence Ouverte 2.0'],
  JP: ['Japan Meteorological Agency', 'https://www.data.jma.go.jp/stats/etrn/', 'PDL 1.0'],
  LA: ['Domínguez-Castro et al. (2017), PANGAEA', 'https://doi.org/10.1594/PANGAEA.871490', 'CC BY 3.0'],
  NL: ['KNMI', 'https://www.knmi.nl/nederland-nu/klimatologie/daggegevens/antieke-waarnemingen', 'CC BY 4.0'],
  SE: ['SMHI', 'https://www.smhi.se/data', 'CC BY 4.0'],
  ST: ['Moberg, Bolin Centre for Climate Research', 'https://doi.org/10.17043/stockholm-historical-daily-temperature-2', 'ODC-By 1.0'],
}
const LICENCES = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'ODC-By 1.0': 'https://opendatacommons.org/licenses/by/1-0/',
  'Licence Ouverte 2.0': 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/', 'PDL 1.0': 'https://www.digital.go.jp/en/resources/open_data/public_data_license_v1.0',
}

const Out = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className={LINK}>{children}</a>

function Sources({ calculated, measured }) {
  return (
    <div className="mt-5 space-y-1 text-[10px] leading-relaxed text-slate-500">
      {calculated && <p>{calculated.at_sea ? t`The numbers are for a square of the sea about ${calculated.square_km} km wide.` : t`The numbers are the mean of a square about ${calculated.square_km} km wide, ${calculated.square_height} m above the sea. In mountains and on the coast the weather can differ within it.`}</p>}
      {calculated && <p>{calculated.source === '20CR'
        ? <Out href="https://psl.noaa.gov/data/20thC_Rean/">NOAA-CIRES-DOE 20th Century Reanalysis V3</Out>
        : calculated.source === 'ERA5'
          ? <>ERA5, <Out href="https://climate.copernicus.eu/">Copernicus Climate Change Service</Out></>
          : <>ECMWF IFS, <Out href="https://www.ecmwf.int/en/forecasts/datasets/open-data">ECMWF</Out></>}, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>{calculated.source !== '20CR' && <> · <Out href="https://open-meteo.com/">Open-Meteo</Out>, CC BY 4.0</>}. <span>Means and sums for the day are ours.</span></p>}
      {calculated?.source === '20CR' && <p dir="ltr">{THANKS}</p>}
      {[...new Set(measured.map(station => station.source))].map(source => {
        const [name, href, licence] = STATIONS_FROM[source]
        return <p key={source}><span>Measurements</span>: <Out href={href}>{name}</Out>{licence && <>, <Out href={LICENCES[licence]}>{licence}</Out></>}{source !== 'GHCN' && <>. <span>Selected and converted by us.</span></>}</p>
      })}
    </div>
  )
}

function LargeWeather({ weather, at, day, instant, isPast, place, clock, brightness, onOld, onClose }) {
  const { answer } = weather
  const { calculated, measured } = answer || {}
  const found = calculated || measured?.length > 0
  return (
    <PictureWindow title={TITLE} note={`${dateName(localTime(at, clock))} · ${place.name}`} label={TITLE} room={200} brightness={brightness} onClose={onClose}>
      {size => (
        <div className="overflow-y-auto overscroll-contain pe-1" style={{ maxHeight: 'calc(100svh - 120px)' }}>
          <p className="float-end text-[11px] text-slate-400"><button type="button" onClick={onOld} className={'py-1 ' + LINK}>By the old books</button></p>
          {!found ? <Nothing weather={weather} isPast={isPast}/> : <>
            <Head answer={answer}/>
            {calculated && <>
              <p className="mt-2 mb-3 text-[11px] text-slate-400">{sourceNote(calculated)}</p>
              <Hours calculated={calculated} day={day} instant={instant} clock={clock} width={size - 14} height={210}/>
              {calculated.source === '20CR' && <Trust day={calculated.day} at={at}/>}
              <DayRows day={calculated.day}/>
              <HourTable calculated={calculated} clock={clock}/>
            </>}
            {measured.map(station => <Station key={station.id} station={station}/>)}
            {answer.unavailable.length > 0 && <p className="mt-3 text-[11px] text-slate-400">One of the weather archives does not answer now.</p>}
            <Sources calculated={calculated} measured={measured}/>
          </>}
        </div>
      )}
    </PictureWindow>
  )
}

function SmallHours(props) {
  const [box, width, height] = useSize()
  return (
    <div ref={box} className={'mt-3 ' + PICTURE} style={{ height: 170 }}>
      <div className="absolute inset-0">{width > 0 && <Hours {...props} width={width} height={height - 20}/>}</div>
    </div>
  )
}

function SmallWeather({ weather, day, instant, isPast, clock, onOpen, onOld, onHide }) {
  const { answer } = weather
  const { calculated, measured } = answer || {}
  const found = calculated || measured?.length > 0
  return (
    <BesideWindow title={TITLE} more={found && 'All about this day'} also={<button type="button" onClick={onOld} className={'inline-block py-1 text-[11px] text-slate-400 ' + LINK}>By the old books</button>} onOpen={onOpen} onHide={onHide}>
      {!found ? <Nothing weather={weather} isPast={isPast}/> : <>
        <Head answer={answer}/>
        {calculated && <>
          <SmallHours calculated={calculated} day={day} instant={instant} clock={clock}/>
          <p className="mt-2 text-[10px] text-slate-500">{sourceNote(calculated)}</p>
        </>}
        {measured.length > 0 && <div className="mt-2 text-[11px] leading-relaxed text-slate-300">{measured.map(station => <StationShort key={station.id} station={station}/>)}</div>}
      </>}
    </BesideWindow>
  )
}

/**
 * The weather on the day of the chart: a small window beside the wheel, if it is `shown`, and a large one, if it is `open`. `weather` is from useWeather() and `day` from weatherDay().
 * `loadOld` asks for what the old systems say, see OldWeather. `instant` is the moment of the chart. With `dayOnly` the hour is not known, and none is marked.
 */
export default function WeatherOfDay({ weather, day, instant, dayOnly, place, clock, brightness, shown, onHide, open, onOpenChange, loadOld }) {
  const [oldOpen, setOldOpen] = useState(false)
  const same = { weather, day, clock, instant: dayOnly ? null : instant, isPast: instant < Date.now() }
  return <>
    {shown && <SmallWeather {...same} onOpen={() => onOpenChange(true)} onOld={() => setOldOpen(true)} onHide={onHide}/>}
    {open && <LargeWeather {...same} at={instant} place={place} brightness={brightness} onOld={() => { onOpenChange(false); setOldOpen(true) }} onClose={() => onOpenChange(false)}/>}
    {oldOpen && <OldWeather load={loadOld} at={instant} clock={clock} place={place} real={weather.answer} brightness={brightness} onClose={() => setOldOpen(false)}/>}
  </>
}
