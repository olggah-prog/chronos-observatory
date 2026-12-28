#!/usr/bin/env python3
"""Builds data/comets/comets.json and data/comets/paths/ from JPL Horizons and the JPL Small-Body Database.

    python tools/build_comet_data.py

Run it by hand, when a comet is to be added or its orbit has been improved. The site itself never asks JPL.
What has been downloaded is kept in a cache folder (COMET_CACHE, by default data/comets.tmp, not in git), so an interrupted
run goes on where it stopped. New files take the place of the old ones only when all comets have been built.

Horizons has one orbit solution, a "record", for each well-observed return of a periodic comet. Each is used
only for its own return: half a period to both sides, or to the middle between it and the next record.
"""
import gzip
import json
import math
import os
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import comet_engine  # noqa: E402
from astronomy import frames, places  # noqa: E402
from astronomy.times import GREGORIAN, JULIAN, calendar_date, julian_day, universal  # noqa: E402
from comet_engine import GM_SUN, two_body  # noqa: E402
from moments import Moment  # noqa: E402

DATA = os.path.join(ROOT, "data", "comets")
CACHE = os.environ.get("COMET_CACHE", os.path.join(ROOT, "data", "comets.tmp"))
HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
SBDB = "https://ssd-api.jpl.nasa.gov/sbdb.api"
MPC = "https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt"

