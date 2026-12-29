"""Well-known people with their dates of birth: search, lists and what is known about one of them.

People: Wikidata (https://www.wikidata.org/), CC0. Birth times: Open Gauquelin Database
(https://opengauquelin.org/), CC BY-SA 4.0, kept in a file of their own.

Dates in the files are Gregorian at all times, as everywhere on the server; `calendar` says in
which one the source gives them, or "doubtful" where the source calls a day Gregorian before that
calendar began: such a day is read as a Julian one. A date of birth known only to the month or year stays that way,
and so do "0970s", a decade, "-001400c", the 14th century BC, and "-002000m", a millennium. `precision` is "active" where
only a time is known at which the person lived, and "unknown" where there is only the date of death.

proposed_births.json is written by hand: people whose date of birth is not known, with the dates that
others have proposed. Each of these dates has a chart of its own, under an id such as "Q302.molnar".
"""
import gzip
import json
import os
import re
import sqlite3
import tempfile
import threading
from typing import Optional

from astronomy.times import calendar_date
from city_search import local_utc_offsets, normalize_name
from moments import parse_local

_ROOT = os.path.dirname(os.path.abspath(__file__))
PEOPLE_PATH = os.path.join(_ROOT, "data", "people", "people.tsv.gz")
TIMES_PATH = os.path.join(_ROOT, "data", "people", "birth_times.tsv")
PROPOSED_PATH = os.path.join(_ROOT, "data", "people", "proposed_births.json")
INDEX_PATH = os.path.join(_ROOT, "data", "people.sqlite")

# Columns of people.tsv.gz, the best known people first.
COLUMNS = (
    "id", "name", "description", "field", "birth", "precision", "calendar", "other_births", "death",
    "place", "country", "latitude", "longitude", "timezone", "other_names",
)
FIELDS = (
    "science", "philosophy", "religion", "politics", "military", "exploration",
    "literature", "art", "music", "stage", "sport", "business", "other",
)
MOST_AT_ONCE = 50
_LONGEST_QUERY_WORDS = 8

_index_lock = threading.Lock()


def _people():
    """Rows for the index, the best known people first.

    Proposed dates take the place of the date in the list. Whoever is not in the list has all the
    columns in the file of proposed dates, and comes first. Other columns there take the place of those in the list as well.
    """
    with open(PROPOSED_PATH, encoding="utf-8") as source:
        proposed = {person["id"]: person for person in json.load(source)}

    def with_dates(row):
        person = proposed.get(row["id"])
        if not person:
            return list(row.values()), None, None
        row.update({column: person[column] for column in COLUMNS if column in person})
        row.update(birth="", precision="proposed", calendar="", other_births="", description=person["description"])
        return list(row.values()), person["life"], json.dumps(person["proposed"])

    for person in proposed.values():
        if "name" in person:
            yield with_dates({column: person.get(column, "") for column in COLUMNS})
    with gzip.open(PEOPLE_PATH, "rt", encoding="utf-8", newline="\n") as source:
        for line in source:
            yield with_dates(dict(zip(COLUMNS, line.rstrip("\n").split("\t"))))


