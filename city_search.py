"""Birthplace search and the UTC offset in force at a place on a given date.

Place data: GeoNames (https://www.geonames.org/), CC BY 4.0.
"""
import gzip
import json
import math
import os
import sqlite3
import tempfile
import threading
import unicodedata
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from zoneinfo import ZoneInfo, available_timezones

_ROOT = os.path.dirname(os.path.abspath(__file__))
SOURCE_PATH = os.path.join(_ROOT, "data", "cities.tsv.gz")
INDEX_PATH = os.path.join(_ROOT, "data", "cities.sqlite")

# Letters that Unicode does not decompose into a base letter and an accent.
_PLAIN_LETTERS = str.maketrans({
    "ł": "l", "ø": "o", "đ": "d", "ð": "d", "þ": "th", "æ": "ae", "œ": "oe", "ı": "i",
})
# How much a full-name match counts against the population of longer names.
_EXACT_MATCH_WEIGHT = 50

# Old time zone names that browsers still report, and the names GeoNames uses.
_RENAMED_TIMEZONES = {
    "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
    "America/Godthab": "America/Nuuk",
    "America/Indianapolis": "America/Indiana/Indianapolis",
    "Asia/Calcutta": "Asia/Kolkata",
    "Asia/Katmandu": "Asia/Kathmandu",
    "Asia/Rangoon": "Asia/Yangon",
    "Asia/Saigon": "Asia/Ho_Chi_Minh",
    "Atlantic/Faeroe": "Atlantic/Faroe",
    "Europe/Kiev": "Europe/Kyiv",
}
# Where the page opens in these time zones, instead of their largest city.
_CHOSEN_CITIES = {"Europe/Warsaw": "Gdańsk"}
# Within this distance the largest city is a better answer than its nearest suburb.
_SAME_CITY_KM = 15

_index_lock = threading.Lock()


def normalize_name(text):
    """Fold case, accents and punctuation: 'Санкт-Петербург' -> 'санкт петербург'."""
    folded = unicodedata.normalize("NFKD", text.casefold().translate(_PLAIN_LETTERS))
    kept = (
        char if char.isalnum() else " "
        for char in folded
        if not unicodedata.combining(char) and char not in "'’ʼ`"
    )
    return " ".join("".join(kept).split())


def build_index(path=INDEX_PATH):
    """Unpack the place list into an SQLite file, replacing it in one step."""
    handle, temporary = tempfile.mkstemp(dir=os.path.dirname(path), suffix=".tmp")
    os.close(handle)
    try:
        db = sqlite3.connect(temporary)
        db.executescript(
            """
            CREATE TABLE city (
                id INTEGER PRIMARY KEY, name TEXT, region TEXT, country TEXT,
                latitude REAL, longitude REAL, population INTEGER, timezone TEXT
            );
            CREATE TABLE city_name (
                name TEXT, city_id INTEGER, spelling TEXT, PRIMARY KEY (name, city_id)
            ) WITHOUT ROWID;
            """
        )
        with gzip.open(SOURCE_PATH, "rt", encoding="utf-8", newline="\n") as source:
            for city_id, line in enumerate(source, start=1):
                *fields, others = line.rstrip("\n").split("\t")
                db.execute("INSERT INTO city VALUES (?,?,?,?,?,?,?,?)", (city_id, *fields))
                names = {}
                for spelling in (fields[0], *others.split("|")):
                    names.setdefault(normalize_name(spelling), spelling)
                names.pop("", None)
                db.executemany(
                    "INSERT INTO city_name VALUES (?,?,?)",
                    [(name, city_id, spelling) for name, spelling in names.items()],
                )
        db.commit()
        db.close()
        os.chmod(temporary, 0o644)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)


