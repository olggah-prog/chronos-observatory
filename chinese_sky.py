"""The sky of a year around the north pole, for the page to draw as the old Chinese star maps do.

The server gives the places of the seven luminaries and of bright comets day by day; the page puts them among the
constellations of `frontend/src/data/chinese_sky.json` (frontend/src/utils/chineseSky.js). The Prague astrolabe is drawn
from the same year (frontend/src/utils/astrolabe.js).
"""
from datetime import datetime, timedelta
from functools import lru_cache
from typing import Union

import swisseph as swe

from comet_engine import _catalogue, _mansion_edges, comet_position, year_of
from moments import Moment
from real_sky import equator_of_date
from sky_engine import LAST_MOMENT, _use_ephemeris

LUMINARIES = {
    "Sun": swe.SUN, "Moon": swe.MOON, "Mercury": swe.MERCURY, "Venus": swe.VENUS,
    "Mars": swe.MARS, "Jupiter": swe.JUPITER, "Saturn": swe.SATURN,
}
DAYS = 368  # a year, and a little more for the blending of its last days
MARGIN = 5  # days after the end of the calendar that the planet data still have
SEEN_FOR = 700  # days before and after its perihelion in which a comet is looked for
COMET_STEP = 4  # days between the looks


def _comet_days(start: float, days: int) -> list:
    """Comets that can be seen with the naked eye: from which day on, and a place for each day."""
    found = []
    for comet in _catalogue()["comets"]:
        if not any(start - SEEN_FOR < passage["perihelion_jd_tt"] < start + days + SEEN_FOR for passage in comet["passages"]):
            continue
        looks = [day for day in range(0, days + 1, COMET_STEP) if (comet_position(comet["id"], start + day) or {}).get("bright")]
        if not looks:
            continue
        first, last = max(0, looks[0] - COMET_STEP + 1), min(days, looks[-1] + COMET_STEP - 1)
        places = []
        for day in range(first, last + 1):
            place = comet_position(comet["id"], start + day)
            # An orbit is known for the time around a perihelion, so what is missing is before the first place or after the last.
            if place:
                places.append([place["right_ascension"], place["declination"], place["bright"]])
            elif not places:
                first = day + 1
        while places and not places[0][2]:
            places.pop(0)
            first += 1
        while places and not places[-1][2]:
            places.pop()
        if places:
            found.append({"id": comet["id"], "name": comet["name"], "first_day": first, "places": places})
    return found


def chinese_sky(dt: Union[datetime, Moment]) -> dict:
    """A year from `dt`, with a step for every day. Places are right ascension and declination of the date, from the centre of the Earth.

    `sidereal` is the angle by which the Greenwich meridian is turned from the equinox at the beginning. `ayanamsha` is what the
    Fagan/Bradley zodiac is behind the tropical one in the middle of the year. `mansions` are the right
    ascensions at which the 28 lunar mansions of the Han dynasty begin.
    """
    return _year(Moment.of(dt).isoformat())


@lru_cache(maxsize=32)
def _year(start_utc: str) -> dict:
    _use_ephemeris()
    first_moment = Moment.parse(start_utc)
    start = first_moment.julian_day
    days = min(DAYS, int((LAST_MOMENT + timedelta(days=MARGIN) - first_moment) / timedelta(days=1)))
    middle = start + days / 2.0
    equatorial = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL
    swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
    return {
        "start_utc": start_utc,
        "years_from_2000": round((middle - 2451545.0) / 365.25, 3),
        "from_j2000": [[round(value, 9) for value in row] for row in equator_of_date(middle)],
        "obliquity": round(swe.calc_ut(middle, swe.ECL_NUT)[0][0], 6),
        "ayanamsha": round(swe.get_ayanamsa_ex_ut(middle, swe.FLG_SWIEPH)[1], 6),
        "sidereal": round(swe.sidtime(start) * 15.0, 5),
        "places": {
            name: [[round(value, 4) for value in swe.calc_ut(start + day, body, equatorial)[0][:2]] for day in range(days + 1)]
            for name, body in LUMINARIES.items()
        },
        "comets": _comet_days(start, days),
        "mansions": [round(edge, 4) for edge in _mansion_edges(year_of(middle))],
    }
