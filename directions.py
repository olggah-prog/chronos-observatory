"""Secondary progressions and solar arc directions: a birth chart moved on to a later day of life.

Progressions: every day after the birth stands for a year of life, so the planets of the 30th day are those of the
age of 30. Solar arc: every planet and angle of the birth chart moves on by as much as the progressed Sun has moved.
Before the birth both run backwards. A year is the tropical one.
"""
from datetime import timedelta

from astronomy import places
from astronomy.frames import ayanamsha
from astronomy.houses import angles_of_place, ascendant_of
from astronomy.times import terrestrial
from mansions import mansions_at
from moments import Moment
from sky_engine import (
    FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, SUPPORTED_ZODIACS,
    _get_cosmogram_stars, _get_star_conjunctions, _zodiac_name, _zodiac_sign, get_chart_planets, moment_when_moved,
)

KINDS = ("progressions", "solar_arc")
YEAR = 365.2422  # days
SUN_A_DAY = 360.0 / YEAR  # degrees, on average


def progressed_moment(birth: Moment, dt: Moment) -> Moment:
    """The day after the birth, or before it, that stands for the moment `dt` of life."""
    return birth + (dt - birth) / YEAR


def solar_arc(birth: Moment, progressed: Moment) -> float:
    """Degrees that the Sun has moved from the birth to the progressed day; negative before the birth."""
    start, end = birth.julian_day, progressed.julian_day
    about = (end - start) * SUN_A_DAY
    moved = places.ecliptic("Sun", end)[0] - places.ecliptic("Sun", start)[0]
    return float(about + (moved - about + 180.0) % 360.0 - 180.0)


def when_directed(birth: Moment, dt: Moment, kind: str, body: str, turn: float, zodiac: str) -> Moment:
    """The moment of life at which `body` has moved on by `turn` degrees since `dt`."""
    _check(kind, zodiac)
    progressed = progressed_moment(birth, dt)
    moved = moment_when_moved(progressed, "Sun" if kind == "solar_arc" else body, turn, zodiac=zodiac)
    try:
        found = dt + timedelta(minutes=round((moved - progressed) / timedelta(minutes=1) * YEAR))
    except OverflowError:
        raise ValueError(OUT_OF_CALENDAR)
    if not FIRST_MOMENT <= found <= LAST_MOMENT:
        raise ValueError(OUT_OF_CALENDAR)
    return found


def directed_chart(birth: Moment, dt: Moment, kind: str, latitude: float, longitude: float, zodiac: str = "sidereal") -> dict:
    """What stands around the birth chart at the moment `dt`, in the form of a cosmogram.

    The Midheaven moves on by the solar arc in both kinds. The Ascendant does the same with solar arcs, and with
    progressions it is the one that belongs to that Midheaven at the place of birth.
    """
    _check(kind, zodiac)
    progressed = progressed_moment(birth, dt)
    arc = solar_arc(birth, progressed)
    jd = birth.julian_day

    planets = get_chart_planets(progressed.julian_day, zodiac)[0]
    if kind == "solar_arc":
        speed = next(body for body in planets if body["name"] == "Sun")["speed_deg_per_day"]
        # They all move as the Sun does. Their distances and declinations are not those of any day, so there are none.
        planets = [
            _place(body["name"], body["longitude"] + arc, latitude=body["latitude"], speed_deg_per_day=speed, retrograde=False,
                   birth_speed_deg_per_day=body["speed_deg_per_day"])
            for body in get_chart_planets(jd, zodiac)[0]
        ]

    asc, mc, _, _, tilt = angles_of_place(jd, latitude, longitude)
    moved_mc = (mc + arc) % 360.0
    moved_asc = asc + arc if kind == "solar_arc" else ascendant_of(moved_mc, latitude, tilt)
    shift = float(ayanamsha(float(terrestrial(jd)))) if zodiac == "sidereal" else 0.0
    word = "Directed" if kind == "solar_arc" else "Progressed"
    angles = [_place(f"{word} {name}", value - shift, latitude=0.0) for name, value in (("ASC", moved_asc), ("MC", moved_mc))]

    stars = _get_cosmogram_stars(progressed.julian_day, _zodiac_name(zodiac))
    return {
        "kind": kind,
        "progressed_utc": progressed.isoformat(),
        "arc": round(arc, 6),
        "planets": planets,
        "angles": angles,
        "stars": stars,
        "star_conjunctions": _get_star_conjunctions(stars, planets + angles, {}),
        "mansions": mansions_at(progressed.julian_day, planets, zodiac),
    }


def _check(kind: str, zodiac: str) -> None:
    if kind not in KINDS:
        raise ValueError("Unknown kind of directions. Choose progressions or solar_arc.")
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")


def _place(name: str, longitude: float, **more) -> dict:
    longitude = round(longitude % 360.0, 6) % 360.0
    return {"name": name, "longitude": longitude, "zodiac_sign": _zodiac_sign(longitude), **more}
