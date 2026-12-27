"""Names of people and places in the languages of the site.

data/names/<language>.tsv.gz has what Wikidata (https://www.wikidata.org/, CC0) calls them, and tools/build_names.py makes
it. Each line is a kind, a key, the name and, for people, who they are. The keys are Wikidata ids for people, the English
name for countries, "country|region" for regions, and "name|latitude|longitude" for cities, as in data/cities.tsv.gz.

What has no name in a language keeps the English one, so an answer is never without a name.
"""
import glob
import gzip
import os
import sqlite3
import tempfile
import threading

from city_search import normalize_name

_ROOT = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(_ROOT, "data", "names")
# How far a place in a biography can be from the point that the list of cities has for it, in degrees.
_SAME_PLACE = 0.25

_lock = threading.Lock()

LANGUAGES = tuple(sorted(os.path.basename(path).split(".")[0] for path in glob.glob(os.path.join(FOLDER, "*.tsv.gz"))))


def _paths(language):
    return os.path.join(FOLDER, f"{language}.tsv.gz"), os.path.join(FOLDER, f"{language}.sqlite")


def build_index(language):
    """Unpack the names of a language into an SQLite file, replacing it in one step."""
    source_path, index_path = _paths(language)
    handle, temporary = tempfile.mkstemp(dir=FOLDER, suffix=".tmp")
    os.close(handle)
    try:
        db = sqlite3.connect(temporary)
        db.execute("CREATE TABLE name (kind TEXT, key TEXT, name TEXT, about TEXT, PRIMARY KEY (kind, key)) WITHOUT ROWID")
        with gzip.open(source_path, "rt", encoding="utf-8", newline="\n") as source:
            db.executemany("INSERT INTO name VALUES (?,?,?,?)", (line.rstrip("\n").split("\t") for line in source))
        # The words of the names of people and cities, to search for them.
        db.execute("CREATE VIRTUAL TABLE word USING fts5(kind UNINDEXED, key UNINDEXED, name UNINDEXED, words, prefix='2 3')")
        named = db.execute("SELECT kind, key, name FROM name WHERE kind IN ('person', 'city') AND name <> ''").fetchall()
        db.executemany("INSERT INTO word VALUES (?,?,?,?)", ((kind, key, name, normalize_name(name)) for kind, key, name in named))
        db.commit()
        db.close()
        os.chmod(temporary, 0o644)
        os.replace(temporary, index_path)
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)


def _ask(language, sql, values):
    source_path, index_path = _paths(language)
    with _lock:
        if not os.path.exists(index_path) or os.path.getmtime(index_path) < os.path.getmtime(source_path):
            build_index(language)
    db = sqlite3.connect(f"file:{index_path}?mode=ro", uri=True)
    try:
        return db.execute(sql, values).fetchall()
    finally:
        db.close()


def _names(language, kind, keys):
    """{key: (name, about)} for those of the keys that have a name in the language."""
    marks = ",".join("?" * len(keys))
    return {key: (name, about) for key, name, about in _ask(language, f"SELECT key, name, about FROM name WHERE kind = ? AND key IN ({marks})", (kind, *keys))}


def _named(query, language, kind):
    """(key, name) of what has a name in the language with words that begin like those of the query."""
    words = normalize_name(query).split()[:8]
    if language not in LANGUAGES or sum(map(len, words)) < 2:
        return []
    match = " ".join(f'"{word}"*' for word in words)
    return _ask(language, "SELECT key, name FROM word WHERE word.kind = ? AND words MATCH ?", (kind, match))


def people_named(query, language):
    """Ids of people for find_people()."""
    return [key for key, _ in _named(query, language, "person")]


def cities_named(query, language):
    """Cities for search_cities(): the English name, latitude, longitude, and the name in the language."""
    return [(*key.split("|"), name) for key, name in _named(query, language, "city")]


def _other_name(matched, name):
    """The name that was searched for, unless the shown one says the same."""
    if not matched:
        return None
    searched, shown = (set(normalize_name(text).split()) for text in (matched, name))
    return None if searched <= shown or shown <= searched else matched


def place_key(name, latitude, longitude):
    return f"{name}|{latitude}|{longitude}"


def name_places(places, language):
    """The same places, from city_search.py, with their names in the language."""
    if language not in LANGUAGES or not places:
        return places
    cities = _names(language, "city", [place_key(place["name"], place["latitude"], place["longitude"]) for place in places])
    regions = _names(language, "region", [f"{place['country']}|{place['region']}" for place in places])
    countries = _names(language, "country", [place["country"] for place in places])
    named = [
        {
            **place,
            "name": cities.get(place_key(place["name"], place["latitude"], place["longitude"]), (place["name"],))[0],
            "region": regions.get(f"{place['country']}|{place['region']}", (place["region"],))[0],
            "country": countries.get(place["country"], (place["country"],))[0],
        }
        for place in places
    ]
    return [{**place, "matched_name": _other_name(place["matched_name"], place["name"])} if "matched_name" in place else place for place in named]


def name_people(people, language):
    """The same people, from people_search.py, with their names in the language and who they are in it."""
    if language not in LANGUAGES or not people:
        return people
    known = _names(language, "person", [person["id"].split(".")[0] for person in people])
    named = []
    for person in people:
        name, about = known.get(person["id"].split(".")[0], (None, None))
        named.append({
            **person,
            "name": name or person["name"],
            # An English word about somebody would stand out among the others. The proposed dates have texts of the site.
            "description": about or (person["description"] if person["proposed"] else None),
            "matched_name": _other_name(person["matched_name"], name or person["name"]),
        })
    return named


def name_birthplace(place, language):
    """A place of birth: a name with a point near the one that the list of cities has for it."""
    if language not in LANGUAGES or not place:
        return place
    start = place["name"] + "|"
    found = _ask(language, "SELECT key, name FROM name WHERE kind = 'city' AND key >= ? AND key < ?", (start, start + "\U0010ffff"))

    def away(key):
        latitude, longitude = map(float, key.split("|")[1:])
        return max(abs(latitude - place["latitude"]), abs(longitude - place["longitude"]))

    near = sorted((away(key), name) for key, name in found)
    country = _names(language, "country", [place["country"]]) if place["country"] else {}
    return {
        **place,
        "name": near[0][1] if near and near[0][0] < _SAME_PLACE else place["name"],
        "country": country.get(place["country"], (place["country"],))[0],
    }


if __name__ == "__main__":
    for each in LANGUAGES:
        build_index(each)
    print(f"Names built: {', '.join(LANGUAGES)}")
