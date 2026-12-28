"""Returns: when a planet comes back to the place that it had at a birth.

The Sun does so once a year and the Moon once in 27 days. Saturn needs about 29 years, and often passes its
place three times then, as it turns back for some months in every year. The place is one in the zodiac of the
chart, so a sidereal return and a tropical one are at different moments.
"""
from datetime import timedelta

import numpy as np

from astronomy import places
from moments import Moment
from sky_engine import FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, SUPPORTED_ZODIACS, _zodiac_name

# For each body the days of a full circle on average, among the stars and from equinox to equinox; the days from one place
# that is looked at to the next; the longest time between two returns; the longest from the first to the last pass of one
# return; and the longest time that a list may cover.
BODIES = {
    "Sun": ((365.25636, 365.24219), 10.0, 368.0, 0.0, 45000.0),
    "Moon": ((27.321662, 27.321582), 1.0, 30.0, 0.0, 400.0),
    "Saturn": ((10759.22, 10746.94), 10.0, 11600.0, 300.0, 45000.0),
}
PRECISION = 1e-5  # days
SAME = 0.002  # days: a return found last time is not found again
NO_EARLIER = "There is no earlier return: this is the first one after the birth."


def _zero(value, low, high):
    """Where `value` passes zero between each `low` and `high`, for arrays of days."""
    if not len(low):
        return low
    before = value(low) >= 0
    while np.max(high - low) > PRECISION:
        middle = (low + high) / 2.0
        same = (value(middle) >= 0) == before
        low, high = np.where(same, middle, low), np.where(same, high, middle)
    return (low + high) / 2.0


def _passes(body: str, place: float, start: float, end: float, zodiac: str) -> np.ndarray:
    """All days between two on which the body stands at the longitude `place`."""
    step = BODIES[body][1]
    days = np.linspace(start, end, int(np.ceil((end - start) / step)) + 1)

    def away(jd):
        return (places.ecliptic(body, jd, zodiac)[:, 0] - place + 180.0) % 360.0 - 180.0

    if body == "Saturn":
        # It may pass the place, turn, and pass it again before the next step, so the turns near the place are looked at too.
        speeds = places.speed(body, days, zodiac)
        near = np.abs(away(days)) < 2.0
        turns = np.flatnonzero(((speeds[:-1] >= 0) != (speeds[1:] >= 0)) & (near[:-1] | near[1:]))
        days = np.sort(np.concatenate([days, _zero(lambda jd: places.speed(body, jd, zodiac), days[turns], days[turns + 1])]))
    offsets = away(days)
    # At the other side of the zodiac the sign changes as well.
    crossed = np.flatnonzero(((offsets[:-1] >= 0) != (offsets[1:] >= 0)) & (np.abs(offsets[1:] - offsets[:-1]) < 180.0))
    return _zero(away, days[crossed], days[crossed + 1])


def _between(birth: Moment, body: str, start: float, end: float, zodiac: str) -> list:
    """(day, return) for each pass of the body from the day `start` until before `end`."""
    circles, _, _, spread, _ = BODIES[body]
    circle = circles[zodiac == "tropical"]
    zodiac = _zodiac_name(zodiac)
    born = birth.julian_day
    # Those of the same return may be outside the asked time. Around the birth itself there is none yet.
    first = max(start - spread, born + circle / 2.0)
    last = min(end + spread, LAST_MOMENT.julian_day)
    if first >= last:
        return []
    days = _passes(body, places.ecliptic(body, born, zodiac)[0], first, last, zodiac)
    if not len(days):
        return []
    numbers = np.round((days - born) / circle).astype(int)
    backwards = places.speed(body, days, zodiac) < 0
    found = []
    for i, (day, number) in enumerate(zip(days, numbers)):
        if start <= day < end:
            found.append((day, {
                "body": body,
                "exact_utc": Moment.nearest_minute(day).isoformat(),
                "number": int(number),
                "pass": int(np.sum(numbers[:i + 1] == number)),
                "passes": int(np.sum(numbers == number)),
                "retrograde": bool(backwards[i]),
            }))
    return found


def _check(body: str, zodiac: str) -> None:
    if body not in BODIES:
        raise ValueError("Returns are calculated for the Sun, the Moon and Saturn.")
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")


def list_returns(birth: Moment, body: str, start: Moment, end: Moment, zodiac: str = "sidereal") -> list:
    """All returns after the birth, from `start` until before `end`."""
    _check(body, zodiac)
    if (end - start) / timedelta(days=1) > BODIES[body][4]:
        raise ValueError("Ask for a shorter time at once.")
    return [found for _, found in _between(birth, body, start.julian_day, end.julian_day, zodiac)]


def find_return(birth: Moment, body: str, dt: Moment, backwards: bool = False, zodiac: str = "sidereal") -> dict:
    """The next or previous return after the birth."""
    _check(body, zodiac)
    if not FIRST_MOMENT <= birth <= LAST_MOMENT:
        raise ValueError(OUT_OF_CALENDAR)
    longest = BODIES[body][2]
    here = dt.julian_day
    if backwards:
        found = _between(birth, body, here - longest, here - SAME, zodiac)
        if not found:
            raise ValueError(NO_EARLIER)
        return found[-1][1]
    here = max(here, birth.julian_day) + SAME
    # Soon after the birth there can be almost half a circle in which nothing counts as a return.
    found = _between(birth, body, here, here + 1.5 * longest, zodiac)
    if not found:
        raise ValueError(OUT_OF_CALENDAR)
    return found[0][1]
