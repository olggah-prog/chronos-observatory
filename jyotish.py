"""The chart as Indian astrology, Jyotish, has it: nine grahas and the Ascendant in the zodiac of Lahiri.

The page draws it as a square (frontend/src/utils/jyotish.js). Signs are counted from the star Chitra, Spica, by the
ayanamsha that the calendar reform of India took in 1955. The rest of the site keeps to Fagan/Bradley, 0.88° away.
"""
from datetime import datetime
from typing import Union

import swisseph as swe

from comet_engine import star_of_date, year_of
from mansions import _nakshatra_table
from moments import Moment
from sky_engine import _use_ephemeris

# In the order of the days of the week, with the lunar nodes at the end. The nodes are the mean ones, as on the wheel.
GRAHAS = {
    "Sun": swe.SUN, "Moon": swe.MOON, "Mars": swe.MARS, "Mercury": swe.MERCURY, "Jupiter": swe.JUPITER,
    "Venus": swe.VENUS, "Saturn": swe.SATURN, "NNode": swe.MEAN_NODE,
}
NAKSHATRA = 360.0 / 27.0

# The 120 years of Vimshottari. Each nakshatra has the next lord, beginning with Ketu for Ashvini.
DASHA_YEARS = (("SNode", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10), ("Mars", 7), ("NNode", 18), ("Jupiter", 16), ("Saturn", 19), ("Mercury", 17))
YEAR = 365.25  # days


def _ayanamsha(jd: float, mode: int) -> float:
    """How far the zodiac is behind the tropical one. The mode is kept per thread, so it is set back for the other answers."""
    swe.set_sid_mode(mode)
    try:
        return swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1]
    finally:
        swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)


def grahas_at(jd: float) -> list:
    """[name, longitude, degrees a day] of the nine at a Julian day in Universal Time."""
    shift = _ayanamsha(jd, swe.SIDM_LAHIRI)
    found = []
    for name, body in GRAHAS.items():
        values = swe.calc_ut(jd, body, swe.FLG_SWIEPH | swe.FLG_SPEED)[0]
        found.append([name, (values[0] - shift) % 360.0, values[3]])
    node = found[-1]
    return found + [["SNode", (node[1] + 180.0) % 360.0, node[2]]]


def dasha_beginning(moon: float) -> dict:
    """Whose period it is for this longitude of the Moon, and how many days before that moment it began."""
    passed = (moon % 360.0) / NAKSHATRA
    index = int(passed) % 9
    lord, years = DASHA_YEARS[index]
    return {"lord": lord, "began_days_before": (passed % 1.0) * years * YEAR}


def jyotish_chart(dt: Union[datetime, Moment], latitude: float, longitude: float) -> dict:
    """What a birth chart needs. `ring_shift` is how far the nakshatras on the wheel, which begin at a star (mansions.py), are from these."""
    _use_ephemeris()
    moment = Moment.of(dt)
    jd = moment.julian_day
    shift = _ayanamsha(jd, swe.SIDM_LAHIRI)
    grahas = grahas_at(jd)
    table = _nakshatra_table()
    first = table["starts_at"] - 1
    star = star_of_date(table["nakshatras"][first], year_of(jd))[0]
    ascendant = swe.houses(jd, latitude, longitude, b"W")[1][0]
    return {
        "timestamp_utc": moment.isoformat(),
        "ayanamsha": round(shift, 6),
        "behind_fagan_bradley": round(_ayanamsha(jd, swe.SIDM_FAGAN_BRADLEY) - shift, 6),
        "ring_shift": round((star - shift - first * NAKSHATRA + 180.0) % 360.0 - 180.0, 4),
        "ascendant": round((ascendant - shift) % 360.0, 6) % 360.0,
        "grahas": [{"name": name, "longitude": round(place, 6) % 360.0, "speed": round(speed, 6)} for name, place, speed in grahas],
        "dasha": dasha_beginning(grahas[1][1]),
    }


def grahas_by_day(dt: Union[datetime, Moment], days: int) -> dict:
    """The nine once a day from `dt` on, at the same hour: longitudes, and whether they go backwards."""
    _use_ephemeris()
    start = Moment.of(dt).julian_day
    rows = [grahas_at(start + day) for day in range(days)]
    return {
        "names": [name for name, _, _ in rows[0]],
        "days": [[round(place, 3) % 360.0 for _, place, _ in row] for row in rows],
        "backwards": [[int(speed < 0) for _, _, speed in row] for row in rows],
    }
