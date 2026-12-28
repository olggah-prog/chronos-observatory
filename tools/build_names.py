"""Regenerate data/names/, what people and places are called in the languages of the site.

Usage:
    python tools/build_names.py WORK_FOLDER CITIES500_JSON COUNTRIES_JSON LANGUAGE...

Asks the Wikidata Query Service (CC0). Answers are kept in WORK_FOLDER, so that a run that was cut short goes on where it
stopped, and a new language asks only for itself; allow about half an hour for one. After people were added to the list,
    python tools/build_names.py WORK_FOLDER --new-people LANGUAGE...
asks only about those who have no line in any of these languages yet, and leaves all others as they are. The two JSON files are those of
tools/build_city_data.py, of the same version as data/cities.tsv.gz. Names of countries come from the Unicode CLDR
through Node.js. Chinese needs `pip install opencc-python-reimplemented`, as Wikidata mixes simplified and traditional
characters and the site has the simplified ones.
"""
import gzip
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, ROOT)
from city_search import normalize_name  # noqa: E402
from names import place_key  # noqa: E402

SPARQL = "https://query.wikidata.org/sparql"
AGENT = "synchro-observatory-build/1.0 (data import script)"
PEOPLE_AT_ONCE = 700
CITIES_AT_ONCE = 400
NEW_PEOPLE_AT_ONCE = 300  # as they are asked about in all languages
LEAST_POPULATION = 1000  # for a city to be asked about
# Letters of a language, for those that are not written in Latin ones: a label in other letters is not a translation.
SCRIPTS = {"ru": "CYRILLIC", "uk": "CYRILLIC", "zh": "CJK", "ja": ("CJK", "HIRAGANA", "KATAKANA"), "hi": "DEVANAGARI", "ar": "ARABIC"}
# What the lists of regions do not agree about: "Masovian Voivodeship" is "Mazovia".
_KINDS = re.compile(
    r"\b(voivodeship|province|region|oblast|state|county|governorate|prefecture|district|department|canton|municipality|"
    r"autonomous|special|city|capital|territory|republic|krai|division|parish|emirate|of|the)\b"
)


def ask(query):
    """Rows of the answer as dictionaries of plain values, with the language of a text under its name + "@"."""
    body = urllib.parse.urlencode({"query": query}).encode()
    headers = {"Accept": "application/sparql-results+json", "User-Agent": AGENT}
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(SPARQL, body, headers), timeout=70) as answer:
                rows = json.load(answer)["results"]["bindings"]
            time.sleep(0.6)
            return [{**{k: v["value"] for k, v in row.items()}, **{k + "@": v.get("xml:lang") for k, v in row.items()}} for row in rows]
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            print("waiting:", error, flush=True)
            time.sleep(15 * (attempt + 1))
    raise SystemExit("Wikidata does not answer. Start again later; what has been asked is kept.")


def plain(text):
    return " ".join(text.split())


def quoted(values):
    return " ".join(f'"{value}"' for value in values)


def fetch(path, keys, at_once, question):
    """Append the answers about all keys to the file: lines of tab separated text, and "#key" when a part is complete."""
    done = set()
    if os.path.exists(path):
        with open(path, encoding="utf-8") as source:
            done = {line[1:].rstrip("\n") for line in source if line.startswith("#")}
    with open(path, "a", encoding="utf-8") as output:
        for start in range(0, len(keys), at_once):
            part = keys[start:start + at_once]
            if part[0] in done:
                continue
            output.writelines("\t".join(map(plain, line)) + "\n" for line in question(part))
            output.write(f"#{part[0]}\n")
            output.flush()


def one_script(language):
    """What makes a name of the language be in its one way of writing."""
    if language != "zh":
        return lambda name: name
    from opencc import OpenCC

    return OpenCC("t2s").convert


def lines_of(path):
    with open(path, encoding="utf-8") as source:
        return [line.rstrip("\n").split("\t") for line in source if not line.startswith("#")]


def is_own(name, language):
    """Whether the name is written in the letters of the language."""
    script = SCRIPTS.get(language)
    return bool(name) and (not script or any(unicodedata.name(char, "").startswith(script) for char in name))


def person_name(label):
    """Some Russian and Ukrainian labels are like titles of an encyclopedia: "Pushkin, Alexander"."""
    surname, comma, others = label.partition(", ")
    return f"{others} {surname}" if comma and "," not in others and " " not in surname else label


