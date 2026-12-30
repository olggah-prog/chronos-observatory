"""What fell together in time: the sky and the Earth around one day, for the list of the page.

Nothing here says that one thing causes another. The sky is calculated, the events of history and the people come from Wikidata.
Events of our own page (frontend/src/data/history.json) and the slow aspects are put in by the page itself.
"""
from datetime import timedelta
from itertools import combinations, permutations

import numpy as np

from astronomy import places
from celestial_events import list_events
from events_of_history import NEAR, day_number, events_around
from moments import Moment
from names import name_people
from people_search import people_on_days
from sky_engine import FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, SEASON_POINTS, SUPPORTED_ZODIACS, ZODIAC_SIGNS, _zodiac_name

BODIES = ("Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")  # the slower one of two is later here
ASPECTS = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}
PHASES = ("New Moon", "First Quarter", "Full Moon", "Last Quarter")
AROUND = NEAR  # days on either side in which the sky is looked at
STEP = 0.25  # days. A curve of the third degree through four of these places is good to a second of time, for the Moon as well
MARGIN = 4  # steps more on both sides

MANY_RETROGRADE = 4  # of the eight planets: one day in six has so many, one in 23 five, one in 140 six
CLOSE = 1.0  # degrees: planets as near as this stand together also on days when the conjunction is not exact
# Three planets that all have an aspect with each other: the aspect of the two at the ends, and those of the one between them with each.
TRIANGLES = {"T-square": (180, 90, 90), "Triangle": (180, 120, 60), "Small trine": (120, 60, 60), "Grand trine": (120, 120, 120), "Yod": (60, 150, 150)}
TRIANGLE_ORBS = {60: 5.0, 90: 6.0, 120: 6.0, 150: 2.0, 180: 9.0}
TOGETHER = 10.0  # degrees, as for a conjunction on the wheel: planets that are one corner
MOST_TRIANGLES = 2  # the closest ones
SLOW = ("Saturn", "Uranus", "Neptune", "Pluto")  # a triangle of these alone stands for years and says nothing about a day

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
    """Exact aspects, stations, new signs and phases of the Moon from `start` until before `end`: { kind, utc, weight, ... }."""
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
                        # Conjunctions come before all other aspects.
                        weight = 6.0 + rare / 3.0 if name == "conjunction" else rare * _STRONG[name]
                        add(day, kind="aspect", planet1=faster, planet2=slower, type=name, weight=round(weight, 2))
        if faster != "Sun":
            for day, forward in _roots(days, along[faster], slope=True):
                add(day, kind="station", body=faster, retrograde=not forward, weight=0.1)  # last in the list
        for border in range(12):
            for day, forward in _roots(days, wrapped(along[faster] - 30.0 * border)):
                # Going backwards, a planet comes into the sign before the border.
                add(day, kind="sign", body=faster, sign=ZODIAC_SIGNS[border if forward else (border - 1) % 12], retrograde=not forward, weight=round(_RARE[faster] / 2.0, 2))
    for quarter, name in enumerate(PHASES):
        for day, _ in _roots(days, wrapped(along["Moon"] - along["Sun"] - 90.0 * quarter)):
            add(day, kind="phase", name=name, weight=2.5 if quarter % 2 == 0 else 0.5)
    tropical = np.unwrap(places.ecliptic("Sun", days)[:, 0], period=360.0)
    for name, degree in SEASON_POINTS:
        for day, _ in _roots(days, wrapped(tropical - degree)):
            add(day, kind="season", name=name, weight=6.0)
    return found


