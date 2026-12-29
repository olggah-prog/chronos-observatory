"""What fell together in time: the sky and the Earth around one day, for the list of the page.

Nothing here says that one thing causes another. The sky is calculated, the events of history and the people come from Wikidata.
Events of our own page (frontend/src/data/history.json) and the slow aspects are put in by the page itself.
"""
from datetime import timedelta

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
                        add(day, kind="aspect", planet1=faster, planet2=slower, type=name, weight=round(rare * _STRONG[name], 2))
        if faster != "Sun":
            for day, forward in _roots(days, along[faster], slope=True):
                add(day, kind="station", body=faster, retrograde=not forward, weight=3.0)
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
    people = people_on_days(here, NEAR)
    return {
        "sky": sorted(sky, key=lambda event: Moment.parse(event["utc"])),
        "earth": events_around(day, language),
        "born": name_people(people["born"], language),
        "died": name_people(people["died"], language),
    }