# (id, name, category, seen by everybody). The last one is for comets known to have been bright to the naked eye,
# at every return in the catalogue; for the others it is judged by the estimated magnitude.
COMETS = [
    ("1P", "Halley", "periodic", True),
    ("2P", "Encke", "periodic", False),
    ("3D", "Biela", "periodic", False),
    ("8P", "Tuttle", "periodic", False),
    ("12P", "Pons–Brooks", "periodic", False),
    ("13P", "Olbers", "periodic", False),
    ("17P", "Holmes", "periodic", False),
    ("21P", "Giacobini–Zinner", "periodic", False),
    ("55P", "Tempel–Tuttle", "periodic", False),
    ("67P", "Churyumov–Gerasimenko", "periodic", False),
    ("109P", "Swift–Tuttle", "periodic", False),
    ("122P", "de Vico", "periodic", False),
    ("153P", "Ikeya–Zhang", "long-period", False),
    ("C/1769 P1", "Messier's comet of 1769", "long-period", True),
    ("C/1811 F1", "Great Comet of 1811", "long-period", True),
    ("C/1858 L1", "Donati", "long-period", True),
    ("C/1861 J1", "Great Comet of 1861", "long-period", True),
    ("C/1874 H1", "Coggia", "long-period", True),
    ("C/1882 R1-A", "Great September Comet of 1882", "long-period", True),
    ("C/1910 A1", "Great January Comet of 1910", "long-period", True),
    ("C/1965 S1-A", "Ikeya–Seki", "long-period", True),
    ("C/1969 Y1", "Bennett", "long-period", True),
    ("C/1995 O1", "Hale–Bopp", "long-period", True),
    ("C/1996 B2", "Hyakutake", "long-period", True),
    ("C/2011 W3", "Lovejoy", "long-period", True),
    ("C/2020 F3", "NEOWISE", "long-period", True),
    ("C/1577 V1", "Great Comet of 1577", "non-periodic", True),
    ("C/1618 W1", "Great Comet of 1618", "non-periodic", True),
    ("C/1664 W1", "Comet of 1664", "non-periodic", True),
    ("C/1680 V1", "Kirch, Great Comet of 1680", "long-period", True),
    ("C/1743 X1", "Great Comet of 1744", "non-periodic", True),
    ("C/1843 D1", "Great March Comet of 1843", "long-period", True),
    ("C/1956 R1", "Arend–Roland", "non-periodic", True),
    ("C/1973 E1", "Kohoutek", "non-periodic", False),
    ("C/1975 V1", "West", "non-periodic", True),
    ("C/1980 E1", "Bowell", "non-periodic", False),
    ("C/2006 P1", "McNaught", "non-periodic", True),
    ("C/2012 S1", "ISON", "non-periodic", False),
    ("C/2023 A3", "Tsuchinshan–ATLAS", "non-periodic", True),
    ("C/2024 G3", "ATLAS (C/2024 G3)", "non-periodic", True),
    ("2I", "Borisov", "interstellar", False),
    ("3I", "ATLAS", "interstellar", False),
    ("C/-43 K1", "Caesar's Comet", "historical", True),
    ("C/1264 N1", "Great Comet of 1264", "historical", True),
    ("C/1471 Y1", "Great Comet of 1472", "historical", True),
    ("C/1532 R1", "Comet of 1532", "historical", True),
    ("C/1556 D1", "Great Comet of 1556", "historical", True),
]
# Brightest magnitudes as reported by observers, from the list at GREAT_COMETS. Estimates for older comets and for
# Halley's comet are left out, because they are guesses.
GREAT_COMETS = {"title": "Great comet, Wikipedia, list with brightest magnitudes", "url": "https://en.wikipedia.org/wiki/Great_comet"}
REPORTED = {
    "C/1956 R1": -0.5, "C/1965 S1-A": -15.2, "C/1969 Y1": 0.0, "C/1975 V1": -3.0, "C/1996 B2": 0.0, "C/1995 O1": -1.8,
    "C/2006 P1": -5.5, "C/2011 W3": -4.0, "C/2020 F3": 0.5, "C/2023 A3": -4.9, "C/2024 G3": -3.8,
}
# Comets that broke up: the Julian day after which there is nothing to show, and what happened.
ENDS = {
    "3D": (2397850.5, "It was seen in two pieces in 1846 and 1852 and never again."),
    "C/2012 S1": (2456631.5, "It broke up at its perihelion on 28 November 2013; what was left faded within days."),
}
CLASSES = {
    "HTC": "Halley type, 20 to 200 years", "ETc": "Encke type, inside the orbit of Jupiter",
    "JFc": "Jupiter family, short period", "JFC": "Jupiter family, short period",
    "COM": "Long ellipse, or close to a parabola", "PAR": "Taken as a parabola", "HYP": "Hyperbola",
}
YEAR = 365.25
STEP = 10  # days between the states that are asked for
FAR_STEP = 60  # days between those that are kept far from the Sun
NEAR = 400.0  # days around the perihelion with the full number of states
TODAY = time.time() / 86400 + 2440587.5
FIRST_MEASURED_YEAR = 1577  # before Tycho Brahe there are only descriptions
PARABOLA_NOTE = "The orbit was taken to be a parabola, because the observations are too few or too rough to tell."


def download(url, params=None):
    """The answer as text, from the cache if it is there. JPL asks for one request at a time."""
    if params:
        url += "?" + urllib.parse.urlencode(params)
    path = os.path.join(CACHE, re.sub(r"[^\w.-]+", "_", url.split("//")[1])[:200])
    if os.path.exists(path):
        with open(path, encoding="utf-8") as file:
            return file.read()
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as response:
                text = response.read().decode("utf-8", "replace")
            break
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 ** (attempt + 1))
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".part", "w", encoding="utf-8") as file:
        file.write(text)
    os.replace(path + ".part", path)
    return text


def records_of(comet_id):
    """Horizons commands for the orbit solutions of a comet, one for each return."""
    text = download(HORIZONS, {"format": "text", "COMMAND": f"'DES={comet_id};'", "MAKE_EPHEM": "NO"})
    found = re.findall(r"^\s+(9\d{7})\s+-?\d+\s", text, re.M)
    if not found:
        found = re.findall(r"Rec #:(9\d{7})", text)
    if not found:
        raise RuntimeError(f"Horizons has no orbit of {comet_id}")
    return [header_of(record) for record in found]