def build_index(path=INDEX_PATH):
    """Unpack the people into an SQLite file, replacing it in one step."""
    with open(TIMES_PATH, encoding="utf-8", newline="\n") as source:
        times = {}
        for line in source:
            if not line.startswith("#"):
                person, *time = line.rstrip("\n").split("\t")
                times[person] = time
    handle, temporary = tempfile.mkstemp(dir=os.path.dirname(path), suffix=".tmp")
    os.close(handle)
    try:
        db = sqlite3.connect(temporary)
        # The number of a person is their place by fame, so any list in the order of numbers is sorted.
        db.executescript(
            f"""
            CREATE TABLE person (
                number INTEGER PRIMARY KEY, {', '.join(COLUMNS)},
                life, proposed, time, utc_offset, time_source
            );
            CREATE VIRTUAL TABLE person_name USING fts5(names, content='', prefix='2 3');
            """
        )
        place = ",".join("?" * (len(COLUMNS) + 6))
        for number, (row, life, proposed) in enumerate(_people(), start=1):
            db.execute(
                f"INSERT INTO person VALUES ({place})",
                (number, *(value or None for value in row), life, proposed, *times.get(row[0], (None,) * 3)),
            )
            names = [row[1], *row[-1].split("|")]
            db.execute(
                "INSERT INTO person_name (rowid, names) VALUES (?, ?)",
                (number, " ".join(normalize_name(name) for name in names)),
            )
        db.executescript(
            """
            CREATE UNIQUE INDEX person_id ON person (id);
            CREATE INDEX person_field ON person (field);
            CREATE INDEX person_birth ON person (birth);
            CREATE INDEX person_death ON person (death);
            CREATE INDEX person_time ON person (number) WHERE time IS NOT NULL;
            """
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
        newest = max(map(os.path.getmtime, (PEOPLE_PATH, TIMES_PATH, PROPOSED_PATH, __file__)))
        if not os.path.exists(INDEX_PATH) or os.path.getmtime(INDEX_PATH) < newest:
            build_index()
    db = sqlite3.connect(f"file:{INDEX_PATH}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    return db


def _matched_name(row, wanted):
    """The other name that fits the query when the main one does not, such as 'Пушкин'."""
    def fits(name):
        words = normalize_name(name).split()
        return all(any(word.startswith(start) for word in words) for start in wanted)

    if not wanted or fits(row["name"]):
        return None
    return next((name for name in (row["other_names"] or "").split("|") if fits(name)), None)


def _in_short(row, wanted=()):
    return {
        "id": row["id"],
        "name": row["name"],
        "matched_name": _matched_name(row, wanted),
        "description": row["description"],
        "field": row["field"],
        "birth": row["birth"],
        "precision": row["precision"],
        "death": row["death"],
        "life": row["life"],
        "proposed": [
            {"id": f"{row['id']}.{date['key']}", "birth": date["birth"], "by": date["by"], "why": date["why"], "source": date["source"]}
            for date in json.loads(row["proposed"] or "[]")
        ],
        "time_known": row["time"] is not None,
    }


def find_people(query: str = "", field: Optional[str] = None, with_time: bool = False, start: int = 0, named=()):
    """People by the beginnings of the words of their names, in any order, the best known first.

    `named` are ids that fit the query as well, from names.py: people with such a name in another language.
    """
    if field is not None and field not in FIELDS:
        raise ValueError("Unknown field.")
    wanted = normalize_name(query).split()[:_LONGEST_QUERY_WORDS]
    if query.strip() and sum(map(len, wanted)) < 2:
        return {"people": [], "more": False}
    conditions, values = [], []
    if wanted:
        conditions.append(
            "(number IN (SELECT rowid FROM person_name WHERE person_name MATCH ?) OR id IN (SELECT value FROM json_each(?)))"
        )
        values += [" ".join(f'"{word}"*' for word in wanted), json.dumps(list(named))]
    if field:
        conditions.append("+field = ?" if wanted else "field = ?")
        values.append(field)
    if with_time:
        conditions.append("time IS NOT NULL")
    where = "WHERE " + " AND ".join(conditions) if conditions else ""
    db = _connect()
    try:
        rows = db.execute(
            f"SELECT * FROM person {where} ORDER BY number LIMIT ? OFFSET ?",
            (*values, MOST_AT_ONCE + 1, start),
        ).fetchall()
    finally:
        db.close()
    return {
        "people": [_in_short(row, wanted) for row in rows[:MOST_AT_ONCE]],
        "more": len(rows) > MOST_AT_ONCE,
    }


def people_on_days(middle: int, around: int = 15, most: int = 12, near: int = 3) -> dict:
    """{ "born", "died" }: the best known people of the day with this Julian day number. Where nobody is known for it, a few of the nearest days,
    up to `around` days away. `at` is the day of the birth or death."""
    def iso(number):
        year, month, day, _ = calendar_date(number)
        return (f"{year:04d}" if year >= 0 else f"{year:07d}") + f"-{month:02d}-{day:02d}"

    days = {iso(number): abs(number - middle) for number in range(middle - around, middle + around + 1)}
    marks = ",".join("?" * len(days))
    db = _connect()
    try:
        found = {}
        for key, column in (("born", "birth"), ("died", "death")):
            rows = db.execute(f"SELECT * FROM person WHERE {column} IN ({marks})", list(days)).fetchall()
            today = sorted((row for row in rows if days[row[column]] == 0), key=lambda row: row["number"])[:most]
            chosen = today or sorted(rows, key=lambda row: (days[row[column]], row["number"]))[:near]
            found[key] = [{**_in_short(row), "at": row[column]} for row in chosen]
    finally:
        db.close()
    return found


def person_details(person: str):
    """All that is known here about a person, or None.

    `local` is the local time of birth. Without a known hour it is the middle of the day, which
    is where the possible places of the planets have their middle; `time` is then None. A place
    that is not known leaves the day in UTC. An id such as "Q302.molnar" chooses one of the proposed
    dates, which is then the `birth`; without a choice such a person has no `local`.
    """
    if not re.fullmatch(r"Q\d+(\.[a-z]+)?", person):
        return None
    wikidata_id, _, chosen = person.partition(".")
    db = _connect()
    try:
        row = db.execute("SELECT * FROM person WHERE id = ?", (wikidata_id,)).fetchone()
    finally:
        db.close()
    if not row:
        return None
    details = {
        **_in_short(row),
        "calendar": row["calendar"],
        "other_births": (row["other_births"] or "").split("|") if row["other_births"] else [],
        "place": None,
        "time": row["time"],
        "local": None,
        "offset": None,
        "sources": [{"title": "Wikidata", "url": f"https://www.wikidata.org/wiki/{row['id']}"}],
    }
    if chosen:
        date = next((date for date in details["proposed"] if date["id"] == person), None)
        if not date:
            return None
        details.update(id=person, birth=date["birth"], precision="day", calendar="julian")
    if row["latitude"] is not None:
        details["place"] = {
            "name": row["place"],
            "country": row["country"],
            "latitude": float(row["latitude"]),
            "longitude": float(row["longitude"]),
            "timezone": row["timezone"],
        }
    if row["time"]:
        details["sources"].append({
            "title": "Open Gauquelin Database",
            "url": f"https://opengauquelin.org/person/{row['time_source']}",
            "for": "time",
        })
    if details["precision"] == "day":
        details["local"] = f"{details['birth']}T{row['time'] or '12:00'}"
        details["offset"] = row["utc_offset"] or "+00:00"
        if not row["utc_offset"] and details["place"]:
            details["offset"] = local_utc_offsets(parse_local(details["local"]), row["timezone"])[0]
    return details


if __name__ == "__main__":
    build_index()
    print("People index built")
