"""Where on the Earth an eclipse is seen.

The server gives the places of the Sun and Moon during the eclipse; the page works out from them
what each point of the globe sees (frontend/src/utils/eclipseEarth.js).
"""
from datetime import datetime
from typing import Union

import numpy as np

from astronomy import places
from astronomy.eclipses import next_eclipse
from astronomy.frames import nutation
from astronomy.times import sidereal_angle, terrestrial

from moments import Moment

STEP = 5.0 / 1440.0  # days between two places of the Sun and Moon
HALF_MINUTE = 0.5 / 1440.0
EARTH_RADII_PER_AU = 149597870.7 / 6378.137


def places_in_radii(jd: np.ndarray, body: str) -> list:
    """From the centre of the Earth, in its equatorial radii: x to the equinox of date, z to the north pole."""
    return [[round(value, 5) for value in place] for place in (places.equatorial_vectors(body, jd) * EARTH_RADII_PER_AU).tolist()]


def eclipse_on_earth(dt: Union[datetime, Moment]) -> dict:
    """The eclipse that is greatest within half a day of `dt`: when it is, and where the Sun and Moon stand meanwhile.

    A solar eclipse lasts from the first to the last touch of the Moon's penumbra on the Earth. A lunar one is
    counted from when the Earth's umbra touches the Moon, or its penumbra if the umbra never does.
    `steps` are evenly spaced from `start_utc` to `end_utc`; `sidereal` is the angle in degrees by which the
    Greenwich meridian is turned from the equinox, and grows past 360.
    """
    jd = Moment.of(dt).julian_day
    for body in ("Sun", "Moon"):
        eclipse = next_eclipse(body, jd - 0.5, details=True)
        if abs(eclipse.greatest - jd) <= 0.5:
            break
    else:
        raise ValueError("There is no eclipse at this time.")

    # Whole minutes, so that the times in the answer are exactly those of the steps.
    first_minute, last_minute = Moment.nearest_minute(eclipse.begins - HALF_MINUTE), Moment.nearest_minute(eclipse.ends + HALF_MINUTE)
    start, end = first_minute.julian_day, last_minute.julian_day
    count = max(2, round((end - start) / STEP))
    moments = start + (end - start) * np.arange(count + 1) / count
    turns = sidereal_angle(moments, nutation(terrestrial(moments)))
    steps = [
        {"sidereal": round(turned, 5), "sun": sun, "moon": moon}
        for turned, sun, moon in zip(
            (turns[0] + (turns - turns[0]) % 360.0).tolist(), places_in_radii(moments, "Sun"), places_in_radii(moments, "Moon"),
        )
    ]
    return {
        "body": body, "type": eclipse.kind, "greatest_utc": Moment.nearest_minute(eclipse.greatest).isoformat(),
        "start_utc": first_minute.isoformat(), "end_utc": last_minute.isoformat(),
        "greatest_at": round((eclipse.greatest - start) / (end - start), 5),  # part of the way from start to end
        "steps": steps,
    }
