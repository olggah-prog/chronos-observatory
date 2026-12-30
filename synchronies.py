"""What fell together in time: the sky and the Earth around one day, for the list of the page.

Nothing here says that one thing causes another. The sky is calculated, the events of history and the people come from Wikidata.
Events of our own page (frontend/src/data/history.json) and the slow aspects are put in by the page itself.
"""
from datetime import timedelta
from itertools import combinations
from typing import Optional

import numpy as np

from astronomy import places, stars
from celestial_events import list_events
from comet_engine import comets_at
from events_of_history import NEAR, day_number, events_around
from moments import Moment
from names import name_people
from people_search import people_on_days
from risings import list_parans
from sky_engine import COSMOGRAM_STARS, FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, SEASON_POINTS, SUPPORTED_ZODIACS, ZODIAC_SIGNS, _zodiac_name

BODIES = ("Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")  # the slower one of two is later here
ASPECTS = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}
PHASES = ("New Moon", "First Quarter", "Full Moon", "Last Quarter")
AROUND = NEAR  # days on either side in which the sky is looked at
STEP = 0.25  # days. A curve of the third degree through four of these places is good to a second of time, for the Moon as well
MARGIN = 4  # steps more on both sides

MANY_RETROGRADE = 4  # of the eight planets: one day in six has so many, one in 23 five, one in 140 six
EXACT = 1.0  # degrees: what planets form together counts only as near as this; Olga's rule
ONE_WIDER = 2.0  # one of the aspects in a figure of four may be so wide
# Figures of three and four planets, by the distances from each to the next one around the zodiac. All aspects have to be exact, in those of four all but one.
# Four planets joined in a ring by aspects are told without a name as well.
# In those of three, the planet between the first two distances is the one in the middle.
FIGURES = (
    ("Grand cross", (90, 90, 90, 90)), ("Mystic rectangle", (60, 120, 60, 120)), ("Kite", (60, 60, 120, 120)),
    ("T-square", (90, 90, 180)), ("Triangle", (60, 120, 180)), ("Triangle", (120, 60, 180)),
    ("Small trine", (60, 60, 240)), ("Grand trine", (120, 120, 120)), ("Yod", (150, 150, 60)),
)
SLOW = {"Saturn", "Uranus", "Neptune", "Pluto"}  # what these form alone stands for months and says little about a day
NARROW = 10.0  # degrees: a midpoint between planets that are nearer to each other is no more than a conjunction
MOST_PARANS, MOST_STARS, MOST_FIGURES, MOST_MIDPOINTS = 3, 3, 4, 3  # the closest ones

# The order of the list, as Olga wants it: what is seen in the sky, then many retrograde planets, conjunctions, figures, other aspects, parans, midpoints, new signs, and stations last.
ORDER = {
    "eclipse": 100, "comet": 95, "season": 92, "phase": 90, "quarter": 84, "star": 75, "retrogrades": 65, "conjunction": 60, "figure": 55,
    "aspect": 30, "paran": 28, "midpoint": 22, "sign": 10, "station": 1,
}

# What is rare weighs more. Of two bodies the faster one says how rare the aspect is.
_RARE = {"Sun": 2, "Mercury": 1, "Venus": 1, "Mars": 2, "Jupiter": 5, "Saturn": 7, "Uranus": 9, "Neptune": 10, "Pluto": 10}
_STRONG = {"conjunction": 1.0, "opposition": 0.8, "square": 0.6, "trine": 0.5, "sextile": 0.3}


def _roots(days: np.ndarray, values: np.ndarray, slope: bool = False) -> list:
    """Where a smooth row of values passes zero, or with `slope` where it turns back: [(day, whether it grows there)]."""
    signs = np.diff(values) if slope else values
    found = []
    for i in np.flatnonzero((signs[:-1] >= 0) != (signs[1:] >= 0)):
        # A jump from 180 to -180 degrees is no passage.
        if abs(signs[i + 1] - signs[i]) > 90.0 or not 1 <= i <= len(values) - 4:
            continue
        curve = np.polynomial.Polynomial.fit(np.arange(-1, 3) + 0.0, values[i - 1:i + 3], 3, domain=[-1, 1], window=[-1, 1])
        curve = curve.deriv() if slope else curve
        low, high = (0.0, 2.0) if slope else (-0.01, 1.01)
        roots = [root.real for root in np.atleast_1d(curve.roots()) if abs(root.imag) < 1e-9 and low <= root.real <= high]
        if roots:
            root = min(roots, key=lambda x: abs(x - (1.0 if slope else 0.5)))
            found.append((float(days[i] + root * STEP), bool(signs[i + 1] >= 0)))
    return found


