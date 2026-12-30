
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from celestial_events import event_kinds, list_events
from chinese_sky import chinese_sky
from chinese_year import chinese_years, cycle_start
from city_search import city_near, local_utc_offsets, main_city_of_timezone, search_cities
from comet_engine import (
    comet_conjunctions, comet_details, comet_ids, comet_list, comet_track, comets_at, find_perihelion, historical_records, lunar_mansions,
)
from directions import directed_chart, when_directed
from eclipse_earth import eclipse_on_earth
from jyotish import grahas_by_day, jyotish_chart
from mansions import mansions_at
from moments import Moment, parse_local
from names import cities_named, name_birthplace, name_people, name_places, people_named
from people_search import find_people, person_details
from old_weather import old_weather
from planet_cycle import planet_cycle
from real_sky import real_sky
from pleiades import pleiades_years
from periods import ORB as PERIOD_ORB, list_periods
from returns import find_return, list_returns
from risings import heliacal_left_out, list_parans, list_risings
from sky_engine import OUT_OF_CALENDAR, FIRST_MOMENT, LAST_MOMENT, SUPPORTED_ZODIACS, find_eclipse, find_season, list_eclipses, get_sky_snapshot, get_cosmogram_snapshot, moment_when_moved
from synchronies import synchronies
from weather import weather_of_day

app = FastAPI(
    title="Synchro Observatory",
    description="Real-time and historical planetary positions, calculated from data of NASA's JPL.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api")
def root():
    return {"service": "Synchro Observatory", "version": "1.0.0"}


@app.get("/sky")
def sky(
    dt: Optional[str] = Query(
        None,
        description="UTC datetime in ISO 8601 format (e.g. 2026-05-20T12:00:00). Defaults to now.",
    ),
    lat: float = Query(54.35,  description="Observer latitude in decimal degrees."),
    lon: float = Query(18.65,  description="Observer longitude in decimal degrees."),
):
    parsed_dt = None
    if dt:
        try:
            parsed_dt = datetime.fromisoformat(dt)
            if parsed_dt.tzinfo is None:
                parsed_dt = parsed_dt.replace(tzinfo=timezone.utc)
            else:
                parsed_dt = parsed_dt.astimezone(timezone.utc)
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid datetime format: '{dt}'. Use ISO 8601, e.g. 2026-05-20T12:00:00",
            )

    return get_sky_snapshot(parsed_dt, observer_lat=lat, observer_lon=lon)

def _parse_moment(dt: str) -> Moment:
    try:
        moment = Moment.parse(dt)
    except (ValueError, OverflowError):
        raise HTTPException(
            status_code=422,
            detail="Invalid datetime. Use ISO 8601 with timezone, e.g. 1990-05-20T14:30:00+02:00.",
        )
    # The first and last days of the calendar, in every time zone.
    margin = timedelta(days=5)
    if moment + margin < FIRST_MOMENT or LAST_MOMENT + margin < moment:
        raise HTTPException(status_code=422, detail=OUT_OF_CALENDAR)
    return moment


