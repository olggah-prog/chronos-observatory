"""The year of the Pleiades at a place: when they are seen again at dawn, stand highest at midnight, set at dawn and are lost in the dusk.

The days are given for every four hundredth year. Between those they move evenly, by a day in about 70 years, so that all other years can be read
from them. The calendar repeats after 400 years, which keeps leap days from shifting them. All days are Gregorian, which keeps to the seasons.
"""
from functools import lru_cache

import numpy as np

from astronomy import places, stars
from astronomy.times import GREGORIAN, julian_day
from astronomy.visibility import Twilights
from risings import _angle_at, _sidereal_angle, _wrap, heliacal_left_out

NAME = "Pleiades"
# The light of all their stars together (1.2 to 1.6 in different catalogues). Alcyone alone has 2.85, but the eye finds the whole group sooner.
MAGNITUDE = 1.6
# These are all leap years, whose days are counted one further from March on, and whose dates are the earliest of four years.
LEAP = 0.6
YEARS = tuple(range(-3996, 2805, 400))
LONGEST_HIDDEN = 180.0  # days
LOW = 3.0  # degrees above the western horizon, where the air still lets their light through


def _midnight(twilights: Twilights, right_ascension: float) -> float:
    """The day when they are opposite the Sun, and so on the meridian at midnight."""
    days = twilights.days
    apart = _wrap(twilights.sun(days)[:, 0] + 180.0 - right_ascension)
    before = int(np.nonzero((apart[:-1] <= 0.0) & (apart[1:] > 0.0) & (apart[1:] - apart[:-1] < 5.0))[0][0])
    return float(days[before] - apart[before] / (apart[before + 1] - apart[before]))


def _morning_setting(twilights: Twilights, place: tuple, highest: float):
    """The first morning after `highest` when they are seen low in the west before the dawn hides them."""
    target = _angle_at("DSC", place, twilights.latitude, LOW)
    if target is None:
        return None
    days = np.arange(np.floor(highest) - 30.0, highest + 90.0) + 0.5 - twilights.longitude / 360.0
    turned = np.array([_sidereal_angle(day, twilights.longitude) for day in days])
    setting = days + ((target - turned) % 360.0) / 360.98564736629
    track, bright = twilights.body(NAME, True)[0], lambda _: MAGNITUDE
    seen = twilights.ease(track, bright, setting, with_moon=False) > -1.0
    sun = twilights.sun(setting)
    # At dawn, not in the evening: the Sun is on its way up.
    morning = (twilights.sky(setting) - sun[..., 0]) % 360.0 > 180.0
    good = np.nonzero(seen & morning)[0]
    return float(setting[good[0]]) if len(good) and good[0] > 0 else None


@lru_cache(maxsize=len(YEARS))
def _twilights(year: int) -> Twilights:
    first = julian_day(year, 1, 1, 0.0, GREGORIAN)
    return Twilights(first, first + 420.0, 0.0, 0.0, with_moon=False)


def _days_of(year: int, latitude: float, longitude: float) -> dict:
    first = julian_day(year, 1, 1, 0.0, GREGORIAN) - longitude / 360.0
    twilights = _twilights(year).elsewhere(latitude, longitude)
    place = tuple(stars.equatorial((NAME,), first + 182.0)[0, :2].tolist())
    highest = _midnight(twilights, place[0])
    found = {"year": year, "midnight": highest, "rising": None, "setting": None, "last": None}
    if heliacal_left_out(latitude) != "all":
        rising, last = (twilights.turning_points(NAME, True, dawn, dawn, magnitude=MAGNITUDE, with_moon=False) for dawn in (True, False))
        # Far in the north they can be so high that the Sun does not hide them, only the light nights do. Then these days mean nothing.
        if rising and last and (rising[0] - last[0]) % 365.25 < LONGEST_HIDDEN:
            found.update(rising=rising[0], last=last[0], setting=_morning_setting(twilights, place, highest))
    days = {key: None if value is None else round(value - first, 2) for key, value in found.items() if key != "year"}
    return {"year": year, **days, "height": round(90.0 - abs(latitude - place[1]), 1)}


@lru_cache(maxsize=256)
def _pleiades(latitude: float, longitude: float) -> tuple:
    found = [_days_of(year, latitude, longitude) for year in YEARS]
    return tuple({**days, **{key: round(days[key] - LEAP, 2) for key in ("midnight", "rising", "setting", "last") if days[key] is not None}} for days in found)


def pleiades_years(latitude: float, longitude: float) -> list:
    """For each of YEARS the days of the year, 0.0 being the beginning of 1 January of a year of 365 days; None for what is not seen or not calculated there."""
    # A quarter of a degree changes the days by less than one.
    return list(_pleiades(round(latitude * 4) / 4, float(round(longitude))))
