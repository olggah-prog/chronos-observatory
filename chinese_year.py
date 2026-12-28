"""The Chinese years with their twelve animals, and Jupiter, by which the years were told at first.

The page draws them as a dial (frontend/src/utils/yearAnimals.js).
"""
import math
from functools import lru_cache

import numpy as np

from astronomy import places
from astronomy.ephemeris import LAST_DAY, OutOfData
from astronomy.frames import angles, ecliptic_j2000, nutation, to_ecliptic, turn
from astronomy.seasons import meeting, sun_near, turned_by
from astronomy.times import julian_day as day_of_date, terrestrial

from comet_engine import _mansion_edges

FIRST_OF_A_CYCLE = 1984  # 甲子, Wood Rat
CYCLE = 60
UNIX_EPOCH = 2440587.5
MONTH = 29.530589
YEAR = 365.2422
JUPITER_STEP = 10  # days

# The clock of the calendar: Beijing's own time until 1928, then that of 120° East.
BEIJING = 116.4167 / 360.0
CHINA_TIME = (1929, 8.0 / 24.0)
# Since the reform of 1645 the solar terms follow the true Sun. Before, the year was cut into equal parts.
TRUE_SUN_SINCE = 1645

# Where the twelve stations of Jupiter begin: mansion and degree from the Treatise on Harmonics and Calendar in the Book of Han.
# A circle has 365.25 of these degrees. The first station is Xingji, which belongs to the Ox.
STATIONS = [(8, 12), (10, 8), (12, 16), (15, 5), (17, 7), (19, 12), (22, 16), (24, 9), (26, 18), (28, 12), (3, 5), (6, 10)]
HAN = -104  # 105 BC, when the calendar of these stations was made


def _longitude(julian_day: float, body: str) -> float:
    return places.ecliptic(body, julian_day)[0]


@lru_cache(maxsize=4096)
def _new_moon(near: float) -> float:
    return meeting(lambda jd: turned_by(_longitude(jd, "Moon") - _longitude(jd, "Sun")), near, 360.0 / MONTH)


@lru_cache(maxsize=1024)
def _winter_solstice(year: int) -> float:
    return sun_near(270.0, day_of_date(year, 12, 21))


def _day_in_china(julian_day: float, year: int) -> int:
    """The calendar day in China, counted from 1 January 1970."""
    since, offset = CHINA_TIME
    return math.floor(julian_day - UNIX_EPOCH + (offset if year >= since else BEIJING))


@lru_cache(maxsize=512)
def new_year(year: int) -> int:
    """The day of the Chinese New Year, counted from 1 January 1970.

    The month of the winter solstice is the eleventh. Of thirteen months between two solstices, the first in which the Sun enters no sign
    is a leap month and has no number of its own. The New Year is the first day of the second month after the eleventh.
    """
    solstice = _winter_solstice(year - 1)
    next_solstice = _winter_solstice(year)

    def day(moment):
        return _day_in_china(moment, year)

    def month_of(moment):
        start = _new_moon(moment)
        while day(start) > day(moment):
            start = _new_moon(start - MONTH)
        while day(following := _new_moon(start + MONTH)) <= day(moment):
            start = following
        return start

    months = [month_of(solstice)]
    while len(months) < 5:
        months.append(_new_moon(months[-1] + MONTH))
    first_days = [day(start) for start in months]
    has_leap_month = round((month_of(next_solstice) - months[0]) / MONTH) == 13
    if has_leap_month:
        for i in (1, 2):
            if year >= TRUE_SUN_SINCE:
                terms = [sun_near(270.0 + 30.0 * part, solstice + YEAR / 12 * part) for part in range(5)]
            else:
                terms = [solstice + (next_solstice - solstice) / 12 * part for part in range(5)]
            if not any(first_days[i] <= day(term) < first_days[i + 1] for term in terms):
                return first_days[3]
    return first_days[2]


def start_of_spring(year: int) -> int:
    """Lichun, when the Sun is halfway between the winter solstice and the spring equinox, in seconds from 1970."""
    return round((sun_near(315.0, day_of_date(year, 2, 4)) - UNIX_EPOCH) * 86400)


@lru_cache(maxsize=1)
def _station_edges() -> tuple:
    """Where the stations begin on the ecliptic, as longitudes of J2000: they stay with the stars."""
    mansions = _mansion_edges(HAN)
    start = day_of_date(HAN, 1, 1)
    longitude_shift, tilt_shift, tilt = nutation(float(terrestrial(start)))
    tilt = math.radians(tilt - tilt_shift)
    precession = _longitude_shift(start)
    edges = []
    for mansion, degree in STATIONS:
        ascension = math.radians(mansions[mansion - 1] + (degree - 1) * 360.0 / 365.25)
        edges.append((math.degrees(math.atan2(math.sin(ascension), math.cos(ascension) * math.cos(tilt))) + precession) % 360.0)
    return tuple(edges)


def _longitude_shift(julian_day: float) -> float:
    """What precession adds to a longitude from that day to J2000."""
    equinox = to_ecliptic(float(terrestrial(julian_day)))[0]
    return turned_by(float(angles(ecliptic_j2000() @ equinox)[0]))


def jupiter_stations(julian_days: np.ndarray) -> list:
    """Jupiter's places in the twelve stations, from 0 to 12: the whole part is the station, the rest is how far Jupiter is in it."""
    edges = np.array(_station_edges())
    widths = (np.roll(edges, -1) - edges) % 360.0
    longitudes = angles(turn(ecliptic_j2000(), places.vectors("Jupiter", terrestrial(julian_days))))[0]
    past = (longitudes[:, None] - edges) % 360.0
    stations = past.argmin(axis=1)
    return (stations + past.min(axis=1) / widths[stations]).tolist()


def jupiter_station(julian_day: float) -> float:
    return jupiter_stations(np.array([julian_day]))[0]


def cycle_start(year: int) -> int:
    return year - (year - FIRST_OF_A_CYCLE) % CYCLE


@lru_cache(maxsize=16)
def chinese_years(first: int) -> dict:
    """The sixty years from `first`, a year of the Wood Rat, and the beginning of the next.

    `new_years` are days and `springs` seconds from 1970; None where the planet data end. `jupiter` has a place in the stations for every
    tenth day from the day `jupiter_from`, going on over 12 without a jump.
    """

    def known(calculate, *args):
        try:
            return calculate(*args)
        except OutOfData:
            return None

    years = range(first, first + CYCLE + 1)
    start = math.floor(day_of_date(first, 1, 1) - UNIX_EPOCH)
    days = range(start, start + round((CYCLE + 1.3) * YEAR), JUPITER_STEP)
    julian_days = UNIX_EPOCH + np.array(days)
    line = []
    for place in jupiter_stations(julian_days[julian_days < LAST_DAY]):
        before = line[-1] if line else place
        line.append(round(before + (place - before + 6.0) % 12.0 - 6.0, 3))
    return {
        "first": first,
        "new_years": [known(new_year, year) for year in years],
        "springs": [known(start_of_spring, year) for year in years],
        "jupiter_from": start,
        "jupiter_step": JUPITER_STEP,
        "jupiter": line,
    }
