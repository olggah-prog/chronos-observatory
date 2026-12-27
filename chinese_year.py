"""The Chinese years with their twelve animals, and Jupiter, by which the years were told at first.

The page draws them as a dial (frontend/src/utils/yearAnimals.js).
"""
import math
from functools import lru_cache

import swisseph as swe

from comet_engine import _mansion_edges
from sky_engine import _use_ephemeris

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


def _turn(angle: float) -> float:
    return (angle + 180.0) % 360.0 - 180.0


def _longitude(julian_day: float, body: int) -> float:
    return swe.calc_ut(julian_day, body, swe.FLG_SWIEPH)[0][0]


def _sun_at(longitude: float, near: float) -> float:
    """When the Sun is at a tropical longitude, close to `near`."""
    for _ in range(8):
        step = _turn(_longitude(near, swe.SUN) - longitude) / 360.0 * YEAR
        near -= step
        if abs(step) < 1e-6:
            break
    return near


def _new_moon(near: float) -> float:
    for _ in range(12):
        step = _turn(_longitude(near, swe.MOON) - _longitude(near, swe.SUN)) / 360.0 * MONTH
        near -= step
        if abs(step) < 1e-6:
            break
    return near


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
    _use_ephemeris()
    solstice = _sun_at(270.0, swe.julday(year - 1, 12, 21))
    next_solstice = _sun_at(270.0, solstice + YEAR)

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
                terms = [_sun_at(270.0 + 30.0 * part, solstice + YEAR / 12 * part) for part in range(5)]
            else:
                terms = [solstice + (next_solstice - solstice) / 12 * part for part in range(5)]
            if not any(first_days[i] <= day(term) < first_days[i + 1] for term in terms):
                return first_days[3]
    return first_days[2]


def start_of_spring(year: int) -> int:
    """Lichun, when the Sun is halfway between the winter solstice and the spring equinox, in seconds from 1970."""
    _use_ephemeris()
    return round((_sun_at(315.0, swe.julday(year, 2, 4)) - UNIX_EPOCH) * 86400)


@lru_cache(maxsize=1)
def _station_edges() -> tuple:
    """Where the stations begin on the ecliptic, as longitudes of J2000: they stay with the stars."""
    mansions = _mansion_edges(HAN)
    start = swe.julday(HAN, 1, 1)
    tilt = math.radians(swe.calc_ut(start, swe.ECL_NUT)[0][1])
    precession = _longitude_shift(start)
    edges = []
    for mansion, degree in STATIONS:
        ascension = math.radians(mansions[mansion - 1] + (degree - 1) * 360.0 / 365.25)
        edges.append((math.degrees(math.atan2(math.sin(ascension), math.cos(ascension) * math.cos(tilt))) + precession) % 360.0)
    return tuple(edges)


def _longitude_shift(julian_day: float) -> float:
    """What precession adds to a longitude from that day to J2000."""
    return _turn(swe.calc_ut(julian_day, swe.SUN, swe.FLG_SWIEPH | swe.FLG_J2000)[0][0] - _longitude(julian_day, swe.SUN))


def jupiter_station(julian_day: float) -> float:
    """Jupiter's place in the twelve stations, from 0 to 12: the whole part is the station, the rest is how far Jupiter is in it."""
    edges = _station_edges()
    longitude = swe.calc_ut(julian_day, swe.JUPITER, swe.FLG_SWIEPH | swe.FLG_J2000)[0][0]
    station = min(range(12), key=lambda i: (longitude - edges[i]) % 360.0)
    return station + ((longitude - edges[station]) % 360.0) / ((edges[(station + 1) % 12] - edges[station]) % 360.0)


def cycle_start(year: int) -> int:
    return year - (year - FIRST_OF_A_CYCLE) % CYCLE


@lru_cache(maxsize=16)
def chinese_years(first: int) -> dict:
    """The sixty years from `first`, a year of the Wood Rat, and the beginning of the next.

    `new_years` are days and `springs` seconds from 1970; None where the planet data end. `jupiter` has a place in the stations for every
    tenth day from the day `jupiter_from`, going on over 12 without a jump.
    """
    _use_ephemeris()

    def known(calculate, *args):
        try:
            return calculate(*args)
        except swe.Error:
            return None

    years = range(first, first + CYCLE + 1)
    start = math.floor(swe.julday(first, 1, 1) - UNIX_EPOCH)
    days = range(start, start + round((CYCLE + 1.3) * YEAR), JUPITER_STEP)
    places = []
    for day in days:
        place = known(jupiter_station, UNIX_EPOCH + day)
        if place is None:
            break
        before = places[-1] if places else place
        places.append(round(before + (place - before + 6.0) % 12.0 - 6.0, 3))
    return {
        "first": first,
        "new_years": [known(new_year, year) for year in years],
        "springs": [known(start_of_spring, year) for year in years],
        "jupiter_from": start,
        "jupiter_step": JUPITER_STEP,
        "jupiter": places,
    }
