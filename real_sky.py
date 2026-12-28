"""The sky above a place during a day, for the page to draw and to move.

The server gives the places of the Sun, Moon and planets, and how the Earth is turned; the page works out
from them what stands above the horizon (frontend/src/utils/realSky.js).
"""
from datetime import datetime, timedelta
from typing import Union

import numpy as np

from astronomy import brightness, places
from astronomy.frames import ayanamsha, nutation, to_equator, to_equator_j2000
from astronomy.times import sidereal_angle, terrestrial

from comet_engine import comets_at
from eclipse_earth import places_in_radii
from moments import Moment

HOURS = 24
COMET_HOURS = (0, 8, 16, 24)


def equator_of_date(jd: float) -> list:
    """The rotation, as three rows, from the equator and equinox of J2000 to those of the date."""
    return (to_equator(float(terrestrial(jd))) @ to_equator_j2000().T).tolist()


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
    first_moment = Moment.of(dt)
    start = first_moment.julian_day
    middle = start + HOURS / 48.0
    jd = start + np.arange(HOURS + 1) / 24.0
    turns = sidereal_angle(jd, nutation(terrestrial(jd))).tolist()
    first = turns[0]
    found = {name: places_in_radii(jd, name) for name in places.BODIES}
    steps = []
    for hour in range(HOURS + 1):
        # A day has a little more than one turn, so the last step must not begin again from zero.
        about = hour * 15.0410686
        turned = about + ((turns[hour] - first - about + 180.0) % 360.0 - 180.0)
        steps.append({"sidereal": round(first + turned, 5), "places": {name: place[hour] for name, place in found.items()}})
    middle_tt = float(terrestrial(middle))
    return {
        "start_utc": first_moment.isoformat(),
        "end_utc": (first_moment + timedelta(hours=HOURS)).isoformat(),
        "years_from_2000": round((middle - 2451545.0) / 365.25, 3),
        "from_j2000": [[round(value, 9) for value in row] for row in equator_of_date(middle)],
        "obliquity": round(nutation(middle_tt)[2], 6),
        "ayanamsha": round(float(ayanamsha(middle_tt)), 6),
        "magnitudes": {name: round(brightness.magnitude(name, middle), 2) for name in places.BODIES},
        "steps": steps,
        "comets": _comet_places(start),
    }