def header_of(record):
    text = download(HORIZONS, {"format": "text", "COMMAND": f"'{record};'", "MAKE_EPHEM": "NO"})

    def number(name):
        match = re.search(rf"\b{name}=\s*(-?[\d.]+(?:E[+-]?\d+)?)", text)
        return float(match[1]) if match else None
    observations = re.search(r"# obs:\s*(\d+[^\n]*?)\s*$", text, re.M)
    return {
        "record": record, "tp": number("TP"), "e": number("EC"), "period": number("PER"), "epoch": number("EPOCH"),
        "q": number("QR"), "i": number("IN"), "two_body": "TWO-BODY" in text,
        "observations": re.sub(r"\s+", " ", observations[1]) if observations else None,
    }


MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()


def limit_in(text):
    """Horizons keeps some orbits only for a part of the time: ("prior to" or "after", Julian day), if it says so."""
    match = re.search(r"No ephemeris for target .* (prior to|after) (A\.D\.|B\.C\.) (\d+)-(\w{3})-(\d+)", text)
    if not match:
        return None
    year = int(match[3]) if match[2] == "A.D." else 1 - int(match[3])
    month, day = MONTHS.index(match[4].upper()) + 1, int(match[5])
    calendar = GREGORIAN if (year, month, day) >= (1582, 10, 15) else JULIAN
    return match[1], julian_day(year, month, day, 0.0, calendar)


def states_of(record, start, end):
    text = download(HORIZONS, {
        "format": "text", "COMMAND": f"'{record};'", "OBJ_DATA": "NO", "EPHEM_TYPE": "VECTORS", "CENTER": "'500@10'",
        "START_TIME": f"'JD {start:.1f}'", "STOP_TIME": f"'JD {end:.1f}'", "STEP_SIZE": f"'{STEP} d'",
        "VEC_TABLE": "'2'", "REF_PLANE": "ECLIPTIC", "OUT_UNITS": "AU-D", "CSV_FORMAT": "YES",
    })
    limit = limit_in(text)
    if limit and limit[0] == "prior to" and start < limit[1] + 1 < end:
        return states_of(record, math.ceil(limit[1] / STEP + 0.2) * STEP + 0.5, end)
    if limit and limit[0] == "after" and start < limit[1] - 1 < end:
        return states_of(record, start, math.floor(limit[1] / STEP - 0.2) * STEP + 0.5)
    if "$$SOE" not in text:
        raise RuntimeError(f"No states for {record}: {text[-600:]}")
    rows = text.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()
    return [[float(cells[0]), *map(float, cells[2:8])] for cells in (row.split(",") for row in rows)]


def perihelia(states):
    """Times of least distance from the Sun, and the state there."""
    found = []
    for first, second in zip(states, states[1:]):
        outward = [sum(state[i] * state[i + 3] for i in (1, 2, 3)) for state in (first, second)]
        if not outward[0] < 0 <= outward[1]:
            continue
        base = min((first, second), key=lambda s: sum(x * x for x in s[1:4]))
        # Within these few days the comet moves around the Sun alone, near enough.
        low, high = first[0], second[0]
        for _ in range(60):
            middle = (low + high) / 2
            _, velocity = moved(base, middle)
            position, _ = moved(base, middle)
            if sum(p * v for p, v in zip(position, velocity)) < 0:
                low = middle
            else:
                high = middle
        found.append(((low + high) / 2, *moved(base, (low + high) / 2)))
    return found


def moved(state, jd):
    h = 1e-4
    a, b = (two_body(state[1:4], state[4:7], jd - state[0] + side) for side in (-h, h))
    return two_body(state[1:4], state[4:7], jd - state[0]), tuple((y - x) / (2 * h) for x, y in zip(a, b))


