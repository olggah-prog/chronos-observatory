
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from city_search import city_near, local_utc_offsets, main_city_of_timezone, search_cities
from moments import Moment, parse_local
from sky_engine import OUT_OF_CALENDAR, FIRST_MOMENT, LAST_MOMENT, find_eclipse, find_season, list_eclipses, get_sky_snapshot, get_cosmogram_snapshot, moment_when_moved

app = FastAPI(
    title="Synchro Observatory",
    description="Real-time and historical planetary positions via Swiss Ephemeris.",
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
    house_system: str = Query("P", min_length=1, max_length=1, description="Swiss Ephemeris house system, default Placidus (P)."),
    zodiac: str = Query("sidereal", description="Zodiac: sidereal (Fagan/Bradley) or tropical."),
    body: Optional[str] = Query(None, description="With turn: answer for the moment when this planet or node has moved by that much."),
    turn: float = Query(0.0, ge=-1080, le=1080, description="Degrees of longitude that body has moved since dt."),
    keep_horizon: bool = Query(False, description="With body: move by whole sidereal days, so that the Ascendant stays."),
):
    parsed_dt = _parse_moment(dt)
    try:
        if body:
            parsed_dt = moment_when_moved(parsed_dt, body, turn, zodiac=zodiac, keep_horizon=keep_horizon)
        return get_cosmogram_snapshot(
            parsed_dt, observer_lat=lat, observer_lon=lon, house_system=house_system.upper(),
            zodiac=zodiac,
        )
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


@app.get("/api/cities")
def cities(
    q: str = Query(..., max_length=100, description="Start of a place name, in Latin or Cyrillic letters."),
):
    return {"cities": search_cities(q)}


@app.get("/api/current-city")
def current_city(
    tz: Optional[str] = Query(None, description="IANA time zone; returns its largest city."),
    lat: Optional[float] = Query(None, ge=-90, le=90),
    lon: Optional[float] = Query(None, ge=-180, le=180),
):
    if lat is not None and lon is not None:
        return {"city": city_near(lat, lon)}
    if tz:
        return {"city": main_city_of_timezone(tz)}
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


# Serve frontend
dist = os.path.join(os.path.dirname(__file__), 'frontend', 'dist')
if os.path.exists(dist):
    app.mount('/assets', StaticFiles(directory=os.path.join(dist, 'assets')), name='assets')

    @app.get('/{full_path:path}')
    def serve_frontend(full_path: str):
        index = os.path.join(dist, 'index.html')
        return FileResponse(index)