def standing(noon: Moment, zodiac: str) -> list:
    """What the planets form together on the day, at its middle: many of them retrograde, two close together, triangles. `all_day` says that no exact moment is meant."""
    day = noon.julian_day
    before, along, after = np.array([places.ecliptic(body, [day - 0.25, day, day + 0.25], zodiac)[:, 0] for body in BODIES]).T
    place = dict(zip(BODIES, along))
    common = {"utc": noon.isoformat(), "all_day": True}

    def apart(one, other):
        return abs((place[one] - place[other] + 180.0) % 360.0 - 180.0)

    found = []
    backwards = [body for body, speed in zip(BODIES, (after - before + 180.0) % 360.0 - 180.0) if speed < 0]
    if len(backwards) >= MANY_RETROGRADE:
        found.append({**common, "kind": "retrogrades", "bodies": backwards, "weight": 5.0 + 3.0 * (len(backwards) - MANY_RETROGRADE)})
    for one, other in combinations(BODIES, 2):
        if apart(one, other) <= CLOSE:
            found.append({**common, "kind": "close", "planet1": one, "planet2": other, "type": "conjunction", "orb": round(float(apart(one, other)), 2), "weight": 5.5})
    triangles = []
    for one, middle, other in permutations(BODIES, 3):
        if {one, middle, other} <= set(SLOW):
            continue
        for name, angles in TRIANGLES.items():
            # The same triangle is met more than once where it looks the same from its corners.
            if angles[1] == angles[2] and BODIES.index(one) > BODIES.index(other) or name == "Grand trine" and BODIES.index(middle) > BODIES.index(other):
                continue
            if name == "Grand trine" and BODIES.index(one) > BODIES.index(middle):
                continue
            off = [abs(apart(*pair) - angle) for pair, angle in zip(((one, other), (one, middle), (middle, other)), angles)]
            if all(distance <= TRIANGLE_ORBS[angle] for distance, angle in zip(off, angles)):
                triangles.append({**common, "kind": "triangle", "type": name, "planet1": one, "planet2": middle, "planet3": other, "weight": round(float(7.0 - sum(off) / 3.0), 2)})
    # Planets that stand together at a corner make one triangle, not several.
    whole = []
    for triangle in sorted(triangles, key=lambda triangle: -triangle["weight"]):
        corners = [[triangle.pop(key)] for key in ("planet1", "planet2", "planet3")]
        angles = TRIANGLES[triangle["type"]]
        orders = permutations(range(3)) if len(set(angles)) == 1 else ((0, 1, 2), (2, 1, 0)) if angles[1] == angles[2] else ((0, 1, 2),)
        turned = [[corners[i] for i in order] for order in orders]
        same = next(((known, others) for known in whole for others in turned if known["type"] == triangle["type"]
                     and all(apart(corner[0], other[0]) <= TOGETHER for corner, other in zip(known["corners"], others))), None)
        if same:
            for corner, other in zip(same[0]["corners"], same[1]):
                corner += [body for body in other if body not in corner]
        else:
            whole.append({**triangle, "corners": corners})
    return found + whole[:MOST_TRIANGLES]


def _eclipses_and_comets(start: Moment, end: Moment) -> list:
    found = []
    for event in list_events(start, end, ["eclipse", "comet_perihelion", "comet_record"]):
        data = event["data"]
        common = {"utc": event["start_utc"], "kind": event["kind"]}
        if event["kind"] == "eclipse":
            found.append({**common, "body": data["body"], "type": data["type"], "weight": 6.0 if data["type"] == "penumbral" else 9.0})
        elif event["kind"] == "comet_perihelion":
            found.append({**common, "comet": data["comet"], "name": event["title"].removesuffix(" nearest to the Sun"), "weight": 6.0})
    return found


def synchronies(day: str, start: Moment, end: Moment, zodiac: str = "sidereal", language: str = "en") -> dict:
    """`day` is the Gregorian date at the place, and `start` and `end` are the beginning of it and of the next one."""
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
    exact = {(event["planet1"], event["planet2"]) for event in sky if event["kind"] == "aspect" and event["type"] == "conjunction"}
    sky += [event for event in standing(start + (end - start) / 2, _zodiac_name(zodiac)) if event["kind"] != "close" or (event["planet1"], event["planet2"]) not in exact]
    people = people_on_days(here, NEAR)
    return {
        "sky": sorted(sky, key=lambda event: Moment.parse(event["utc"])),
        "earth": events_around(day, language),
        "born": name_people(people["born"], language),
        "died": name_people(people["died"], language),
    }
