"""Events of history from Wikidata (https://www.wikidata.org/, CC0): battles, treaties, earthquakes, flights into space, discoveries,
first performances. tools/build_event_data.py makes data/events/events.tsv.gz and says what is in it.
"""
import gzip
import os
import re
from collections import namedtuple
from functools import lru_cache
from typing import Optional

from astronomy.times import julian_day

_ROOT = os.path.dirname(os.path.abspath(__file__))
EVENTS_PATH = os.path.join(_ROOT, "data", "events", "events.tsv.gz")
LANGUAGES = ("ar", "de", "es", "fr", "hi", "it", "ja", "pl", "pt", "ru", "uk", "zh")  # of the names, after the English one

NEAR = 3  # days on either side that still belong to a day; Olga asked for 3 to 5 at most
MOST = 24  # of each kind; the page has some of its own and shows fewer

# Articles tell how much is written about a thing, and of these it is seldom the day that they are about.
WEIGHTS = {"discovery": 0.4, "art": 0.45, "building": 0.5, "sport": 0.6, "space": 0.8}

# `begin` is the Julian day number of its first day and `end` that of the day after its last one, for a year or month after the whole of it.
HistoricEvent = namedtuple("HistoricEvent", "id group weight first last begin end names")
_DATE = re.compile(r"(-?\d+)(?:-(\d\d))?(?:-(\d\d))?$")


def day_number(text: str) -> int:
    """The Julian day number of a Gregorian day such as -000043-03-13."""
    year, month, day = map(int, _DATE.match(text).groups())
    return round(julian_day(year, month, day, 12.0))


def _span(text: str) -> tuple:
    """The first day of a day, month or year, and the day after it."""
    year, month, day = (part and int(part) for part in _DATE.match(text).groups())
    first = round(julian_day(year, month or 1, day or 1, 12.0))
    if day:
        return first, first + 1
    return first, round(julian_day(year + (month in (None, 12)), month % 12 + 1 if month else 1, 1, 12.0))


@lru_cache(maxsize=1)
def all_events() -> tuple:
    found = []
    with gzip.open(EVENTS_PATH, "rt", encoding="utf-8", newline="\n") as source:
        for line in source:
            event, group, articles, first, last, *names = line.rstrip("\n").split("\t")
            begin, end = _span(first)
            if last and last != "-":
                end = _span(last)[1]
            found.append(HistoricEvent(event, group, round(int(articles) * WEIGHTS.get(group, 1.0)), first, last, begin, end, tuple(names)))
    return tuple(found)


def _is_day(text: str) -> bool:
    return bool(re.search(r"-\d\d-\d\d$", text))


def _in_short(event: HistoricEvent, language: str, **more) -> dict:
    own = event.names[1 + LANGUAGES.index(language)] if language in LANGUAGES else ""
    return {"id": event.id, "group": event.group, "weight": event.weight, "title": own or event.names[0], "first": event.first, "last": event.last or None, **more}  # "-" as the last day: only the beginning is known


def events_around(day: str, language: Optional[str] = None) -> dict:
    """What happened on a Gregorian day and what happened within a few days of it, each the best known first.

    `at` is the day that is meant, and `ends` says that something ended on it. `within` is how many days around were looked at.
    """
    here = day_number(day)
    today, near = [], []
    for event in all_events():
        moments = [(event.begin, event.first, False)] if _is_day(event.first) else []
        if len(event.last) > 1 and _is_day(event.last):
            moments.append((event.end - 1, event.last, True))
        moments = [moment for moment in moments if abs(moment[0] - here) <= NEAR]
        if moments:
            number, at, ends = min(moments, key=lambda moment: abs(moment[0] - here))
            (near if number != here else today).append(_in_short(event, language, at=at, ends=ends))

    def best(events):
        return sorted(events, key=lambda event: -event["weight"])[:MOST]
    return {"day": best(today), "near": best(near), "within": NEAR}
