"""Julian days, the difference between clocks and the turning Earth, and sidereal time."""
import json
import os
from functools import lru_cache

import erfa
import numpy as np

from .ephemeris import DATA

J2000 = 2451545.0
CENTURY = 36525.0
GREGORIAN, JULIAN = "gregorian", "julian"

# The long-term parabola of Stephenson, Morrison and Hohenkerk (2016), for the years that no eclipse records reach.
PARABOLA = (-320.0, 32.5, 1825.0)
JOIN = 300.0  # years over which the splines go over into the parabola before 720 BC
JOIN_AFTER = 450.0  # and the forecast after today
# The Moon slows down by so many arcseconds a century squared, in DE430, with which the old eclipses were reduced, and in DE441.
TIDAL_OF_TABLE, TIDAL_OF_DATA = -25.85, -25.936


def julian_day(year: int, month: int, day: float, hour: float = 0.0, calendar: str = GREGORIAN) -> float:
    """The Julian day of a date. The year before 1 AD is 0."""
    if month < 3:
        year, month = year - 1, month + 12
    leap = 2 - year // 100 + year // 400 if calendar == GREGORIAN else 0
    return (1461 * year) // 4 + (306001 * (month + 1)) // 10000 + day + leap + 1720994.5 + hour / 24.0


def calendar_date(jd: float, calendar: str = GREGORIAN) -> tuple:
    """Year, month, day and hour of a Julian day."""
    whole = int(np.floor(jd + 0.5))
    hour = (jd + 0.5 - whole) * 24.0
    # Days from 1 March of the year 0, when a year that ends with February begins.
    if calendar == GREGORIAN:
        days = whole - 1721120
        cycle, days = divmod(days, 146097)
        century = min(days // 36524, 3)
        days -= century * 36524
        four, days = divmod(days, 1461)
        years = min(days // 365, 3)
        days -= years * 365
        year = 400 * cycle + 100 * century + 4 * four + years
    else:
        four, days = divmod(whole - 1721118, 1461)
        years = min(days // 365, 3)
        days -= years * 365
        year = 4 * four + years
    month = (5 * days + 2) // 153
    day = days - (153 * month + 2) // 5 + 1
    return (year + (month >= 10), month + 3 if month < 10 else month - 9, day, hour)


def _parabola(year):
    base, bend, middle = PARABOLA
    return base + bend * ((year - middle) / 100.0) ** 2


def _parabola_slope(year):
    _, bend, middle = PARABOLA
    return 2.0 * bend * (year - middle) / 10000.0


def _between(year, first, last, value, slope, end_value, end_slope):
    """The cubic that leaves one curve and joins another without a corner."""
    u, width = (year - first) / (last - first), last - first
    return (
        (2 * u ** 3 - 3 * u ** 2 + 1) * value + (u ** 3 - 2 * u ** 2 + u) * width * slope
        + (3 * u ** 2 - 2 * u ** 3) * end_value + (u ** 3 - u ** 2) * width * end_slope
    )


@lru_cache(maxsize=1)
def _delta_t_table() -> dict:
    with open(os.path.join(DATA, "delta_t.json"), encoding="utf-8") as file:
        table = json.load(file)
    return {
        "splines": np.array(table["splines"]).T, "observed": np.array(table["observed"]),
        "days": table["observed_from"] + table["observed_step"] * np.arange(len(table["observed"])),
    }


def _spline(year):
    first, last, *terms = _delta_t_table()["splines"]
    number = np.clip(np.searchsorted(first, year, side="right") - 1, 0, len(first) - 1)
    u = (year - first[number]) / (last[number] - first[number])
    cubic, square, linear, constant = (term[number] for term in terms)
    # Where the observed values begin, the splines are some tenths of a second off, so the last two years lead over to them.
    return ((cubic * u + square) * u + linear) * u + constant


def _year(jd):
    return 2000.0 + (jd - J2000) / 365.25


@lru_cache(maxsize=1)
def _dense_table() -> tuple:
    """Every ten days, so that single answers come fast."""
    days = np.arange(-4100.0, 3100.0, 10.0 / 365.25) * 365.25 + J2000 - 2000.0 * 365.25
    return days, _delta_t(days)


def delta_t(jd):
    """Terrestrial Time minus Universal Time, in days: how far the Earth, whose turning slows down, has fallen behind.

    From 720 BC it is known from recorded eclipses, since 1973 it is measured, and for the future and the oldest times it is a
    forecast, uncertain by minutes in 2500 AD and by hours in 4000 BC.
    """
    return np.interp(jd, *_dense_table())


def _delta_t(jd: np.ndarray) -> np.ndarray:
    table = _delta_t_table()
    days, observed = table["days"], table["observed"]
    year = _year(jd)
    # The Moon of our data is slightly ahead of or behind that of the table in old times, and the eclipses must stay at their hours.
    # From: Espenak & Meeus, Five Millennium Canon of Solar Eclipses, 2006.
    tidal = np.where(year < 1955.0, 0.91072e-4 * (TIDAL_OF_TABLE - TIDAL_OF_DATA) * (year - 1955.0) ** 2, 0.0)

    begins = table["splines"][0][0]
    slope = table["splines"][4][0] / (table["splines"][1][0] - begins)
    oldest = _between(year, begins - JOIN, begins, _parabola(begins - JOIN), _parabola_slope(begins - JOIN), _spline(begins), slope)
    first_seen, last_seen = _year(days[0]), _year(days[-1])
    lead = np.clip((year - (first_seen - 2.0)) / 2.0, 0.0, 1.0) * (observed[0] - _spline(first_seen))
    future = last_seen + JOIN_AFTER
    forecast = _between(year, last_seen, future, observed[-1], 0.0, _parabola(future), _parabola_slope(future))
    seconds = np.select(
        [year < begins - JOIN, year < begins, year < first_seen, year <= last_seen, year < future],
        [_parabola(year), oldest, _spline(year) + lead, np.interp(jd, days, observed), forecast], _parabola(year),
    )
    return (seconds + tidal) / 86400.0


def terrestrial(jd):
    """Universal Time to Terrestrial Time. It is also taken for the time of the planets' data, which is never 0.002 seconds away."""
    return jd + delta_t(jd)


def universal(jd_tt):
    """Terrestrial Time to Universal Time."""
    jd = jd_tt - delta_t(jd_tt)
    return jd_tt - delta_t(jd)


def epoch(jd_tt):
    """The Julian year, as ERFA wants it."""
    return 2000.0 + (np.asarray(jd_tt, dtype=float) - J2000) / 365.25


@lru_cache(maxsize=1)
def _equinox_motion() -> np.polynomial.Chebyshev:
    """How far precession has moved the equinox along the equator since J2000, in radians.

    The usual polynomial is made for a few centuries around 2000. This is the same quantity from the precession of Vondrák, Capitaine and
    Wallace (2011), good for all our years: the part of the motion of the equinox that goes along the equator of each moment, summed up.
    """
    years = np.polynomial.chebyshev.chebpts1(400) * 3600.0 - 2500.0 + 2000.0
    step = 0.5
    axes = erfa.ltp(years)
    speed = (erfa.ltp(years + step)[:, 0] - erfa.ltp(years - step)[:, 0]) / (2.0 * step)
    along = -np.einsum("ni,ni->n", speed, axes[:, 1])
    motion = np.polynomial.Chebyshev.fit(years, along, 40, domain=[-4100.0, 3100.0]).integ()
    return motion - motion(2000.0)


def sidereal_angle(jd, nutation: tuple):
    """By how many degrees the meridian of Greenwich is turned from the equinox of date, 0 to 360.

    `nutation` is that of `frames.nutation` for the same moment: in longitude, in obliquity, and the true obliquity.
    """
    jd_tt = terrestrial(jd)
    whole = np.floor(jd)
    turned = erfa.era00(whole, jd - whole) + _equinox_motion()(epoch(jd_tt)) + np.radians(0.014506 / 3600.0)
    longitude, _, tilt = nutation
    turned = turned + np.radians(longitude) * np.cos(np.radians(tilt)) + erfa.eect00(jd_tt, 0.0)
    return np.degrees(turned) % 360.0
