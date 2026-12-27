"""The sky above a place during a day, for the page to draw and to move.

The server gives the places of the Sun, Moon and planets, and how the Earth is turned; the page works out
from them what stands above the horizon (frontend/src/utils/realSky.js).
"""
import math
from datetime import datetime, timedelta
from typing import Union

import swisseph as swe

from comet_engine import comets_at
from eclipse_earth import _place
from moments import Moment
from sky_engine import _use_ephemeris

BODIES = {
    "Sun": swe.SUN, "Moon": swe.MOON, "Mercury": swe.MERCURY, "Venus": swe.VENUS, "Mars": swe.MARS,
    "Jupiter": swe.JUPITER, "Saturn": swe.SATURN, "Uranus": swe.URANUS, "Neptune": swe.NEPTUNE, "Pluto": swe.PLUTO,
}
HOURS = 24
COMET_HOURS = (0, 8, 16, 24)
FRAME = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL | swe.FLG_XYZ


def _unit(vector) -> list:
    length = math.sqrt(sum(value * value for value in vector))
    return [value / length for value in vector]


def _cross(a, b) -> list:
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def _axes(jd: float, flags: int) -> list:
    """Three directions at right angles, fixed by the Sun and another body."""
    sun = _unit(swe.calc_ut(jd, swe.SUN, flags)[0][:3])
    # Two bodies in line with each other would not fix the directions, so the one farthest from that is taken.
    others = [_cross(sun, _unit(swe.calc_ut(jd, body, flags)[0][:3])) for body in (swe.MOON, swe.JUPITER, swe.SATURN)]
    across = _unit(max(others, key=lambda vector: sum(value * value for value in vector)))
    return [sun, across, _cross(sun, across)]


def equator_of_date(jd: float) -> list:
    """The rotation, as three rows, from the equator and equinox of J2000 to those of the date.

    Swiss Ephemeris gives the same bodies in both, and their directions leave only one rotation possible.
    """
    then, now = _axes(jd, FRAME | swe.FLG_J2000), _axes(jd, FRAME)
    return [[sum(now[i][row] * then[i][column] for i in range(3)) for column in range(3)] for row in range(3)]


def _comet_places(start: float) -> list:
    """Comets that can be seen with the naked eye, with their directions at COMET_HOURS."""
    found = {}
    for hours in COMET_HOURS:
        for comet in comets_at(start + hours / 24.0, "tropical"):
            if comet["bright"]:
                item = found.setdefault(comet["id"], {"id": comet["id"], "name": comet["name"], "magnitude": comet["magnitude"], "places": []})
                item["places"].append([comet["right_ascension"], comet["declination"]])
    return [comet for comet in found.values() if len(comet["places"]) == len(COMET_HOURS)]


def real_sky(dt: Union[datetime, Moment]) -> dict:
    """The 24 hours from `dt`, with a step for every hour.

    Places are from the centre of the Earth, in its equatorial radii: x to the equinox of date, z to the north pole.
    `sidereal` is the angle in degrees by which the Greenwich meridian is turned from the equinox, and grows past 360.
    `ayanamsha` is what the Fagan/Bradley zodiac is behind the tropical one, and `obliquity` the tilt of the ecliptic.
    """
    _use_ephemeris()
    first_moment = Moment.of(dt)
    start = first_moment.julian_day
    middle = start + HOURS / 48.0
    first = swe.sidtime(start) * 15.0
    steps = []
    for hour in range(HOURS + 1):
        jd = start + hour / 24.0
        # A day has a little more than one turn, so the last step must not begin again from zero.
        about = hour * 15.0410686
        turned = about + ((swe.sidtime(jd) * 15.0 - first - about + 180.0) % 360.0 - 180.0)
        steps.append({"sidereal": round(first + turned, 5), "places": {name: _place(jd, body) for name, body in BODIES.items()}})
    swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
    return {
        "start_utc": first_moment.isoformat(),
        "end_utc": (first_moment + timedelta(hours=HOURS)).isoformat(),
        "years_from_2000": round((middle - 2451545.0) / 365.25, 3),
        "from_j2000": [[round(value, 9) for value in row] for row in equator_of_date(middle)],
        "obliquity": round(swe.calc_ut(middle, swe.ECL_NUT)[0][0], 6),
        "ayanamsha": round(swe.get_ayanamsa_ex_ut(middle, swe.FLG_SWIEPH)[1], 6),
        "magnitudes": {name: round(swe.pheno_ut(middle, body, swe.FLG_SWIEPH)[4], 2) for name, body in BODIES.items()},
        "steps": steps,
        "comets": _comet_places(start),
    }