def _connect():
    with _index_lock:
        if (
            not os.path.exists(INDEX_PATH)
            or os.path.getmtime(INDEX_PATH) < os.path.getmtime(SOURCE_PATH)
        ):
            build_index()
    db = sqlite3.connect(f"file:{INDEX_PATH}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    return db


def _describe(row):
    keys = ("id", "name", "region", "country", "latitude", "longitude", "timezone")
    return {key: row[key] for key in keys}


def main_city_of_timezone(timezone_name):
    """The city chosen for a time zone, or else its largest one. None when it has no cities."""
    timezone_name = _RENAMED_TIMEZONES.get(timezone_name, timezone_name)
    db = _connect()
    try:
        row = db.execute(
            "SELECT * FROM city WHERE timezone = ? ORDER BY name = ? DESC, population DESC, id LIMIT 1",
            (timezone_name, _CHOSEN_CITIES.get(timezone_name, "")),
        ).fetchone()
    finally:
        db.close()
    return _describe(row) if row else None


def _distance_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(math.radians, (lat1, lon1, lat2, lon2))
    half = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * 6371 * math.asin(min(1, math.sqrt(half)))


def city_near(latitude, longitude):
    """The city at a point: the largest within a few kilometres, else the nearest."""
    db = _connect()
    try:
        db.create_function("distance_km", 4, _distance_km, deterministic=True)
        row = db.execute(
            """
            SELECT city.*, distance_km(:lat, :lon, latitude, longitude) AS distance
            FROM city
            ORDER BY distance > :same_city,
                     CASE WHEN distance <= :same_city THEN -population ELSE distance END
            LIMIT 1
            """,
            {"lat": latitude, "lon": longitude, "same_city": _SAME_CITY_KM},
        ).fetchone()
    finally:
        db.close()
    return _describe(row)


def search_cities(query, limit=8, named=()):
    """Places whose name in any known language starts with the query, best first.

    `named` are more places that fit it, from names.py: (name, latitude, longitude, the name that fits).

    `matched_name` is the name that fits the query when the main one does not,
    such as 'Калинин' for Tver.
    """
    wanted = normalize_name(query)
    if len(wanted) < 2:
        return []
    db = _connect()
    try:
        rows = db.execute(
            """
            WITH found (city_id, name, spelling) AS (
                SELECT city_id, name, spelling FROM city_name WHERE name >= :wanted AND name < :end
                UNION ALL
                SELECT city.id, more.value ->> 4, more.value ->> 3
                FROM json_each(:named) AS more
                CROSS JOIN city_name ON city_name.name = more.value ->> 0
                CROSS JOIN city ON city.id = city_name.city_id
                    AND city.latitude = more.value ->> 1 AND city.longitude = more.value ->> 2
            )
            SELECT city.*, MAX(found.name = :wanted) AS exact,
                   MIN(printf('%04d', length(found.name)) || found.spelling) AS shortest
            FROM found JOIN city ON city.id = found.city_id
            GROUP BY city.id
            ORDER BY (city.population + 1) * (CASE WHEN exact THEN :weight ELSE 1 END) DESC,
                     city.id
            LIMIT :limit
            """,
            {
                "wanted": wanted,
                "end": wanted + "\U0010ffff",
                "weight": _EXACT_MATCH_WEIGHT,
                "limit": limit,
                "named": json.dumps([
                    (normalize_name(name), float(latitude), float(longitude), own, normalize_name(own))
                    for name, latitude, longitude, own in named
                ]),
            },
        ).fetchall()
    finally:
        db.close()
    return [
        {
            **_describe(row),
            "matched_name": None
            if normalize_name(row["name"]).startswith(wanted)
            else row["shortest"][4:],
        }
        for row in rows
    ]


@lru_cache(maxsize=1)
def _known_timezones():
    return frozenset(available_timezones())


def _format_offset(offset):
    sign = "-" if offset < timedelta(0) else "+"
    hours, rest = divmod(int(abs(offset).total_seconds()), 3600)
    minutes, seconds = divmod(rest, 60)
    text = f"{sign}{hours:02d}:{minutes:02d}"
    # Local mean time, used before standard time zones, has seconds.
    return f"{text}:{seconds:02d}" if seconds else text


def local_utc_offsets(local, timezone_name):
    """UTC offsets that a clock showing `local` could have had in the time zone.

    One offset normally, two when the clocks were put back over that time, and
    none when they were put forward past it.
    """
    if local.tzinfo is not None:
        raise ValueError("Local time must not include a UTC offset.")
    if timezone_name not in _known_timezones():
        raise ValueError(f"Unknown time zone: '{timezone_name}'.")
    zone = ZoneInfo(timezone_name)
    offsets = []
    try:
        for fold in (0, 1):
            candidate = local.replace(tzinfo=zone, fold=fold)
            offset = candidate.utcoffset()
            back = candidate.astimezone(timezone.utc).astimezone(zone)
            if back.replace(tzinfo=None) == local and offset not in offsets:
                offsets.append(offset)
    except OverflowError:
        raise ValueError("Date is out of range.")
    return [_format_offset(offset) for offset in offsets]


if __name__ == "__main__":
    build_index()
    print("City index built")