def sky_around(start: Moment, end: Moment, zodiac: str) -> list:
    """Exact aspects, stations, new signs and phases of the Moon from `start` until before `end`: { kind, utc, weight, ... }. What is `minor` is told only on its own day."""
    first, last = start.julian_day, end.julian_day
    days = np.arange(first - MARGIN * STEP, last + (MARGIN + 1) * STEP, STEP)
    along = {body: np.unwrap(places.ecliptic(body, days, zodiac)[:, 0], period=360.0) for body in (*BODIES, "Moon")}
    found = []

    def add(day, **event):
        if first <= day < last:
            found.append({"utc": Moment.nearest_minute(day).isoformat(), **event})

    def wrapped(values):
        return (values + 180.0) % 360.0 - 180.0

    for number, faster in enumerate(BODIES):
        for slower in BODIES[number + 1:]:
            apart = along[faster] - along[slower]
            for angle, name in ASPECTS.items():
                for turn in {angle, -angle % 360}:
                    for day, _ in _roots(days, wrapped(apart - turn)):
                        rare = max(_RARE[faster], _RARE[slower] / 3.0) if faster == "Sun" else _RARE[faster]
                        weight = rare * _STRONG[name]
                        place = ORDER["conjunction" if name == "conjunction" else "aspect"]
                        add(day, kind="aspect", planet1=faster, planet2=slower, type=name, weight=round(place + weight / 3.0, 2), minor=name != "conjunction" and weight < 2)
        if faster != "Sun":
            for day, forward in _roots(days, along[faster], slope=True):
                add(day, kind="station", body=faster, retrograde=not forward, weight=ORDER["station"])
        for border in range(12):
            for day, forward in _roots(days, wrapped(along[faster] - 30.0 * border)):
                # Going backwards, a planet comes into the sign before the border.
                add(day, kind="sign", body=faster, sign=ZODIAC_SIGNS[border if forward else (border - 1) % 12], retrograde=not forward, weight=ORDER["sign"] + _RARE[faster], minor=_RARE[faster] < 4)
    for quarter, name in enumerate(PHASES):
        for day, _ in _roots(days, wrapped(along["Moon"] - along["Sun"] - 90.0 * quarter)):
            add(day, kind="phase", name=name, weight=ORDER["quarter" if quarter % 2 else "phase"], minor=quarter % 2 == 1)
    tropical = np.unwrap(places.ecliptic("Sun", days)[:, 0], period=360.0)
    for name, degree in SEASON_POINTS:
        for day, _ in _roots(days, wrapped(tropical - degree)):
            add(day, kind="season", name=name, weight=ORDER["season"])
    return found


def _off(angle):
    """How far an angle is from zero, in degrees."""
    return np.abs((angle + 180.0) % 360.0 - 180.0)


def _figure(place: dict, names: tuple):
    """(name, planets in their order around the zodiac, the largest orb) of the figure that these planets form, or None."""
    around = sorted(names, key=lambda name: place[name] % 360.0)
    widest = EXACT
    if len(names) == 4:
        ring = _ring(place, names)
        if ring is None:
            return None
        widest = ONE_WIDER
    for figure, steps in FIGURES:
        if len(steps) != len(names):
            continue
        for turn in range(len(names)):
            order = around[turn:] + around[:turn]
            where = np.concatenate([[0], np.cumsum(steps[:-1])])
            orb = max(float(_off(place[order[b]] - place[order[a]] - (where[b] - where[a]))) for a, b in combinations(range(len(names)), 2))
            if orb <= widest:
                return figure, order, orb
    if len(names) == 4:
        # Begin after the widest gap, so that neighbours stand together.
        turn = max(range(4), key=lambda index: (place[around[index]] - place[around[index - 1]]) % 360.0)
        return "Figure of four", around[turn:] + around[:turn], ring
    return None