def elements(base, jd):
    """Shape and tilt of the orbit at the perihelion. Energy and angular momentum are taken from the given state,
    because they are the same all along the orbit, and are more exact there."""
    p, v = base[1:4], base[4:7]
    r = math.sqrt(sum(x * x for x in p))
    h = (p[1] * v[2] - p[2] * v[1], p[2] * v[0] - p[0] * v[2], p[0] * v[1] - p[1] * v[0])
    h2 = sum(x * x for x in h)
    energy = sum(x * x for x in v) / 2 - GM_SUN / r
    e = math.sqrt(max(0.0, 1 + 2 * energy * h2 / GM_SUN ** 2))
    q = h2 / GM_SUN / (1 + e)
    node = math.degrees(math.atan2(h[0], -h[1])) % 360
    top, _ = moved(base, jd)
    out = math.sqrt(sum(x * x for x in top))
    along = (top[0] * math.cos(math.radians(node)) + top[1] * math.sin(math.radians(node))) / out
    peri = math.degrees(math.acos(max(-1.0, min(1.0, along))))
    if top[2] < 0:
        peri = 360 - peri
    closed = e < 0.99995
    a = q / (1 - e) if closed else None
    return {
        "e": round(e, 6), "q": round(q, 6), "i": round(math.degrees(math.acos(h[2] / math.sqrt(h2))), 4),
        "node": round(node, 4), "peri": round(peri, 4), "a": round(a, 4) if a else None,
        "period_years": round(a ** 1.5, 3) if a else None,
    }


def utc(jd_tt):
    return Moment.nearest_minute(float(universal(jd_tt))).isoformat()


def year_of(jd):
    return calendar_date(jd, JULIAN if jd < 2299160.5 else GREGORIAN)[0]


def year_start(year):
    return julian_day(year, 1, 1, 0.0, JULIAN if year < 1583 else GREGORIAN)


def ahead_years(records):
    """How far after the last orbit solution the returns are still calculated: two more, or one that is late."""
    period = records[-1]["period"]
    return period * 1.6 if period > 30 else period * 2.6


