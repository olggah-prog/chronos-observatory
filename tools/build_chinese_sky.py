#!/usr/bin/env python3
"""Builds the Chinese constellations of the Chinese Sky window: frontend/src/data/chinese_sky.json.

    pip install opencc-python-reimplemented
    python tools/build_chinese_sky.py index.json mw.json

`index.json` is skycultures/chinese_chenzhuo/index.json of Stellarium (https://github.com/Stellarium/stellarium): the
constellations of Chen Zhuo, third century, restored by Yang Boshun, CC BY-SA 4.0. `mw.json` is data/mw.json of the npm package
d3-celestial, BSD: the outline of the Milky Way. The places and motions of the stars are those of data/hyg.csv. All are J2000.

The output has `stars` as [right ascension, declination, yearly motions in milliarcseconds, magnitude], `figures` with chains of star
indices, and `milky_way` as rings of [right ascension, declination]. The names are turned from simplified to traditional characters.
"""
import csv
import json
import math
import os
import re
import sys

from opencc import OpenCC

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Not under these numbers in data/hyg.csv: star clusters, the Andromeda galaxy and xi Scorpii.
ELSEWHERE = {
    "DSO:M7": [268.463, -34.793, 0, 0, 3.3],
    "DSO:M31": [10.685, 41.269, 0, 0, 3.4],
    "DSO:M44": [130.1, 19.667, 0, 0, 3.7],
    78727: [241.092, -11.373, -63, -27, 4.2],
}
SAME = {115125: 115126}  # the two stars of 94 Aquarii, which stand together
# The names on old maps, where the converter takes another character.
NAMES = {"斗": "斗", "南斗": "南斗", "东咸": "東咸", "西咸": "西咸", "三台": "三台", "卷舌": "卷舌", "幸臣": "幸臣", "杠": "杠", "八谷": "八穀"}
STEP = 0.6  # degrees between the points of the Milky Way
SMALLEST = 20  # points: smaller islands and holes of the Milky Way are left out


def without_note(name):
    return re.sub(r"\s*[(（].*?[)）]", "", name).strip()


def spaced(ring):
    kept = [ring[0]]
    for ra, dec in ring[1:]:
        if math.hypot((ra - kept[-1][0]) * math.cos(math.radians(dec)), dec - kept[-1][1]) >= STEP:
            kept.append([ra, dec])
    return [[round(ra % 360, 1), round(dec, 1)] for ra, dec in kept]


def main(culture, milky_way):
    with open(os.path.join(ROOT, "data", "hyg.csv"), encoding="utf-8") as file:
        catalogue = {row["hip"]: row for row in csv.DictReader(file) if row["hip"]}
    with open(culture, encoding="utf-8") as file:
        constellations = json.load(file)["constellations"]
    with open(milky_way, encoding="utf-8") as file:
        outline = json.load(file)["features"][0]["geometry"]["coordinates"]

    traditional = OpenCC("s2t").convert
    stars, index_of, missing = [], {}, []

    def index(key):
        key = SAME.get(key, key)
        if key not in index_of:
            row = catalogue.get(str(key))
            if row:
                star = [round(float(row["ra"]) * 15, 3), round(float(row["dec"]), 3), round(float(row["pmra"] or 0)), round(float(row["pmdec"] or 0)), round(float(row["mag"]), 1)]
            elif key in ELSEWHERE:
                star = ELSEWHERE[key]
            else:
                missing.append(key)
                return None
            index_of[key] = len(stars)
            stars.append(star)
        return index_of[key]

    figures = []
    for item in constellations:
        code = item["id"].split()[-1]
        lines = []
        for chain in item["lines"]:
            chain = [i for i in map(index, chain) if i is not None]
            if chain:
                lines.append(chain[:1] if len(set(chain)) == 1 else chain)
        name = item["common_name"]
        native = without_note(name["native"])
        area = code[0] if code[0].isalpha() else int(code[:2])
        chinese = NAMES.get(native) or traditional(native)
        # Pieces of one constellation, such as the pairs of the Three Steps, follow each other.
        if figures and (figures[-1]["area"], figures[-1]["chinese"]) == (area, chinese):
            figures[-1]["lines"] += lines
            continue
        figures.append({
            "area": area,
            "main": code.endswith("A") and code[0].isdigit(),
            "chinese": chinese,
            "pinyin": without_note(name["pronounce"]).replace(" Xiu", ""),
            "meaning": without_note(name["english"]).replace("Cabin Ghosts", "Ghosts"),
            "lines": lines,
        })
    data = {"stars": stars, "figures": figures, "milky_way": [spaced(ring) for polygon in outline for ring in polygon if len(ring) >= SMALLEST]}
    with open(os.path.join(ROOT, "frontend", "src", "data", "chinese_sky.json"), "w", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, separators=(",", ":"))
    print(len(stars), "stars,", len(figures), "figures; not found:", sorted(set(missing)))
    print(" ".join(figure["chinese"] for figure in figures))


if __name__ == "__main__":
    main(*sys.argv[1:])
