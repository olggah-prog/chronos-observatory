"""Events in time, in one form for the sky and the Earth, so that they can later be compared.

An event has a beginning and an end, because old records often give only a season, and `precision` says how
exactly they are known. Putting events next to each other in time says nothing about causes: this module
only lists them. A study of coincidences needs, besides the events, how many would be expected by chance,
so every source here has a `complete` note that says whether it can be counted on to have all events of its kind.

To add a kind of event (new stars, supernovae, meteor showers, earthquakes, climate): write a function that yields
events between two moments and put it into SOURCES. Nothing else has to change.
"""
from dataclasses import asdict, dataclass, field
from datetime import timedelta
from typing import Callable, Iterable, Optional

from astronomy.times import JULIAN, julian_day

from comet_engine import comet_list, historical_records
from moments import Moment
from sky_engine import list_eclipses

PRECISIONS = ("minute", "day", "month", "season", "year")
MAX_EVENTS = 2000


@dataclass(frozen=True)
class Event:
    id: str
    kind: str
    domain: str  # "sky", "earth", or "record" for something that people wrote down
    title: str
    start_utc: str
    end_utc: str
    precision: str
    source: str
    data: dict = field(default_factory=dict)


@dataclass(frozen=True)
class Source:
    title: str
    domain: str
    complete: str
    events: Callable[[Moment, Moment], Iterable[Event]]
    longest: Optional[timedelta] = None  # the longest time that can be asked for at once


def julian_day_of(date: list) -> float:
    """Midnight of a [year, month, day] of the Julian calendar, as in records.json."""
    return julian_day(*date, 0.0, JULIAN)


def _passages(start: Moment, end: Moment):
    for comet in comet_list():
        for passage in comet["passages"]:
            moment = passage["perihelion_utc"]
            if start <= Moment.parse(moment) < end:
                yield Event(
                    id=f"perihelion:{comet['id']}:{moment[:-15]}", kind="comet_perihelion", domain="sky",
                    title=f"{comet['name']} nearest to the Sun", start_utc=moment, end_utc=moment,
                    precision="minute" if passage["quality"] == "measured" else "day",
                    source="JPL Horizons", data={"comet": comet["id"], **passage},
                )


def _records(start: Moment, end: Moment):
    for record in historical_records()["records"]:
        first = Moment.nearest_minute(julian_day_of(record["date"]["from"]))
        last = Moment.nearest_minute(julian_day_of(record["date"]["to"]) + 1.0)
        if first < end and last > start:
            yield Event(
                id=f"record:{record['id']}", kind="comet_record", domain="record",
                title=f"{record['region']}: {record['original_name']['meaning']}",
                start_utc=first.isoformat(), end_utc=last.isoformat(), precision=record["date"]["precision"],
                source=record["primary_source"]["work"], data={"record": record["id"], **record["identification"]},
            )


def _eclipses(start: Moment, end: Moment):
    for eclipse in list_eclipses(start, end):
        moment = eclipse["greatest_utc"]
        yield Event(
            id=f"eclipse:{eclipse['body']}:{moment}", kind="eclipse", domain="sky",
            title=f"{eclipse['type'].capitalize()} eclipse of the {eclipse['body']}", start_utc=moment, end_utc=moment,
            precision="minute", source="Own calculation from JPL DE441", data={"body": eclipse["body"], "type": eclipse["type"]},
        )


SOURCES = {
    "comet_perihelion": Source("Comets nearest to the Sun", "sky", "Only the comets of the catalogue: chosen, not complete", _passages),
    "comet_record": Source("Comets in historical sources", "record", "A choice of records; many more exist, and many were lost", _records),
    "eclipse": Source("Eclipses of the Sun and Moon", "sky", "Complete for the whole Earth", _eclipses, timedelta(days=370)),
}


def list_events(start: Moment, end: Moment, kinds: Optional[list] = None) -> list:
    """Events of these kinds that touch the time from `start` until before `end`, in order of time."""
    if end <= start:
        raise ValueError("The end has to come after the start.")
    kinds = list(SOURCES) if kinds is None else kinds
    unknown = [kind for kind in kinds if kind not in SOURCES]
    if unknown:
        raise ValueError(f"Unknown kind of event: {', '.join(unknown)}. Choose from {', '.join(SOURCES)}.")
    events = []
    for kind in kinds:
        source = SOURCES[kind]
        if source.longest and end - start > source.longest:
            raise ValueError(f"Ask for {source.title.lower()} for no more than {source.longest.days} days at once.")
        events += source.events(start, end)
    if len(events) > MAX_EVENTS:
        raise ValueError("Too many events. Ask for a shorter time.")
    return [asdict(event) for event in sorted(events, key=lambda event: Moment.parse(event.start_utc))]


def event_kinds() -> list:
    return [{"kind": kind, "title": s.title, "domain": s.domain, "complete": s.complete,
             "longest_days": s.longest.days if s.longest else None} for kind, s in SOURCES.items()]