def thin(states, tops):
    """Far from the Sun fewer states are enough."""
    kept = [state for i, state in enumerate(states)
            if i in (0, len(states) - 1) or i % (FAR_STEP // STEP) == 0 or any(abs(state[0] - top) <= NEAR for top in tops)]
    return [[state[0], *(round(x, 9) for x in state[1:4]), *(round(x, 11) for x in state[4:7])] for state in kept]


def one_for_each_return(records):
    """Newer solutions can belong to a return that has one already; the one with the later epoch stays."""
    kept = []
    for record in sorted(records, key=lambda item: (item["tp"], item["epoch"])):
        if kept and record["period"] and record["tp"] - kept[-1]["tp"] < 0.3 * record["period"] * YEAR:
            if record["epoch"] > kept[-1]["epoch"]:
                kept[-1] = record
        else:
            kept.append(record)
    return kept


def passages_of(comet_id):
    records = one_for_each_return(records_of(comet_id))
    periodic = len(records) > 1
    passages, paths = [], []
    reached = -math.inf  # until when the solutions so far have been used
    for index, record in enumerate(records):
        tp, last = record["tp"], index == len(records) - 1
        arc = re.search(r"\((\d+)-(\d+)\)", record["observations"] or "")
        first_year, last_year = (int(arc[1]), int(arc[2])) if arc else (math.inf, -math.inf)
        if periodic:
            half = record["period"] * YEAR / 2
            start, end = tp - half, tp + half
            if index:
                before = records[index - 1]["tp"]
                # Returns without a solution of their own, but inside the observations of this one.
                if tp - before > 3 * half and first_year <= year_of(tp - 2 * half) + 1:
                    start = max(reached, year_start(first_year) - half)
                start = max(start, reached, (before + tp) / 2 if tp - before < 3 * half else -math.inf)
            if last:
                end = tp + ahead_years(records) * YEAR
            else:
                after = records[index + 1]["tp"]
                if after - tp < 3 * half:
                    end = min(end, (after + tp) / 2)
                elif last_year >= year_of(after) - 1:
                    end = after - half
            reached = end
        else:
            reach = 1.5 if record["two_body"] else 5
            start, end = tp - reach * YEAR, tp + reach * YEAR
        end = min(end, ENDS.get(comet_id, (math.inf,))[0])
        if start >= end:
            continue
        start, end = math.ceil(start / STEP) * STEP + 0.5, math.floor(end / STEP) * STEP + 0.5
        states = states_of(record["record"], start, end)
        tops = perihelia(states)
        if not tops:
            raise RuntimeError(f"{comet_id}: no perihelion between {start} and {end}")
        edges = [states[0][0]] + [(a[0] + b[0]) / 2 for a, b in zip(tops, tops[1:])] + [states[-1][0]]
        for number, (jd, *_) in enumerate(tops):
            own = [s for s in states if edges[number] - STEP <= s[0] <= edges[number + 1] + STEP]
            base = min(own, key=lambda s: abs(s[0] - jd))
            if abs(jd - tp) > 100:
                quality = "predicted" if jd > TODAY else "linked"
            else:
                quality = "measured" if year_of(jd) >= FIRST_MEASURED_YEAR else "reconstructed"
            passages.append({
                "perihelion_utc": utc(jd), "perihelion_jd_tt": round(jd, 5),
                "perihelion_au": elements(base, jd)["q"], "quality": quality, "elements": elements(base, jd),
                "horizons_record": record["record"], "observations": record["observations"],
                "note": PARABOLA_NOTE if record["e"] == 1.0 and record["two_body"] else None,
            })
            paths.append({"from": max(own[0][0], edges[number]), "to": min(own[-1][0], edges[number + 1]), "states": thin(own, [jd])})
    # The way must not have holes between two neighbours.
    for before, after in zip(paths, paths[1:]):
        if 0 < after["from"] - before["to"] <= 2 * STEP:
            middle = (before["states"][-1][0] + after["states"][0][0]) / 2
            before["to"], after["from"] = min(middle, before["states"][-1][0]), max(middle, after["states"][0][0])
    return passages, paths


def photometry(comet_id, card, mpc):
    """Magnitude = m1 + 5 log(distance from the Earth) + k1 log(distance from the Sun)."""
    if comet_id in mpc:
        return {**mpc[comet_id], "source": "Minor Planet Center"}
    found = {item["name"]: item["value"] for item in card.get("phys_par", [])}
    if found.get("M1") and found.get("K1"):
        return {"m1": float(found["M1"]), "k1": float(found["K1"]), "source": "JPL Small-Body Database"}
    return None


def brightest(light, path):
    """The estimated magnitude at its best."""
    best = 99.0
    for jd, *state in path["states"]:
        days = np.arange(jd, jd + STEP)
        suns = -frames.turn(frames.ecliptic_j2000(), places.earth_from_sun(days)) / places.AU
        for day in range(STEP):
            place = two_body(state[:3], state[3:], day)
            distance = math.sqrt(sum((a + b) ** 2 for a, b in zip(place, suns[day])))
            r = math.sqrt(sum(x * x for x in place))
            best = min(best, light["m1"] + 5 * math.log10(distance) + light["k1"] * math.log10(r))
    return best


def mpc_magnitudes():
    """Magnitude parameters of the comets that the Minor Planet Center follows now."""
    found = {}
    for line in download(MPC).splitlines():
        name = line[102:158].strip()
        numbers = re.match(r"\s*(-?[\d.]+)\s+([\d.]+)\s*$", line[90:101])
        if numbers:
            found[re.match(r"[^/]*/\d+ \w+|[^/]+", name)[0] if name[1:2] == "/" else name.split("/")[0]] = {
                "m1": float(numbers[1]), "k1": round(float(numbers[2]) * 2.5, 2)}
    return found


def date_text(iso):
    match = re.match(r"\s*(-?\d+)-(\w+)-(\d+)", iso or "")
    if not match:
        return None
    months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
    month = match[2] if not match[2].isdigit() else months[int(match[2]) - 1]
    year = int(match[1])
    return f"{int(match[3])} {month} {year if year > 0 else f'{1 - year} BC'}"


def build(comet_id, name, category, great, mpc):
    card = json.loads(download(SBDB, {"sstr": comet_id, "phys-par": 1, "discovery": 1}))
    passages, paths = passages_of(comet_id)
    found = card.get("discovery") or {}
    first = date_text(card["orbit"].get("first_obs"))
    if comet_id == "1P":
        discovery = "Known since antiquity; Edmond Halley showed in 1705 that it returns"
    elif found.get("date"):
        discovery = f"{date_text(found['date'])}, {found['who']}"
    else:
        discovery = None
    light, note, reported = photometry(comet_id, card, mpc), None, REPORTED.get(comet_id)
    if light and reported is not None and abs(brightest(light, paths[-1]) - reported) > 1.5:
        # The formula is fitted to all observations, most of them far from the Sun, and can miss what was really seen.
        light, note = None, f"The usual formula ({light['source']}) misses the reported brightness by more than 1.5 magnitudes, so it is not used."
    file = re.sub(r"[^\w-]+", "_", comet_id) + ".json.gz"
    return {
        "id": comet_id, "designation": f"{comet_id}/{name}" if re.fullmatch(r"\d+[PDI]", comet_id) else comet_id,
        "name": f"{comet_id}/{name}" if category == "interstellar" else name, "category": category, "great": great, "orbit_class": CLASSES[card["object"]["orbit_class"]["code"]],
        "period_years": passages[-1]["elements"]["period_years"], "discovery": discovery,
        "first_observation": None if discovery else first, "fate": ENDS.get(comet_id, (None, None))[1],
        "photometry": light, "photometry_note": note,
        "reported_magnitude": {"value": reported, "source": GREAT_COMETS} if reported is not None else None,
        "source": {"title": "JPL Horizons and Small-Body Database",
                   "url": "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?" + urllib.parse.urlencode({"sstr": comet_id})},
        "path": file, "passages": passages,
    }, paths


def main():
    mpc = mpc_magnitudes()
    fresh = os.path.join(DATA, "paths.new")
    shutil.rmtree(fresh, ignore_errors=True)
    os.makedirs(fresh)
    comets = []
    for entry in COMETS:
        comet, paths = build(*entry, mpc)
        comets.append(comet)
        with open(os.path.join(fresh, comet["path"]), "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as file:
            file.write(json.dumps(paths, separators=(",", ":")).encode())
        print(f"{comet['id']:12} {len(comet['passages']):3} passages, {sum(len(p['states']) for p in paths)} states", flush=True)
    about = ("Comets of the catalogue. Orbits: JPL Horizons, one solution for each return where there is one. "
             "Elements are osculating at the perihelion, ecliptic J2000; times are in UTC. Made by tools/build_comet_data.py.")
    new_list = os.path.join(DATA, "comets.json.new")

    # The engine of the site calculates the rest, from the new files.
    comet_engine._catalogue = lambda: {"comets": [{**comet, "path": os.path.join(os.pardir, "paths.new", comet["path"])} for comet in comets]}
    for comet in comets:
        for index, passage in enumerate(comet["passages"]):
            passage.update(comet_engine.calculate_passage(comet["id"], index))
    with open(new_list, "w", encoding="utf-8") as file:
        json.dump({"about": about, "built": time.strftime("%Y-%m-%d"), "comets": comets}, file, ensure_ascii=False, indent=1)
    shutil.rmtree(os.path.join(DATA, "paths"), ignore_errors=True)
    os.replace(fresh, os.path.join(DATA, "paths"))
    os.replace(new_list, os.path.join(DATA, "comets.json"))


if __name__ == "__main__":
    main()