def people_names(folder, language, ids):
    path = os.path.join(folder, f"people-{language}.tsv")

    def question(part):
        items = " ".join("wd:" + item for item in part)
        for row in ask(
            f"SELECT ?item ?name ?about WHERE {{ VALUES ?item {{ {items} }} "
            f'OPTIONAL {{ ?item rdfs:label ?name FILTER(LANG(?name) = "{language}") }} '
            f'OPTIONAL {{ ?item schema:description ?about FILTER(LANG(?about) = "{language}") }} }}'
        ):
            if "name" in row or "about" in row:
                yield row["item"].split("/")[-1], row.get("name", ""), row.get("about", "")

    fetch(path, ids, PEOPLE_AT_ONCE, question)
    for item, name, about in lines_of(path):
        yield item, person_name(name) if is_own(name, language) else "", about


def city_names(folder, language, cities):
    path = os.path.join(folder, f"cities-{language}.tsv")
    wanted = [str(city["geonameid"]) for city in sorted(cities, key=lambda city: -city["population"]) if city["population"] >= LEAST_POPULATION]

    def question(part):
        for row in ask(
            f"SELECT ?id ?name ?english WHERE {{ VALUES ?id {{ {quoted(part)} }} "
            f'?item wdt:P1566 ?id; rdfs:label ?name, ?english FILTER(LANG(?name) = "{language}") FILTER(LANG(?english) = "en") }}'
        ):
            yield row["id"], row["name"], row["english"]

    fetch(path, wanted, CITIES_AT_ONCE, question)
    english = {str(city["geonameid"]): normalize_name(city["name"]) for city in cities}
    found = {}
    for item, name, label in lines_of(path):
        name = re.sub(r"[ 　]?[(（].*", "", name).split(", ")[0]
        if is_own(name, language):
            # Kaliningrad and the old Königsberg can have the same number, and so can a town and its commune.
            found.setdefault(item, []).append((normalize_name(label) != english[item], len(name), name))
    names = {item: min(choices)[-1] for item, choices in found.items()}
    return names


def region_names(folder, language, regions, countries):
    """{(code of the country, name): name in the language}"""
    path = os.path.join(folder, f"regions-{language}.json")
    if not os.path.exists(path):
        rows = ask(
            'SELECT ?code ?name ?label (GROUP_CONCAT(?other; separator="|") AS ?others) WHERE { ?item wdt:P300 ?code; rdfs:label ?name, ?label. '
            f'FILTER(LANG(?name) = "{language}") FILTER(LANG(?label) = "en") '
            'OPTIONAL { ?item skos:altLabel ?other FILTER(LANG(?other) = "en") } } GROUP BY ?code ?name ?label'
        )
        with open(path, "w", encoding="utf-8") as output:
            json.dump(rows, output)
    with open(path, encoding="utf-8") as source:
        rows = json.load(source)

    def bare(name):
        name = normalize_name(name)
        return " ".join(_KINDS.sub(" ", name).split()) or name

    exact, loose = {}, {}
    for row in rows:
        if not is_own(row["name"], language):
            continue
        code = row["code"].split("-")[0]
        exact.setdefault((code, normalize_name(row["label"])), row["name"])
        for english in (row["label"], *filter(None, row.get("others", "").split("|"))):
            loose.setdefault((code, bare(english)), {})[row["name"]] = True
    names = {(code, region): exact[code, normalize_name(region)] for code, region in regions if (code, normalize_name(region)) in exact}
    # "Altai" can be a krai and a republic; then it is the one that is not in the list under its whole name.
    taken = {(code, name) for (code, _), name in names.items()}
    for code, region in regions:
        left = [name for name in loose.get((code, bare(region)), {}) if (code, name) not in taken]
        if (code, region) not in names and len(left) == 1:
            names[code, region] = left[0]
    print(f"{language}: {len(names)} of {len(regions)} regions")
    return {(countries[code], region): name for (code, region), name in names.items()}


def country_names(language, countries):
    script = (
        "const [language, codes] = process.argv.slice(1); const named = style => new Intl.DisplayNames(language, { type: 'region', style });"
        "console.log(JSON.stringify(Object.fromEntries(codes.split(',').map(code => [code, named(code === 'US' && !named('short').of(code).includes('.') ? 'short' : 'long').of(code)]))))"
    )
    found = json.loads(subprocess.run(["node", "-e", script, language, ",".join(countries)], capture_output=True, check=True, text=True).stdout)
    return {countries[code]: name for code, name in found.items() if name != code}


