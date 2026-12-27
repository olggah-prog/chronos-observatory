#!/usr/bin/env python3
"""Builds the stars and constellations of the Real Sky window from data/hyg.csv.

    python tools/build_sky_data.py

It writes frontend/src/data/sky_stars.bin, with STAR_BYTES for each star, the brightest first, and
frontend/src/data/sky_figures.json with the lines of the constellations and the names of the stars.
Numbers in both are little-endian and count from the equator and equinox of J2000; see readStars() in realSky.js.
"""
import csv
import json
import math
import os
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAINTEST = 7.5  # the naked eye sees to about 6.5; the rest appear when the window is brought nearer
NAMED = 4.6  # stars with a name of their own are labelled down to this magnitude

CONSTELLATIONS = {
    "And": "Andromeda", "Ant": "Antlia", "Aps": "Apus", "Aqr": "Aquarius", "Aql": "Aquila", "Ara": "Ara", "Ari": "Aries",
    "Aur": "Auriga", "Boo": "Boötes", "Cae": "Caelum", "Cam": "Camelopardalis", "Cnc": "Cancer", "CVn": "Canes Venatici",
    "CMa": "Canis Major", "CMi": "Canis Minor", "Cap": "Capricornus", "Car": "Carina", "Cas": "Cassiopeia", "Cen": "Centaurus",
    "Cep": "Cepheus", "Cet": "Cetus", "Cha": "Chamaeleon", "Cir": "Circinus", "Col": "Columba", "Com": "Coma Berenices",
    "CrA": "Corona Australis", "CrB": "Corona Borealis", "Crv": "Corvus", "Crt": "Crater", "Cru": "Crux", "Cyg": "Cygnus",
    "Del": "Delphinus", "Dor": "Dorado", "Dra": "Draco", "Equ": "Equuleus", "Eri": "Eridanus", "For": "Fornax", "Gem": "Gemini",
    "Gru": "Grus", "Her": "Hercules", "Hor": "Horologium", "Hya": "Hydra", "Hyi": "Hydrus", "Ind": "Indus", "Lac": "Lacerta",
    "Leo": "Leo", "LMi": "Leo Minor", "Lep": "Lepus", "Lib": "Libra", "Lup": "Lupus", "Lyn": "Lynx", "Lyr": "Lyra", "Men": "Mensa",
    "Mic": "Microscopium", "Mon": "Monoceros", "Mus": "Musca", "Nor": "Norma", "Oct": "Octans", "Oph": "Ophiuchus", "Ori": "Orion",
    "Pav": "Pavo", "Peg": "Pegasus", "Per": "Perseus", "Phe": "Phoenix", "Pic": "Pictor", "Psc": "Pisces", "PsA": "Piscis Austrinus",
    "Pup": "Puppis", "Pyx": "Pyxis", "Ret": "Reticulum", "Sge": "Sagitta", "Sgr": "Sagittarius", "Sco": "Scorpius", "Scl": "Sculptor",
    "Sct": "Scutum", "Ser": "Serpens", "Sex": "Sextans", "Tau": "Taurus", "Tel": "Telescopium", "Tri": "Triangulum",
    "TrA": "Triangulum Australe", "Tuc": "Tucana", "UMa": "Ursa Major", "UMi": "Ursa Minor", "Vel": "Vela", "Vir": "Virgo",
    "Vol": "Volans", "Vul": "Vulpecula",
}


def number(text, otherwise=0.0):
    return float(text) if text else otherwise


def main():
    with open(os.path.join(ROOT, "data", "hyg.csv"), encoding="utf-8") as file:
        rows = [row for row in csv.DictReader(file) if row["proper"] != "Sol"]
    with open(os.path.join(ROOT, "frontend", "src", "data", "constellations_v1.json"), encoding="utf-8") as file:
        figures = json.load(file)

    needed = {hip for lines in figures.values() for line in lines for hip in line}
    stars = [row for row in rows if number(row["mag"], 99) <= FAINTEST or (row["hip"] and int(row["hip"]) in needed)]
    stars.sort(key=lambda row: float(row["mag"]))

    data = bytearray()
    index_of = {}
    for index, row in enumerate(stars):
        if row["hip"]:
            index_of.setdefault(int(row["hip"]), index)
        clamp = lambda value, most: max(-most, min(most, round(value)))
        data += struct.pack(
            "<HhhhBB",
            round(float(row["ra"]) / 24 * 65536) % 65536,
            round(float(row["dec"]) / 90 * 32767),
            clamp(number(row["pmra"]), 32767),  # milliarcseconds a year, along the circle of declination
            clamp(number(row["pmdec"]), 32767),
            max(0, min(255, round((float(row["mag"]) + 2) * 25))),
            max(0, min(255, round((number(row["ci"], 0.3) + 0.5) * 100))),
        )

    constellations = []
    for key, lines in sorted(figures.items()):
        lines = [[index_of[a], index_of[b]] for a, b in lines if a in index_of and b in index_of]
        ends = {index for line in lines for index in line}
        centre = [0.0, 0.0, 0.0]
        for index in ends:
            ra, dec = math.radians(float(stars[index]["ra"]) * 15), math.radians(float(stars[index]["dec"]))
            for axis, value in enumerate((math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec))):
                centre[axis] += value
        length = math.sqrt(sum(value * value for value in centre)) or 1
        constellations.append({"name": CONSTELLATIONS[key], "centre": [round(value / length, 4) for value in centre], "lines": lines})

    names = [[index, row["proper"]] for index, row in enumerate(stars) if row["proper"] and float(row["mag"]) <= NAMED]
    out = os.path.join(ROOT, "frontend", "src", "data")
    with open(os.path.join(out, "sky_stars.bin"), "wb") as file:
        file.write(data)
    with open(os.path.join(out, "sky_figures.json"), "w", encoding="utf-8") as file:
        json.dump({"constellations": constellations, "names": names}, file, ensure_ascii=False, separators=(",", ":"))
    print(len(stars), "stars,", len(data), "bytes;", len(names), "names;", sum(len(c["lines"]) for c in constellations), "lines of", sum(map(len, figures.values())))


if __name__ == "__main__":
    main()
