"""Regenerate data/cities.tsv.gz, the place list behind the birth city search.

Usage:
    python tools/build_city_data.py CITIES500_JSON COUNTRIES_JSON ADMIN1_JSON

The first two files are in the `geonamescache` Python package (data/), the third
is admin1.json in the `cities.json` npm package. All of it is GeoNames data
(https://www.geonames.org/, CC BY 4.0).

One line per place: name, region, country, latitude, longitude, population,
time zone, other names separated by "|".
"""
import gzip
import json
import os
import sys
import unicodedata

OUTPUT = os.path.join(os.path.dirname(__file__), "..", "data", "cities.tsv.gz")
SCRIPTS = ("LATIN", "CYRILLIC")


def readable(name):
    """Keep names in Latin and Cyrillic letters; drop links and other scripts."""
    if "|" in name or "\t" in name or "/" in name:
        return False
    letters = [char for char in name if char.isalpha()]
    return bool(letters) and all(
        unicodedata.name(char, "").startswith(SCRIPTS) for char in letters
    )


def main(cities_path, countries_path, admin1_path):
    with open(cities_path, encoding="utf-8") as source:
        cities = json.load(source).values()
    with open(countries_path, encoding="utf-8") as source:
        countries = {code: item["name"] for code, item in json.load(source).items()}
    with open(admin1_path, encoding="utf-8") as source:
        regions = {item["code"]: item["name"] for item in json.load(source)}

    lines = []
    for city in sorted(cities, key=lambda item: item["geonameid"]):
        code = city["countrycode"]
        others = sorted({
            name for name in city["alternatenames"]
            if name != city["name"] and readable(name)
        })
        lines.append("\t".join([
            city["name"],
            regions.get(f"{code}.{city['admin1code']}", ""),
            countries.get(code, code),
            str(city["latitude"]),
            str(city["longitude"]),
            str(city["population"]),
            city["timezone"],
            "|".join(others),
        ]))

    # A fixed mtime keeps the file identical when the data has not changed.
    with open(OUTPUT, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(lines) + "\n").encode("utf-8"))
    print(f"{len(lines)} places written")


if __name__ == "__main__":
    main(*sys.argv[1:])