def _ring(place: dict, names: tuple):
    """The largest orb of four planets joined in a ring by aspects, all of them exact but one that may be a little wider; or None."""
    def orb(one, other):
        apart = float(_off(place[one] - place[other]))
        return min(abs(apart - angle) for angle in ASPECTS if angle)

    a, b, c, d = names
    found = []
    for ring in ((a, b, c, d), (a, b, d, c), (a, c, b, d)):
        orbs = sorted(orb(ring[index - 1], ring[index]) for index in range(4))
        if orbs[2] <= EXACT and orbs[3] <= ONE_WIDER:
            found.append(orbs[3])
    return min(found, default=None)


def standing(start: Moment, end: Moment, zodiac: str) -> list:
    """What the planets form together during the day, each where it is closest: many of them retrograde, conjunctions with each other
    and with stars, figures of three and four, midpoints. `all_day` says that no exact moment is meant."""
    days = np.linspace(start.julian_day, end.julian_day, 5)
    along = {body: places.ecliptic(body, days, zodiac)[:, 0] for body in BODIES}
    common = {"utc": (start + (end - start) / 2).isoformat(), "all_day": True}
    found = []
    # A planet that turns on this day counts as retrograde, since it was for a part of it.
    backwards = [body for body in BODIES if min(np.diff(np.unwrap(along[body], period=360.0))) < 0]
    if len(backwards) >= MANY_RETROGRADE:
        found.append({**common, "kind": "retrogrades", "bodies": backwards, "weight": ORDER["retrogrades"] + len(backwards) - MANY_RETROGRADE})

    near_stars = []
    for star, (longitude, *_) in zip(COSMOGRAM_STARS, stars.ecliptic(COSMOGRAM_STARS, float(days[2]), zodiac).tolist()):
        for body in BODIES:
            orb = float(min(_off(along[body] - longitude)))
            if orb <= EXACT:
                near_stars.append({**common, "kind": "star", "planet1": body, "star": star, "type": "conjunction", "orb": round(orb, 2), "weight": round(ORDER["star"] - orb, 2)})
    found += sorted(near_stars, key=lambda event: event["orb"])[:MOST_STARS]

    figures, middles, groups = {}, {}, {}
    for index in range(len(days)):
        place = {body: float(along[body][index]) for body in BODIES}
        for size in (4, 3):
            for names in combinations(BODIES, size):
                if set(names) <= SLOW:
                    continue
                figure = _figure(place, names)
                if figure and (names not in figures or figure[2] < figures[names][2]):
                    figures[names] = figure
        for middle in BODIES:
            for one, other in combinations([body for body in BODIES if body != middle], 2):
                wide = (place[other] - place[one] + 180.0) % 360.0 - 180.0
                orb = float(_off(place[middle] - place[one] - wide / 2.0))
                if orb <= EXACT and abs(wide) >= NARROW and not {one, middle, other} <= SLOW:
                    key = tuple(sorted((one, middle, other)))
                    if key not in middles or orb < middles[key][1]:
                        middles[key] = ((one, middle, other), orb)
        # From each planet on, those that all stand within the orb.
        for first in BODIES:
            ahead = {body: (place[body] - place[first]) % 360.0 for body in BODIES}
            names = tuple(body for body in BODIES if ahead[body] <= EXACT)
            if len(names) > 1:
                groups[names] = min(max(ahead[body] for body in names), groups.get(names, 360.0))

    for names, orb in groups.items():
        if any(set(names) < set(more) for more in groups):
            continue
        found.append({**common, "kind": "close", "bodies": list(names), "type": "conjunction", "orb": round(orb, 2), "weight": round(ORDER["conjunction"] + 2 * len(names) - 5 - orb / 10, 2)})
    whole = [(names, figure) for names, figure in figures.items() if not any(set(names) < set(more) for more in figures)]
    for names, (figure, order, orb) in sorted(whole, key=lambda item: (-len(item[0]), item[1][2]))[:MOST_FIGURES]:
        found.append({**common, "kind": "figure", "type": figure, "bodies": order, "orb": round(orb, 2), "weight": round(ORDER["figure"] + 2 * (len(names) - 3) - orb / 2, 2),
                      **({"middle": order[1]} if len(names) == 3 and figure != "Grand trine" else {})})
    rest = [middle for key, middle in middles.items() if not any(set(key) <= set(names) for names in figures)]
    for order, orb in sorted(rest, key=lambda item: item[1])[:MOST_MIDPOINTS]:
        found.append({**common, "kind": "midpoint", "bodies": list(order), "middle": order[1], "orb": round(orb, 2), "weight": round(ORDER["midpoint"] - orb, 2)})
    return found