@app.get("/api/cosmogram")
def cosmogram(
    dt: str = Query(..., description="Birth/event datetime in ISO 8601 with a timezone, Gregorian at all times. Years before 1 AD as in -000043 (44 BC)."),
    lat: float = Query(..., ge=-90, le=90, description="Latitude in decimal degrees."),
    lon: float = Query(..., ge=-180, le=180, description="Longitude in decimal degrees."),
    house_system: str = Query("P", min_length=1, max_length=1, description="House system: P Placidus (default), K Koch, R Regiomontanus, C Campanus, A equal, W whole sign."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
    body: Optional[str] = Query(None, description="With turn: answer for the moment when this planet or node has moved by that much."),
    turn: float = Query(0.0, ge=-1080, le=1080, description="Degrees of longitude that body has moved since dt."),
    keep_horizon: bool = Query(False, description="With body: move by whole sidereal days, so that the Ascendant stays."),
    birth: Optional[str] = Query(None, description="With directed: the moment of birth; lat and lon are then the place of birth."),
    directed: Optional[str] = Query(None, description="progressions or solar_arc: adds the birth chart moved on to dt in this way."),
):
    parsed_dt = _parse_moment(dt)
    born = _parse_moment(birth) if birth else None
    if bool(born) != bool(directed):
        raise HTTPException(status_code=422, detail="Give both birth and directed, or neither.")
    try:
        if body and directed:
            parsed_dt = when_directed(born, parsed_dt, directed, body, turn, zodiac)
        elif body:
            parsed_dt = moment_when_moved(parsed_dt, body, turn, zodiac=zodiac, keep_horizon=keep_horizon)
        chart = get_cosmogram_snapshot(
            parsed_dt, observer_lat=lat, observer_lon=lon, house_system=house_system.upper(),
            zodiac=zodiac,
        )
        chart["comets"] = comets_at(Moment.of(parsed_dt).julian_day, zodiac)
        chart["comet_conjunctions"] = comet_conjunctions(chart["comets"], chart["planets"], chart["stars"])
        chart["mansions"] = mansions_at(chart["julian_day"], chart["planets"], zodiac)
        if directed:
            chart["directed"] = directed_chart(born, parsed_dt, directed, lat, lon, zodiac)
        return chart
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/eclipse")
def eclipse(
    dt: str = Query(..., description="Moment to search from, in ISO 8601 with a timezone."),
    backwards: bool = Query(False, description="Search for the previous eclipse instead of the next one."),
):
    """The nearest solar or lunar eclipse anywhere on Earth."""
    try:
        return find_eclipse(_parse_moment(dt), backwards)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/eclipse/earth")
def eclipse_earth(
    dt: str = Query(..., description="Moment within half a day of the greatest eclipse, in ISO 8601 with a timezone."),
):
    """The Sun and Moon during an eclipse, for drawing where on the Earth it is seen."""
    try:
        return eclipse_on_earth(_parse_moment(dt))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/real-sky")
def sky_of_day(dt: str = Query(..., description="Beginning of the 24 hours, in ISO 8601 with a timezone.")):
    """The Sun, Moon, planets and bright comets during a day, for drawing the sky above any place."""
    try:
        return real_sky(_parse_moment(dt))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/chinese-sky")
def chinese_sky_of_year(dt: str = Query(..., description="Beginning of the year, in ISO 8601 with a timezone.")):
    """The Sun, Moon, five planets and bright comets day by day for a year, for drawing them on a Chinese star map."""
    try:
        return chinese_sky(_parse_moment(dt))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/chinese-years")
def sixty_chinese_years(first: int = Query(..., ge=-4016, le=2944, description="A year of the Wood Rat, such as 1984; 0 is 1 BC.")):
    """When sixty Chinese years begin, by the New Year and by the start of spring, and where Jupiter is in its twelve stations."""
    if first != cycle_start(first):
        raise HTTPException(status_code=422, detail="The sixty years must begin with a year of the Wood Rat, such as 1984.")
    return chinese_years(first)


@app.get("/api/pleiades")
def pleiades(
    lat: float = Query(..., ge=-90, le=90, description="Latitude in decimal degrees."),
    lon: float = Query(..., ge=-180, le=180, description="Longitude in decimal degrees."),
):
    """When the Pleiades are seen again, stand highest at midnight, set at dawn and are lost, for every 400th year since 4000 BC."""
    return {"years": pleiades_years(lat, lon)}


@app.get("/api/jyotish")
def jyotish(
    dt: str = Query(..., description="Birth or event datetime in ISO 8601 with a timezone."),
    lat: float = Query(..., ge=-90, le=90, description="Latitude in decimal degrees."),
    lon: float = Query(..., ge=-180, le=180, description="Longitude in decimal degrees."),
):
    """The nine grahas and the Ascendant in the Lahiri zodiac, and where the Vimshottari periods begin."""
    try:
        return jyotish_chart(_parse_moment(dt), lat, lon)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/jyotish/days")
def jyotish_days(
    dt: str = Query(..., description="The first day, in ISO 8601 with a timezone."),
    days: int = Query(64, ge=1, le=100, description="How many days."),
):
    """The nine grahas in the Lahiri zodiac once a day."""
    try:
        return grahas_by_day(_parse_moment(dt), days)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/planet-cycle")
def cycle_of_planet(
    dt: str = Query(..., description="Moment in the middle of the cycle, in ISO 8601 with a timezone."),
    body: str = Query(..., description="Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune or Pluto."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
):
    """The figure that a planet draws around the Earth until it closes, for drawing."""
    try:
        return planet_cycle(_parse_moment(dt), body, zodiac)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/eclipses")
def eclipses(
    start: str = Query(..., description="Beginning of the time to search, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End of it, about a year later at most."),
):
    """All solar and lunar eclipses anywhere on Earth in that time."""
    try:
        return {"eclipses": list_eclipses(_parse_moment(start), _parse_moment(end))}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/parans")
def parans(
    start: str = Query(..., description="Beginning of the time to search, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End of it, two days later at most."),
    lat: float = Query(..., ge=-90, le=90, description="Latitude in decimal degrees."),
    lon: float = Query(..., ge=-180, le=180, description="Longitude in decimal degrees."),
):
    """Planets that rise, culminate or set at the same time as another planet or a star does."""
    try:
        return {"parans": list_parans(_parse_moment(start), _parse_moment(end), lat, lon)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/risings")
def risings(
    start: str = Query(..., description="Beginning of the time to search, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End of it, about a year later at most."),
    lat: float = Query(..., ge=-90, le=90, description="Latitude in decimal degrees."),
    lon: float = Query(..., ge=-180, le=180, description="Longitude in decimal degrees."),
):
    """Heliacal and acronychal risings and settings of planets and stars at a place."""
    try:
        found = list_risings(_parse_moment(start), _parse_moment(end), lat, lon)
        return {"risings": found, "heliacal_left_out": heliacal_left_out(round(lat, 1))}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/season")
def season(
    dt: str = Query(..., description="Moment to search from, in ISO 8601 with a timezone."),
    backwards: bool = Query(False, description="Search for the previous one instead of the next one."),
):
    """The nearest solstice or equinox."""
    try:
        return find_season(_parse_moment(dt), backwards)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/return")
def planet_return(
    birth: str = Query(..., description="Moment of birth, in ISO 8601 with a timezone."),
    body: str = Query(..., description="Sun, Moon or Saturn."),
    dt: str = Query(..., description="Moment to search from, in ISO 8601 with a timezone."),
    backwards: bool = Query(False, description="Search for the previous return instead of the next one."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
):
    """The nearest moment after the birth when the body is back at the place that it had then."""
    try:
        return find_return(_parse_moment(birth), body, _parse_moment(dt), backwards, zodiac)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/returns")
def planet_returns(
    birth: str = Query(..., description="Moment of birth, in ISO 8601 with a timezone."),
    body: str = Query(..., description="Sun, Moon or Saturn."),
    start: str = Query(..., description="Beginning of the time to search, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End of it, about 120 years later at most, and for the Moon a year."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
):
    """All moments of that time, after the birth, when the body is back at the place that it had then."""
    try:
        return {"returns": list_returns(_parse_moment(birth), body, _parse_moment(start), _parse_moment(end), zodiac)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/periods")
def life_periods(
    birth: str = Query(..., description="Moment of birth, in ISO 8601 with a timezone."),
    start: str = Query(..., description="Beginning of the time to look at, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End of it, about 120 years later at most."),
    lat: Optional[float] = Query(None, ge=-90, le=90, description="Latitude of the birthplace; without a place there are no angles."),
    lon: Optional[float] = Query(None, ge=-180, le=180),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
    has_time: bool = Query(True, description="False when the hour of birth is not known: then the Moon and the angles are left out."),
):
    """When Saturn, Uranus, Neptune and Pluto stand in aspect to the planets and angles of a birth chart."""
    try:
        return {"orb": PERIOD_ORB, "periods": list_periods(_parse_moment(birth), _parse_moment(start), _parse_moment(end), lat, lon, zodiac, has_time)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/comets")
def comets():
    """The catalogue of comets, in short."""
    return {"comets": comet_list()}


@app.get("/api/comets/at")
def comets_at_moment(
    dt: str = Query(..., description="Moment in ISO 8601 with a timezone."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
):
    """Where the comets of the catalogue stand; only those with a reliable orbit for this time."""
    if zodiac not in SUPPORTED_ZODIACS:
        raise HTTPException(status_code=422, detail="Unsupported zodiac. Choose sidereal or tropical.")
    return {"comets": comets_at(_parse_moment(dt).julian_day, zodiac)}


@app.get("/api/comets/perihelion")
def perihelion(
    dt: str = Query(..., description="Moment to search from, in ISO 8601 with a timezone."),
    backwards: bool = Query(False, description="Search for the previous one instead of the next one."),
):
    """The nearest passage of a comet of the catalogue at its least distance from the Sun."""
    try:
        return find_perihelion(_parse_moment(dt), backwards)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/comets/records")
def comet_records():
    """Comets in historical sources, with the lunar mansions and star names needed to read them."""
    return {**historical_records(), "lunar_mansions": lunar_mansions()}


# Designations have a slash in them, as in C/1577 V1, so the comet is a parameter.
def _known_comet(comet: str) -> str:
    if comet not in comet_ids():
        raise HTTPException(status_code=404, detail="This comet is not in the catalogue.")
    return comet


@app.get("/api/comet")
def comet_card(comet: str = Query(..., description="Id from /api/comets, e.g. 1P or C/1577 V1.")):
    """All that is known here about a comet: orbit, passages, visibility and historical records."""
    return comet_details(_known_comet(comet))


@app.get("/api/comet/track")
def track(
    comet: str = Query(..., description="Id from /api/comets."),
    start: str = Query(..., description="Beginning, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End, in ISO 8601 with a timezone."),
):
    """The way of the comet and of the Earth around the Sun, for drawing."""
    try:
        return comet_track(_known_comet(comet), _parse_moment(start), _parse_moment(end))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/events")
def events(
    start: str = Query(..., description="Beginning, in ISO 8601 with a timezone."),
    end: str = Query(..., description="End, in ISO 8601 with a timezone."),
    kinds: Optional[str] = Query(None, description="Comma-separated kinds from /api/event-kinds; all by default."),
):
    """Events of the sky and of history in one form. Standing together in time does not mean that one causes the other."""
    try:
        return {"events": list_events(_parse_moment(start), _parse_moment(end), kinds.split(",") if kinds else None)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/event-kinds")
def kinds():
    return {"kinds": event_kinds()}


# Of the names in the answer.
LANGUAGE = Query("en", max_length=8, description="Language of names, e.g. ru; what has no name in it stays in English.")


@app.get("/api/cities")
def cities(
    q: str = Query(..., max_length=100, description="Start of a place name, in Latin or Cyrillic letters."),
    lang: str = LANGUAGE,
):
    return {"cities": name_places(search_cities(q, named=cities_named(q, lang)), lang)}


@app.get("/api/current-city")
def current_city(
    tz: Optional[str] = Query(None, description="IANA time zone; returns the city chosen for it, or its largest one."),
    lat: Optional[float] = Query(None, ge=-90, le=90),
    lon: Optional[float] = Query(None, ge=-180, le=180),
    lang: str = LANGUAGE,
):
    if lat is not None and lon is not None:
        return {"city": name_places([city_near(lat, lon)], lang)[0]}
    if tz:
        city = main_city_of_timezone(tz)
        return {"city": city and name_places([city], lang)[0]}
    raise HTTPException(status_code=422, detail="Give either lat and lon, or tz.")


@app.get("/api/local-offset")
def local_offset(
    dt: str = Query(..., description="Local date and time without an offset, e.g. 1990-05-20T14:30; years before 1 AD as in -000043 (44 BC)."),
    tz: str = Query(..., description="IANA time zone name, e.g. Europe/Warsaw."),
):
    try:
        offsets = local_utc_offsets(parse_local(dt), tz)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {"timezone": tz, "offsets": offsets}


@app.get("/api/people")
def people(
    q: str = Query("", max_length=100, description="Beginnings of the words of a name, in English, Russian or the language of `lang`; empty for the best known."),
    field: Optional[str] = Query(None, description="Only people of this field, e.g. science or music."),
    with_time: bool = Query(False, description="Only people whose time of birth is known."),
    start: int = Query(0, ge=0, le=1_000_000, description="How many to skip."),
    lang: str = LANGUAGE,
):
    """Well-known people with their dates of birth, 50 at a time."""
    try:
        found = find_people(q, field, with_time, start, people_named(q, lang))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {**found, "people": name_people(found["people"], lang)}


@app.get("/api/person")
def person(
    id: str = Query(..., description="Wikidata id, e.g. Q937, or one of the proposed dates of birth, e.g. Q302.molnar."),
    lang: str = LANGUAGE,
):
    """What is known about the birth of one person, and where it is from."""
    details = person_details(id)
    if not details:
        raise HTTPException(status_code=404, detail="This person is not in the list.")
    return {**name_people([details], lang)[0], "place": name_birthplace(details["place"], lang)}


@app.get("/api/synchronies")
def synchronies_of_day(
    day: str = Query(..., pattern=r"^(\d{4}|[+-]\d{6})-\d\d-\d\d$", description="The local day, Gregorian at all times, e.g. 1961-04-12 or -000043-03-13."),
    start: str = Query(..., description="When it begins at the place, in ISO 8601 with a timezone."),
    end: str = Query(..., description="When the next one begins."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
    lat: Optional[float] = Query(None, ge=-90, le=90, description="Latitude, for the parans; without it they are left out."),
    lon: Optional[float] = Query(None, ge=-180, le=180, description="Longitude."),
    lang: str = LANGUAGE,
):
    """What fell together in time: the sky, the events of history and the people of a day and of the days around it."""
    try:
        return synchronies(day, _parse_moment(start), _parse_moment(end), zodiac, lang, None if lat is None or lon is None else (lat, lon))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.get("/api/weather")
def weather(
    day: date = Query(..., description="The local day, Gregorian, e.g. 1961-04-12."),
    start: int = Query(..., description="When it begins at the place, in seconds of UTC since 1970."),
    end: int = Query(..., description="When the next one begins."),
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
):
    """The weather of a day: calculated by a model since 1940, and measured at the nearest stations."""
    try:
        return weather_of_day(day, start, end, lat, lon)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))



@app.get("/api/old-weather")
def weather_by_old_books(
    dt: str = Query(..., description="The moment, in ISO 8601 with a timezone."),
    day: int = Query(..., description="The Julian day number of the date at the place, for the calendar of the Maya."),
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
):
    """What Ptolemy, India, Babylon, the Greek star calendars, China and the Maya would say about the weather."""
    moment = _parse_moment(dt)
    if abs(day - moment.julian_day) > 2:
        raise HTTPException(status_code=422, detail="The day must be that of the moment.")
    try:
        return old_weather(moment, lat, lon, day)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


# Serve frontend
dist = os.path.join(os.path.dirname(__file__), 'frontend', 'dist')
if os.path.exists(dist):
    app.mount('/assets', StaticFiles(directory=os.path.join(dist, 'assets')), name='assets')

    app.mount('/icons', StaticFiles(directory=os.path.join(dist, 'icons')), name='icons')

    @app.get('/manifest.webmanifest')
    def serve_manifest():
        return FileResponse(os.path.join(dist, 'manifest.webmanifest'), media_type='application/manifest+json')

    @app.get('/{full_path:path}')
    def serve_frontend(full_path: str):
        index = os.path.join(dist, 'index.html')
        return FileResponse(index)

