"""Where on the Earth an eclipse is seen.

The server gives the places of the Sun and Moon during the eclipse; the page works out from them
what each point of the globe sees (frontend/src/utils/eclipseEarth.js).
"""
from datetime import datetime
from typing import Union

import swisseph as swe

from moments import Moment
from sky_engine import _find_eclipse, _use_ephemeris

STEP = 5.0 / 1440.0  # days between two places of the Sun and Moon
HALF_MINUTE = 0.5 / 1440.0
EARTH_RADII_PER_AU = 149597870.7 / 6378.137
POSITION = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL | swe.FLG_XYZ


def _place(jd: float, body: int) -> list:
    """From the centre of the Earth, in its equatorial radii: x to the equinox of date, z to the north pole."""
    return [round(value * EARTH_RADII_PER_AU, 5) for value in swe.calc_ut(jd, body, POSITION)[0][:3]]


def eclipse_on_earth(dt: Union[datetime, Moment]) -> dict:
    """The eclipse that is greatest within half a day of `dt`: when it is, and where the Sun and Moon stand meanwhile.

    A solar eclipse lasts from the first to the last touch of the Moon's penumbra on the Earth. A lunar one is
    counted from when the Earth's umbra touches the Moon, or its penumbra if the umbra never does.
    `steps` are evenly spaced from `start_utc` to `end_utc`; `sidereal` is the angle in degrees by which the
    Greenwich meridian is turned from the equinox, and grows past 360.
    """
    _use_ephemeris()
    jd = Moment.of(dt).julian_day
    for body in ("Sun", "Moon"):
        name, greatest = _find_eclipse(jd - 0.5, body)
        if abs(greatest - jd) <= 0.5:
            break
    else:
        raise ValueError("There is no eclipse at this time.")

    if body == "Sun":
        _, times = swe.sol_eclipse_when_glob(jd - 0.5, swe.FLG_SWIEPH, 0, False)
        start, end = times[2], times[3]
    else:
        _, times = swe.lun_eclipse_when(jd - 0.5, swe.FLG_SWIEPH, 0, False)
        start, end = (times[6], times[7]) if name == "penumbral" else (times[2], times[3])

    # Whole minutes, so that the times in the answer are exactly those of the steps.
    first_minute, last_minute = Moment.nearest_minute(start - HALF_MINUTE), Moment.nearest_minute(end + HALF_MINUTE)
    start, end = first_minute.julian_day, last_minute.julian_day
    count = max(2, round((end - start) / STEP))
    first = swe.sidtime(start) * 15.0
    steps = []
    for i in range(count + 1):
        moment = start + (end - start) * i / count
        turned = (swe.sidtime(moment) * 15.0 - first) % 360.0 if i else 0.0
        steps.append({
            "sidereal": round(first + turned, 5),
            "sun": _place(moment, swe.SUN),
            "moon": _place(moment, swe.MOON),
        })
    return {
        "body": body, "type": name, "greatest_utc": Moment.nearest_minute(greatest).isoformat(),
        "start_utc": first_minute.isoformat(), "end_utc": last_minute.isoformat(),
        "greatest_at": round((greatest - start) / (end - start), 5),  # part of the way from start to end
        "steps": steps,
    }