def write_names(language, lines):
    unique = {line[:2]: line for line in sorted(lines)}
    # A fixed mtime keeps the file identical when the data has not changed.
    with open(os.path.join(ROOT, "data", "names", f"{language}.tsv.gz"), "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(map("\t".join, unique.values())) + "\n").encode("utf-8"))
    print(f"{language}: {len(unique)} names written", flush=True)


def listed_people():
    """{id: English name}"""
    with gzip.open(os.path.join(ROOT, "data", "people", "people.tsv.gz"), "rt", encoding="utf-8", newline="\n") as source:
        people = {line.split("\t")[0]: line.split("\t")[1] for line in source}
    with open(os.path.join(ROOT, "data", "people", "proposed_births.json"), encoding="utf-8") as source:
        for person in json.load(source):
            people.setdefault(person["id"], person.get("name", ""))
    return people


def person_lines(language, people, found):
    """Lines of the file for (id, name, description) in the language."""
    write = one_script(language)
    for item, name, about in found:
        if name == people.get(item):
            name = ""
        if name or about:
            yield "person", item, write(name), write(about)


def add_people(folder, *languages):
    """Ask in all languages at once about those who have no line in any of them."""
    os.makedirs(folder, exist_ok=True)
    people = listed_people()
    lines = {}
    for language in languages:
        with gzip.open(os.path.join(ROOT, "data", "names", f"{language}.tsv.gz"), "rt", encoding="utf-8", newline="\n") as source:
            lines[language] = {tuple(line.rstrip("\n").split("\t")) for line in source}
    known = {line[1] for each in lines.values() for line in each if line[0] == "person"}

    def question(part):
        items = " ".join("wd:" + item for item in part)
        for row in ask(
            f"SELECT ?item ?name ?about WHERE {{ VALUES ?item {{ {items} }} "
            f"{{ ?item rdfs:label ?name FILTER(LANG(?name) IN ({', '.join(quoted([language]) for language in languages)})) }} UNION "
            f"{{ ?item schema:description ?about FILTER(LANG(?about) IN ({', '.join(quoted([language]) for language in languages)})) }} }}"
        ):
            yield row.get("name@") or row["about@"], row["item"].split("/")[-1], row.get("name", ""), row.get("about", "")

    path = os.path.join(folder, "new-people.tsv")
    fetch(path, [item for item in people if item not in known], NEW_PEOPLE_AT_ONCE, question)
    found = {language: {} for language in languages}
    for language, item, name, about in lines_of(path):
        texts = found[language].setdefault(item, ["", ""])
        if is_own(name, language):
            texts[0] = person_name(name)
        texts[1] = texts[1] or about
    for language in languages:
        lines[language].update(person_lines(language, people, ((item, *texts) for item, texts in found[language].items())))
        write_names(language, lines[language])


def main(folder, cities_path, countries_path, *languages):
    with open(cities_path, encoding="utf-8") as source:
        cities = sorted(json.load(source).values(), key=lambda item: item["geonameid"])
    with open(countries_path, encoding="utf-8") as source:
        countries = {code: item["name"] for code, item in json.load(source).items()}
    with gzip.open(os.path.join(ROOT, "data", "cities.tsv.gz"), "rt", encoding="utf-8", newline="\n") as source:
        places = [line.split("\t")[:5] for line in source]
    people = listed_people()
    if [city["name"] for city in cities] != [place[0] for place in places]:
        raise SystemExit("CITIES500_JSON is not the version that data/cities.tsv.gz was made from.")
    regions = sorted({(city["countrycode"], place[1]) for city, place in zip(cities, places) if place[1]})

    for language in languages:
        write = one_script(language)
        lines = set(person_lines(language, people, people_names(folder, language, list(people))))
        lines.update(("country", english, name, "") for english, name in country_names(language, countries).items() if name != english)
        lines.update(("region", f"{country}|{region}", write(name), "") for (country, region), name in region_names(folder, language, regions, countries).items() if name != region)
        names = city_names(folder, language, cities)
        for city, (name, _, _, latitude, longitude) in zip(cities, places):
            own = names.get(str(city["geonameid"]))
            if own and own != name:
                lines.add(("city", place_key(name, float(latitude), float(longitude)), write(own), ""))
        write_names(language, lines)


if __name__ == "__main__":
    if sys.argv[2:3] == ["--new-people"]:
        add_people(sys.argv[1], *sys.argv[3:])
    else:
        main(*sys.argv[1:])
