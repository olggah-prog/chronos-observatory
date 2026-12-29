"""Life periods: the times when a slow planet stands in aspect to a planet or angle of a birth chart.

Because of the Earth's own way around the Sun, a slow planet turns back for some months in every year. So it often passes the same
place three times, seldom five times, and all of that is one period: from the day it first comes within the orb to the day it last leaves
it. In between it may be outside of the orb for a while. Sometimes it turns back just before the exact place; then the period has no pass,
and only a day when it comes nearest.
"""
import numpy as np

from astronomy import places
from astronomy.frames import ayanamsha
from astronomy.houses import angles_of_place
from astronomy.times import terrestrial
from moments import Moment
from sky_engine import FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, SUPPORTED_ZODIACS, _zodiac_name

MOVING = ("Saturn", "Uranus", "Neptune", "Pluto")
BIRTH = ("Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")
ASPECTS = {"conjunction": (0.0,), "opposition": (180.0,), "square": (90.0, -90.0), "trine": (120.0, -120.0), "sextile": (60.0, -60.0)}
ANGLES = ("ASC", "DSC", "MC", "IC")  # as everywhere on the page, they take part only in conjunctions
ORB = 1.0  # degrees, the usual one of transits on the page
STEP = 10.0  # days
CLOSE = 1e-4  # days: the search ends when it moves by less, and by then it is much closer than that
SAME = 1100.0  # days: a longer time between two visits means another period. The next one is at least seven years later
LONGEST = 45000.0  # days that a list may cover


def _crossing(value, low, high):
    """Where `value` passes zero between each `low` and `high`, for arrays of days: the Illinois method, which asks for few places."""
    at_low, at_high = value(low), value(high)
    best = low
    for _ in range(40):
        flat = at_high == at_low
        found = np.where(flat, low, (low * at_high - high * at_low) / np.where(flat, 1.0, at_high - at_low))
        at_found = value(found)
        done = np.max(np.abs(found - best)) < CLOSE
        best = found
        if done:
            break
        other = (at_found >= 0) != (at_high >= 0)
        low, at_low = np.where(other, high, low), np.where(other, at_high, at_low / 2.0)
        high, at_high = found, at_found
    return best


def _birth_places(birth: Moment, latitude, longitude, zodiac: str, has_time: bool) -> dict:
    """Longitudes to look at. Without the hour of birth the Moon can be several degrees off, and there are no angles."""
    day = birth.julian_day
    found = {name: places.ecliptic(name, day, zodiac)[0] for name in BIRTH if has_time or name != "Moon"}
    if has_time and latitude is not None and longitude is not None:
        shift = 0.0 if zodiac == "tropical" else float(ayanamsha(float(terrestrial(day)), zodiac))
        ascendant, midheaven = angles_of_place(day, latitude, longitude)[:2]
        found.update((name, (place - shift) % 360.0) for name, place in zip(ANGLES, (ascendant, ascendant + 180.0, midheaven, midheaven + 180.0)))
    return found


def _track(body: str, start: float, end: float, zodiac: str) -> tuple:
    """Days and longitudes that go on beyond 360°, with every station among them, so that in between the body goes one way only."""
    days = np.linspace(start, end, int(np.ceil((end - start) / STEP)) + 1)
    along = places.ecliptic(body, days, zodiac)[:, 0]
    way = np.diff(np.unwrap(along, period=360.0)) >= 0
    around = np.flatnonzero(way[:-1] != way[1:])
    stations = _crossing(lambda jd: places.speed(body, jd, zodiac), days[around], days[around + 2]) if len(around) else days[:0]
    order = np.argsort(np.concatenate([days, stations]), kind="stable")
    days = np.concatenate([days, stations])[order]
    along = np.concatenate([along, places.ecliptic(body, stations, zodiac)[:, 0] if len(stations) else stations])[order]
    return days, np.unwrap(along, period=360.0)


