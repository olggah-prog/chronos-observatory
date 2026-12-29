"""Makes the meetings of every two of the slow planets, Jupiter to Pluto, from 4000 BC to 2999 AD, for the page:
frontend/src/data/great_conjunctions.json (Jupiter and Saturn) and frontend/src/data/planet_meetings.json (the other nine pairs).

Run from the root: python -m tools.build_planet_meetings

Two planets meet when both have the same longitude on the ecliptic of the date. When the Earth overtakes them just then, they
do so three times within a year or two. Between two meetings the faster planet goes ahead of the slower one by a quarter, a half
and three quarters of the circle, each of them an odd number of times, as both seem to go backwards every year.
"""
import json
import os
from itertools import combinations
from multiprocessing import Pool

import numpy as np

from astronomy import places
from sky_engine import FIRST_MOMENT, LAST_MOMENT, _zodiac_name

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data")
PAIRS = list(combinations(("Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"), 2))  # the faster planet first
STEP = 5.0  # days
UNIX = 2440587.5


def crossings(fast: str, slow: str) -> list:
    """(day, quarter) in the order of time; the quarter goes on growing: 4 is the second conjunction, 5 the square after it."""
    ahead = lambda at: places.ecliptic(fast, at)[:, 0] - places.ecliptic(slow, at)[:, 0]
    days = np.arange(FIRST_MOMENT.julian_day, LAST_MOMENT.julian_day, STEP)
    angle = np.concatenate([ahead(part) for part in np.array_split(days, 40)])
    angle = np.unwrap(angle, period=360.0) / 90.0
    found = []
    for quarter in range(int(np.ceil(angle.min())), int(np.floor(angle.max())) + 1):
        for i in np.nonzero(np.diff(np.sign(angle - quarter)))[0]:
            found.append((i, quarter))
    left = np.array([days[i] for i, _ in found])
    right = left + STEP
    goal = np.array([quarter * 90.0 for _, quarter in found])
    off = lambda at: (ahead(at) - goal + 180.0) % 360.0 - 180.0
    rising = off(left) < 0
    for _ in range(18):  # to a few seconds
        middle = (left + right) / 2.0
        early = (off(middle) < 0) == rising
        left, right = np.where(early, middle, left), np.where(early, right, middle)
    return sorted(zip(((left + right) / 2.0).tolist(), (quarter for _, quarter in found)))


def build(pair: tuple) -> list:
    fast, slow = pair
    found = crossings(fast, slow)
    first = min(quarter for _, quarter in found if quarter % 4 == 0)
    meetings = []
    for number in range(first, max(quarter for _, quarter in found) + 1, 4):
        quarters = [[day for day, quarter in found if quarter == number + part] for part in range(4)]
        if not quarters[0]:
            break
        days = np.array(quarters[0])
        place = {zodiac: places.ecliptic(fast, days, _zodiac_name(zodiac)) for zodiac in ("tropical", "sidereal")}
        apart = np.abs(place["tropical"][:, 1] - places.ecliptic(slow, days)[:, 1])
        meetings.append({
            # In minutes since 1970, as the page counts in milliseconds.
            "at": [round((day - UNIX) * 1440) for day in quarters[0]],
            "tropical": [round(value, 3) % 360 for value in place["tropical"][:, 0].tolist()],
            "sidereal": [round(value, 3) % 360 for value in place["sidereal"][:, 0].tolist()],
            "apart": [round(value, 2) for value in apart.tolist()],
            "square": [round((day - UNIX) * 1440) for day in quarters[1]],
            "opposition": [round((day - UNIX) * 1440) for day in quarters[2]],
            "last": [round((day - UNIX) * 1440) for day in quarters[3]],
        })
    return meetings


def rows(meetings: list) -> str:
    return "[\n" + ",\n".join(json.dumps(meeting, separators=(",", ":")) for meeting in meetings) + "\n]"


if __name__ == "__main__":
    with Pool() as pool:
        found = dict(zip(PAIRS, pool.map(build, PAIRS, chunksize=1)))
    with open(os.path.join(DATA, "great_conjunctions.json"), "w", encoding="utf-8") as file:
        file.write('{"meetings": ' + rows(found[PAIRS[0]]) + "}\n")
    with open(os.path.join(DATA, "planet_meetings.json"), "w", encoding="utf-8") as file:
        file.write("{" + ",\n".join(f'"{fast}-{slow}": {rows(found[fast, slow])}' for fast, slow in PAIRS[1:]) + "}\n")
    for (fast, slow), meetings in found.items():
        print(f"{fast} and {slow}: {len(meetings)} meetings, {sum(len(meeting['at']) == 3 for meeting in meetings)} of them threefold")