def _parans(start: Moment, end: Moment, lat: float, lon: float) -> list:
    """The closest parans of the day at the place, those of two planets first."""
    closest = sorted(list_parans(start, end, lat, lon), key=lambda paran: (paran["star"], paran["orb"]))[:MOST_PARANS]
    return [{**paran, "kind": "paran", "utc": paran["middle_utc"], "weight": ORDER["paran"] - index} for index, paran in enumerate(closest)]


def _comets_seen(start: Moment, end: Moment) -> list:
    """The comets that the naked eye could see on this day."""
    seen = {}
    for day in np.linspace(start.julian_day, end.julian_day, 3):
        for comet in comets_at(float(day)):
            if comet["bright"]:
                seen.setdefault(comet["id"], comet)
    return [{"utc": (start + (end - start) / 2).isoformat(), "all_day": True, "kind": "comet_seen", "comet": comet["id"], "name": comet["name"], "magnitude": comet["magnitude"], "weight": ORDER["comet"]}
            for comet in seen.values()]


def _eclipses_and_comets(start: Moment, end: Moment) -> list:
    found = []
    for event in list_events(start, end, ["eclipse", "comet_perihelion", "comet_record"]):
        data = event["data"]
        common = {"utc": event["start_utc"], "kind": event["kind"]}
        if event["kind"] == "eclipse":
            found.append({**common, "body": data["body"], "type": data["type"], "weight": ORDER["eclipse"]})
        elif event["kind"] == "comet_perihelion" and any(comet["id"] == data["comet"] and comet["returning"] for comet in comets_at(Moment.parse(event["start_utc"]).julian_day)):
            # Only of a comet that the naked eye could see during this return.
            found.append({**common, "comet": data["comet"], "name": event["title"].removesuffix(" nearest to the Sun"), "weight": ORDER["comet"]})
    return found


def synchronies(day: str, start: Moment, end: Moment, zodiac: str = "sidereal", language: str = "en", place: Optional[tuple] = None) -> dict:
    """`place` is (latitude, longitude), for the parans. `day` is the Gregorian date at the place, and `start` and `end` are the beginning of it and of the next one."""
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")
    if not timedelta(0) < end - start <= timedelta(days=2):
        raise ValueError("Ask for one day.")
    if start < FIRST_MOMENT or end > LAST_MOMENT:
        raise ValueError(OUT_OF_CALENDAR)
    here = day_number(day)
    if abs(here - start.julian_day) > 2:
        raise ValueError("The day must be that of the moments.")
    first, last = max(start + timedelta(days=-AROUND), FIRST_MOMENT), min(end + timedelta(days=AROUND), LAST_MOMENT)
    sky = sky_around(first, last, _zodiac_name(zodiac)) + _eclipses_and_comets(first, last)
    # An eclipse is a New or Full Moon, and is said once.
    eclipses = [Moment.parse(event["utc"]) for event in sky if event["kind"] == "eclipse"]
    sky = [event for event in sky if event["kind"] != "phase" or all(abs(Moment.parse(event["utc"]) - eclipse) > timedelta(days=1) for eclipse in eclipses)]
    exact = {frozenset((event["planet1"], event["planet2"])) for event in sky if event["kind"] == "aspect" and event["type"] == "conjunction"}
    sky += [event for event in standing(start, end, _zodiac_name(zodiac)) if event["kind"] != "close" or frozenset(event["bodies"]) not in exact]
    sky += _comets_seen(start, end)
    if place:
        sky += _parans(start, end, *place)
    people = people_on_days(here, NEAR)
    return {
        "sky": sorted(sky, key=lambda event: Moment.parse(event["utc"])),
        "earth": events_around(day, language),
        "born": name_people(people["born"], language),
        "died": name_people(people["died"], language),
    }