def _periods_of(body: str, targets: list, start: float, end: float, zodiac: str) -> list:
    """The periods of one moving body with each of `targets`, which are (point, aspect, longitude)."""
    days, track = _track(body, start, end, zodiac)
    crossings = []  # (target, kind, index of the step), where kind is the distance from the exact place
    for number, (_, _, place) in enumerate(targets):
        for turn in range(int(np.floor((track.min() - place - ORB) / 360.0)), int(np.ceil((track.max() - place + ORB) / 360.0)) + 1):
            for offset in (0.0, -ORB, ORB):
                above = track - (place + 360.0 * turn + offset) >= 0
                crossings += [(number, offset, step) for step in np.flatnonzero(above[:-1] != above[1:])]
    if not crossings:
        return []
    goals = np.array([targets[number][2] + offset for number, offset, _ in crossings])
    steps = np.array([step for _, _, step in crossings])
    exact = _crossing(lambda jd: (places.ecliptic(body, jd, zodiac)[:, 0] - goals + 180.0) % 360.0 - 180.0, days[steps], days[steps + 1])

    found = []
    for number, (point, aspect, place) in enumerate(targets):
        mine = sorted((day, offset) for day, (which, offset, _) in zip(exact, crossings) if which == number)
        edges = [day for day, offset in mine if offset]
        if abs((track[0] - place + 180.0) % 360.0 - 180.0) <= ORB:
            edges.insert(0, start)
        if len(edges) % 2:
            edges.append(end)
        groups = []
        for visit in zip(edges[::2], edges[1::2]):
            if groups and visit[0] - groups[-1][-1][1] < SAME:
                groups[-1].append(visit)
            else:
                groups.append([visit])
        for visits in groups:
            first, last = visits[0][0], visits[-1][1]
            passes = [day for day, offset in mine if not offset and first <= day <= last]
            inside = days[(days >= first) & (days <= last)]
            away = np.abs((places.ecliptic(body, inside, zodiac)[:, 0] - place + 180.0) % 360.0 - 180.0) if len(inside) and not passes else []
            nearest = None if passes or not len(inside) else int(np.argmin(away))
            found.append({
                "body": body, "aspect": aspect, "point": point, "visits": visits, "passes": passes,
                "nearest": None if nearest is None else (inside[nearest], float(away[nearest])),
            })
    return found


def _since(born: float, period: dict):
    """What a period still has after the birth, or None. That a planet stands at its own place at the birth is no period."""
    if period["visits"][0][0] > born:
        return {**period, "from_birth": False}
    visits = [(max(begin, born), end) for begin, end in period["visits"] if end > born]
    if not visits or (period["body"] == period["point"] and period["aspect"] == "conjunction"):
        return None
    nearest = period["nearest"]
    return {**period, "visits": visits, "passes": [day for day in period["passes"] if day > born], "nearest": nearest if nearest and nearest[0] > born else None, "from_birth": True}


def list_periods(birth: Moment, start: Moment, end: Moment, latitude=None, longitude=None, zodiac: str = "sidereal", has_time: bool = True) -> list:
    """All periods that touch the time from `start` to `end`, by their beginning. None begins before the birth."""
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")
    if not FIRST_MOMENT <= birth <= LAST_MOMENT:
        raise ValueError(OUT_OF_CALENDAR)
    if end.julian_day - start.julian_day > LONGEST:
        raise ValueError("Ask for a shorter time at once.")
    # Periods are looked for beyond the asked time, so that they are whole; what was before the birth is cut off afterwards.
    born = birth.julian_day
    first = max(max(start.julian_day, born) - 2 * SAME, FIRST_MOMENT.julian_day)
    last = min(end.julian_day + 2 * SAME, LAST_MOMENT.julian_day)
    if first >= last:
        return []
    name = _zodiac_name(zodiac)
    targets = [
        (point, aspect, (place + angle) % 360.0)
        for point, place in _birth_places(birth, latitude, longitude, name, has_time).items() for aspect, angles in ASPECTS.items() for angle in angles
        if aspect == "conjunction" or point not in ANGLES
    ]
    found = [period for body in MOVING for period in _periods_of(body, targets, first, last, name)]
    found = [period for period in (_since(born, period) for period in found) if period]
    found = [period for period in found if period["visits"][0][0] < end.julian_day and period["visits"][-1][1] > start.julian_day]

    def iso(day):
        return Moment.nearest_minute(day).isoformat()

    return [{
        "body": period["body"], "aspect": period["aspect"], "point": period["point"],
        "from_birth": period["from_birth"],  # it had begun before
        "visits": [[iso(day) for day in visit] for visit in period["visits"]],
        "passes": [iso(day) for day in period["passes"]],
        "nearest": period["nearest"] and {"utc": iso(period["nearest"][0]), "orb": round(period["nearest"][1], 3)},
    } for period in sorted(found, key=lambda period: period["visits"][0][0])]
