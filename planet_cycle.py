"""The figure that a planet draws around the Earth until its cycle begins again, for the page to draw.

Seen from the Earth a planet comes near and turns back in a loop once in every meeting with the Sun. After
some whole number of years it does so at almost the same places of the zodiac, and the figure closes.
"""
from datetime import datetime, timedelta
from functools import lru_cache
from typing import Union

import swisseph as swe

from moments import Moment
from sky_engine import FIRST_MOMENT, LAST_MOMENT, PLANETS, SIDEREAL_FLAG, SUPPORTED_ZODIACS, _use_ephemeris

YEAR = 365.2422  # days

# How many years the figure takes, how many loops it has, and the days from one point of the line to the next:
# few enough for a smooth line. From Jupiter on the years are one circle of the planet around the Sun.
CYCLES = {
    "Mercury": (7, 22, 0.5),
    "Venus": (8, 5, 1),
    "Mars": (15, 7, 2),
    "Jupiter": (12, 11, 3),
    "Saturn": (29, 28, 4),
    "Uranus": (84, 83, 5),
    "Neptune": (165, 164, 8),
    "Pluto": (248, 247, 8),
}
# Farther out the way of the Sun is too small to be drawn beside that of the planet.
WITH_SUN = {"Mercury", "Venus", "Mars", "Jupiter", "Saturn"}


@lru_cache(maxsize=32)
def _places(body: int, start: float, step: float, count: int, zodiac: str) -> list:
    """[longitude, distance from the Earth in AU] at every step."""
    _use_ephemeris()
    swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
    flag = SIDEREAL_FLAG if zodiac == "sidereal" else swe.FLG_SWIEPH
    places = []
    for i in range(count):
        longitude, _, distance = swe.calc_ut(start + i * step, body, flag)[0][:3]
        places.append([round(longitude, 3), round(distance, 4)])
    return places


def planet_cycle(dt: Union[datetime, Moment], body: str, zodiac: str = "sidereal") -> dict:
    """The whole cycle with `dt` in its middle, or as near to it as the calendar allows."""
    if body not in CYCLES:
        raise ValueError("Only the planets draw such a figure: " + ", ".join(CYCLES) + ".")
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")
    years, loops, step = CYCLES[body]
    count = round(years * YEAR / step) + 1
    span = timedelta(days=(count - 1) * step)
    start = min(max(Moment.of(dt) + -span / 2, FIRST_MOMENT), LAST_MOMENT + -span)
    first = start.julian_day
    return {
        "body": body,
        "zodiac": zodiac,
        "years": years,
        "loops": loops,
        "start_utc": start.isoformat(),
        "step_days": step,
        "places": _places(PLANETS[body], first, step, count, zodiac),
        "sun": _places(swe.SUN, first, step, count, zodiac) if body in WITH_SUN else None,
    }
