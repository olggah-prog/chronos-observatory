"""Comets: where they stand in the sky, and what is known about them.

The path of a comet is not calculated from one set of orbital elements, because planets change it
at every passage. `data/comets/paths` holds the heliocentric state (position and velocity) of each
comet at many moments, integrated by JPL with all planets and, where known, the comet's own jets;
`tools/build_comet_data.py` gets them from JPL Horizons. Between two of these moments the comet
moves around the Sun on the ellipse, parabola or hyperbola of that state. Everything else, the Earth,
precession, nutation and the ayanamsha, comes from Swiss Ephemeris, as for the planets.

Nothing is asked of outside servers while the site runs, so it does not depend on them.
"""
import gzip
import json
import math
import os
from bisect import bisect_right
from datetime import datetime
from functools import lru_cache
from typing import Optional, Union

import swisseph as swe

from moments import Moment
from sky_engine import (
    FIRST_MOMENT, LAST_MOMENT, OUT_OF_CALENDAR, _angular_diff, _use_ephemeris, _zodiac_sign,
)

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "comets")
GM_SUN = 0.01720209894845 ** 2  # AU^3 / day^2; the comet itself weighs nothing next to it
LIGHT_DAYS_PER_AU = 499.004783836 / 86400.0
COMET_ORB = 2.0  # the same as for the stars
NAKED_EYE = 6.0  # magnitude
DARK_ELONGATION = 18.0  # degrees from the Sun; nearer than that a comet is lost in twilight, unless very bright
# Without a magnitude a famous comet is taken as bright on the wheel while it is this near to the Sun, in AU.
NEAR_SUN = 1.5
RETURN_DAYS = 365.0  # a bright comet counts as returning for so long before and after its perihelion


# Catalogue

@lru_cache(maxsize=1)
def _catalogue() -> dict:
    with open(os.path.join(DATA, "comets.json"), encoding="utf-8") as file:
        return json.load(file)


def comet_ids() -> list:
    return [comet["id"] for comet in _catalogue()["comets"]]


def _comet(comet_id: str) -> dict:
    for comet in _catalogue()["comets"]:
        if comet["id"] == comet_id:
            return comet
    raise KeyError(comet_id)


@lru_cache(maxsize=1)
def historical_records() -> dict:
    with open(os.path.join(DATA, "records.json"), encoding="utf-8") as file:
        return json.load(file)


# Path around the Sun

@lru_cache(maxsize=None)
def _path(comet_id: str) -> list:
    """One entry for each passage: { "from", "to", "days", "states" }, in Terrestrial Time."""
    name = _comet(comet_id)["path"]
    with gzip.open(os.path.join(DATA, "paths", name), "rt", encoding="utf-8") as file:
        passages = json.load(file)
    for passage in passages:
        passage["days"] = [state[0] for state in passage["states"]]
    return passages


def _stumpff(z: float) -> tuple:
    if z > 1e-3:
        s = math.sqrt(z)
        return (1.0 - math.cos(s)) / z, (s - math.sin(s)) / s ** 3
    if z < -1e-3:
        s = math.sqrt(-z)
        return (math.cosh(s) - 1.0) / -z, (math.sinh(s) - s) / s ** 3
    return 0.5 - z / 24.0 + z * z / 720.0, 1.0 / 6.0 - z / 120.0 + z * z / 5040.0


def two_body(position, velocity, days: float) -> tuple:
    """Where a body with this state is `days` later, moving around the Sun alone. For orbits of every shape."""
    if not days:
        return tuple(position)
    r0 = math.sqrt(sum(x * x for x in position))
    root = math.sqrt(GM_SUN)
    radial = sum(x * v for x, v in zip(position, velocity)) / root
    alpha = 2.0 / r0 - sum(v * v for v in velocity) / GM_SUN

    def kepler(x):
        c, s = _stumpff(alpha * x * x)
        value = radial * x * x * c + (1.0 - alpha * r0) * x ** 3 * s + r0 * x - root * days
        r = radial * x * (1.0 - alpha * x * x * s) + (1.0 - alpha * r0) * x * x * c + r0
        return value, r, c, s

    # The function always grows with x, and its slope is the distance from the Sun. So the
    # root is first enclosed and then found by Newton's method, which cannot leave the enclosure.
    step = root * days / r0
    low, high = (0.0, step) if days > 0 else (step, 0.0)
    while days > 0 and kepler(high)[0] < 0:
        low, high = high, high * 2.0
    while days < 0 and kepler(low)[0] > 0:
        low, high = low * 2.0, low
    x = (low + high) / 2.0
    for _ in range(200):
        value, r, _, _ = kepler(x)
        if value > 0:
            high = x
        else:
            low = x
        following = x - value / r
        if not low <= following <= high:
            following = (low + high) / 2.0
        if abs(following - x) <= 1e-13 * max(1.0, abs(x)):
            x = following
            break
        x = following
    _, _, c, s = kepler(x)
    f = 1.0 - x * x / r0 * c
    g = days - x ** 3 / root * s
    return tuple(f * p + g * v for p, v in zip(position, velocity))


def _passage_at(comet_id: str, jd_tt: float) -> Optional[int]:
    for index, passage in enumerate(_path(comet_id)):
        if passage["from"] <= jd_tt <= passage["to"]:
            return index
    return None


def heliocentric(comet_id: str, jd_tt: float) -> Optional[tuple]:
    """Ecliptic J2000 position in AU, or None where there is no reliable orbit for that time."""
    index = _passage_at(comet_id, jd_tt)
    if index is None:
        return None
    passage = _path(comet_id)[index]
    states = passage["states"]
    after = min(max(bisect_right(passage["days"], jd_tt), 1), len(states) - 1)
    first, second = states[after - 1], states[after]
    part = (jd_tt - first[0]) / (second[0] - first[0])
    weight = part * part * (3.0 - 2.0 * part)
    a = two_body(first[1:4], first[4:7], jd_tt - first[0])
    b = two_body(second[1:4], second[4:7], jd_tt - second[0])
    return tuple(p + (q - p) * weight for p, q in zip(a, b))


# As seen from the Earth

_GEOMETRIC = swe.FLG_SWIEPH | swe.FLG_TRUEPOS | swe.FLG_XYZ | swe.FLG_J2000 | swe.FLG_NONUT


def _sun(jd_tt: float) -> tuple:
    return swe.calc(jd_tt, swe.SUN, _GEOMETRIC)[0][:3]


def _unit(vector) -> tuple:
    length = math.sqrt(sum(x * x for x in vector))
    return tuple(x / length for x in vector)


def _cross(a, b) -> tuple:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _dot(a, b) -> float:
    return sum(x * y for x, y in zip(a, b))


@lru_cache(maxsize=4096)
def _frames(jd_tt: float, equatorial: bool) -> tuple:
    """The same three directions in the J2000 ecliptic and in the ecliptic (or equator) of date.

    Swiss Ephemeris does not offer its precession and nutation by themselves, so they are read off
    two stars a quarter of the sky apart, given by it in both frames.
    """
    flags = swe.FLG_SWIEPH | swe.FLG_TRUEPOS | swe.FLG_NOABERR | swe.FLG_NOGDEFL | swe.FLG_XYZ
    of_date = flags | (swe.FLG_EQUATORIAL if equatorial else 0)
    frames = []
    for flag in (flags | swe.FLG_J2000 | swe.FLG_NONUT, of_date):
        first, second = (_unit(swe.fixstar2("," + star, jd_tt, flag)[0][:3]) for star in ("alTau", "alLeo"))
        third = _unit(_cross(first, second))
        frames.append((first, _cross(third, first), third))
    return tuple(frames)


def _to_date(vector, jd_tt: float, equatorial: bool = False) -> tuple:
    old, new = _frames(jd_tt, equatorial)
    parts = [_dot(vector, axis) for axis in old]
    return tuple(sum(part * axis[i] for part, axis in zip(parts, new)) for i in range(3))


def _angles(vector) -> tuple:
    x, y, z = vector
    return math.degrees(math.atan2(y, x)) % 360.0, math.degrees(math.atan2(z, math.hypot(x, y)))


def _geocentric(comet_id: str, jd_tt: float) -> Optional[tuple]:
    """The apparent place in ecliptic J2000, in AU, and the distance from the Sun."""
    delay = 0.0
    for _ in range(4):
        # Both the comet and the Earth are taken when the light left: that is light time and aberration.
        at_sun = heliocentric(comet_id, jd_tt - delay)
        if at_sun is None:
            return None
        vector = tuple(c + s for c, s in zip(at_sun, _sun(jd_tt - delay)))
        delay = math.sqrt(_dot(vector, vector)) * LIGHT_DAYS_PER_AU
    # The light has come from there to where the Earth is now.
    way = tuple(c + s for c, s in zip(at_sun, _sun(jd_tt)))
    distance = math.sqrt(_dot(way, way))
    return tuple(distance * x for x in _unit(vector)), math.sqrt(_dot(at_sun, at_sun))


def _apparent_sun(jd_tt: float) -> tuple:
    return _sun(jd_tt - LIGHT_DAYS_PER_AU)


def _separation(a, b) -> float:
    a, b = _unit(a), _unit(b)
    return math.degrees(math.atan2(math.sqrt(sum(x * x for x in _cross(a, b))), _dot(a, b)))


def _magnitude(comet: dict, r: float, distance: float) -> Optional[float]:
    light = comet.get("photometry")
    if not light:
        return None
    return light["m1"] + 5.0 * math.log10(distance) + light["k1"] * math.log10(r)


def _is_bright(comet: dict, magnitude: Optional[float], elongation: float, r: float) -> bool:
    """Whether the comet could be seen with the naked eye; without a magnitude, whether it is a famous one near the Sun."""
    if magnitude is None:
        return comet["great"] and r <= NEAR_SUN
    # A very bright comet is seen nearer to the Sun, down to its very edge at the magnitude of Venus.
    return magnitude <= NAKED_EYE and elongation >= DARK_ELONGATION * min(1.0, max(0.1, (magnitude + 5.0) / 6.0))


def comet_position(comet_id: str, jd: float, zodiac: str = "sidereal") -> Optional[dict]:
    """The comet as seen from the centre of the Earth at a Julian day in Universal Time."""
    _use_ephemeris()
    jd_tt = jd + swe.deltat_ex(jd, swe.FLG_SWIEPH)
    found = _geocentric(comet_id, jd_tt)
    if found is None:
        return None
    vector, r = found
    distance = math.sqrt(_dot(vector, vector))
    tropical, latitude = _angles(_to_date(vector, jd_tt))
    right_ascension, declination = _angles(_to_date(vector, jd_tt, equatorial=True))
    shift = swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1] if zodiac == "sidereal" else 0.0
    longitude = (tropical - shift) % 360.0

    speed = None
    around = [_geocentric(comet_id, jd_tt + days) for days in (-0.05, 0.05)]
    if all(around):
        before, after = (_angles(_to_date(item[0], jd_tt))[0] for item in around)
        speed = ((after - before + 180.0) % 360.0 - 180.0) / 0.1
    comet = _comet(comet_id)
    passage = comet["passages"][_passage_at(comet_id, jd_tt)]
    elongation = _separation(vector, _apparent_sun(jd_tt))
    magnitude = _magnitude(comet, r, distance)
    return {
        "id": comet_id,
        "name": comet["name"],
        "longitude": round(longitude, 6) % 360.0,
        "latitude": round(latitude, 6),
        "right_ascension": round(right_ascension, 5),
        "declination": round(declination, 5),
        "zodiac_sign": _zodiac_sign(longitude),
        "distance_au": round(distance, 6),
        "sun_distance_au": round(r, 6),
        "speed_deg_per_day": None if speed is None else round(speed, 5),
        "elongation_from_sun": round(elongation, 3),
        "magnitude": None if magnitude is None else round(magnitude, 1),
        "bright": _is_bright(comet, magnitude, elongation, r),
        "returning": passage["bright"] and abs(jd_tt - passage["perihelion_jd_tt"]) <= RETURN_DAYS,
        "perihelion_utc": passage["perihelion_utc"],
        "quality": passage["quality"],
        "lunar_mansion": lunar_mansion(right_ascension, jd),
    }


def comets_at(jd: float, zodiac: str = "sidereal") -> list:
    """All comets that have a reliable orbit at this time, the brightest first."""
    found = [comet_position(comet_id, jd, zodiac) for comet_id in comet_ids()]
    return sorted((item for item in found if item), key=lambda item: (not item["bright"], item["magnitude"] if item["magnitude"] is not None else 99.0))


def comet_conjunctions(comets: list, planets: list, stars: list) -> list:
    """Planets and stars at the same longitude as a comet, and how far apart they really are in the sky.

    A comet can stand far from the ecliptic, so the same longitude alone does not mean that they are near.
    """
    conjunctions = []
    for comet in comets:
        for kind, items in (("planet", planets), ("star", stars)):
            for item in items:
                orb = _angular_diff(comet["longitude"], item["longitude"])
                if orb <= COMET_ORB:
                    apart = _separation(*(_direction(body["longitude"], body["latitude"]) for body in (comet, item)))
                    conjunctions.append({
                        "comet": comet["id"], "kind": kind, "body": item["name"],
                        "orb": round(orb, 4), "separation": round(apart, 3),
                    })
    return sorted(conjunctions, key=lambda item: item["orb"])


def _direction(longitude: float, latitude: float) -> tuple:
    longitude, latitude = math.radians(longitude), math.radians(latitude)
    return (math.cos(latitude) * math.cos(longitude), math.cos(latitude) * math.sin(longitude), math.sin(latitude))


# The 28 lunar mansions of Chinese astronomy

@lru_cache(maxsize=1)
def lunar_mansions() -> list:
    with open(os.path.join(DATA, "lunar_mansions.json"), encoding="utf-8") as file:
        return json.load(file)["mansions"]


@lru_cache(maxsize=256)
def _mansion_edges(year: int) -> tuple:
    """Right ascensions, in the equator of that year, of the stars at which the mansions begin.

    Precession made Zi (20) ever narrower. In the 13th century its star passed that of Shen (21), and since then
    it has no width: it begins where Shen does.
    """
    edges = [star_of_date(star, year, equatorial=True)[0] for star in lunar_mansions()]
    if (edges[20] - edges[19]) % 360.0 > 180.0:
        edges[19] = edges[20]
    return tuple(edges)


def star_of_date(star: dict, year: float, equatorial: bool = False) -> tuple:
    """Right ascension and declination, or tropical longitude and latitude, of a star of our tables in that year."""
    declination = math.radians(star["dec_deg"])
    moved = (year - 2000) / 3600000.0
    place = _direction(star["ra_deg"] + star["pm_ra_mas"] * moved / math.cos(declination), star["dec_deg"] + star["pm_dec_mas"] * moved)
    return _angles(_to_date(_to_ecliptic(place), 2451545.0 + (year - 2000) * 365.25, equatorial))


def _to_ecliptic(vector) -> tuple:
    tilt = math.radians(84381.448 / 3600.0)  # of the J2000 equator
    x, y, z = vector
    return (x, y * math.cos(tilt) + z * math.sin(tilt), z * math.cos(tilt) - y * math.sin(tilt))


def year_of(jd: float) -> int:
    return round(2000 + (jd - 2451545.0) / 365.25)


def lunar_mansion(right_ascension: float, jd: float) -> dict:
    """The mansion of a right ascension of date. Each begins at its leading star and reaches to the next one."""
    _use_ephemeris()
    past = [(right_ascension - edge) % 360.0 for edge in _mansion_edges(year_of(jd))]
    index = max(range(28), key=lambda i: (-past[i], i))  # the later one of two that begin together
    mansion = lunar_mansions()[index]
    return {**{key: mansion[key] for key in ("number", "chinese", "pinyin", "meaning")}, "degrees": round(past[index], 2)}


# A passage through the inner solar system

def _utc(jd_tt: float) -> str:
    return Moment.nearest_minute(jd_tt - swe.deltat_ex(jd_tt, swe.FLG_SWIEPH)).isoformat()


def calculate_passage(comet_id: str, index: int) -> dict:
    """For one passage: the nearest approach to the Earth, and when the comet could be seen with the naked eye.

    It takes a while, so tools/build_comet_data.py does it once and keeps the result in the catalogue.
    """
    _use_ephemeris()
    comet = _comet(comet_id)
    passage, path = comet["passages"][index], _path(comet_id)[index]
    perihelion = passage["perihelion_jd_tt"]

    def distance(jd_tt):
        vector, _ = _geocentric(comet_id, jd_tt)
        return math.sqrt(_dot(vector, vector))

    first = max(path["from"] + 1.0, perihelion - 400.0)
    last = min(path["to"] - 1.0, perihelion + 400.0)
    days = [first + day for day in range(int(last - first) + 1)]
    nearest = min(days, key=distance)
    low, high = max(first, nearest - 1.0), min(last, nearest + 1.0)
    while high - low > 1e-4:
        a, b = low + (high - low) / 3.0, high - (high - low) / 3.0
        if distance(a) < distance(b):
            high = b
        else:
            low = a
    nearest = (low + high) / 2.0

    visible, brightest = [], None
    if comet.get("photometry"):
        for day in days:
            vector, r = _geocentric(comet_id, day)
            magnitude = _magnitude(comet, r, math.sqrt(_dot(vector, vector)))
            if not _is_bright(comet, magnitude, _separation(vector, _apparent_sun(day)), r):
                continue
            brightest = magnitude if brightest is None else min(brightest, magnitude)
            if visible and day - visible[-1][1] <= 1.0:
                visible[-1][1] = day
            else:
                visible.append([day, day])
    return {
        "closest_approach_utc": _utc(nearest),
        "closest_approach_au": round(distance(nearest), 4),
        "bright": comet["great"] or bool(visible),
        "brightest_magnitude": None if brightest is None else round(brightest, 1),
        "visibility": [{"from_utc": _utc(start), "to_utc": _utc(end)} for start, end in visible],
    }


def comet_track(comet_id: str, start: Union[datetime, Moment], end: Union[datetime, Moment], count: int = 240) -> dict:
    """The comet and the Earth around the Sun, in the J2000 ecliptic, for drawing the orbit.

    The points are closer together where the comet is faster.
    """
    _use_ephemeris()
    first, last = (moment.julian_day for moment in (Moment.of(start), Moment.of(end)))
    first, last = (jd + swe.deltat_ex(jd, swe.FLG_SWIEPH) for jd in (first, last))
    index = _passage_at(comet_id, (first + last) / 2.0)
    if index is None or last <= first:
        raise ValueError("There is no reliable orbit of this comet for that time.")
    path = _path(comet_id)[index]
    first, last = max(first, path["from"]), min(last, path["to"])
    middle = min(max(_comet(comet_id)["passages"][index]["perihelion_jd_tt"], first), last)
    points = []
    for i in range(count + 1):
        part = 2.0 * i / count - 1.0
        jd_tt = middle + ((last - middle) if part > 0 else (middle - first)) * part * abs(part)
        points.append({
            "utc": _utc(jd_tt),
            "comet": [round(x, 5) for x in heliocentric(comet_id, jd_tt)],
            "earth": [round(-x, 5) for x in _sun(jd_tt)],
        })
    return {"id": comet_id, "frame": "heliocentric ecliptic J2000, AU", "points": points}


def comet_list() -> list:
    """The catalogue in short, for lists."""
    keys = ("id", "designation", "name", "category", "orbit_class", "period_years")
    return [
        {**{key: comet.get(key) for key in keys}, "passages": [
            {key: passage[key] for key in ("perihelion_utc", "perihelion_au", "quality", "bright")} for passage in comet["passages"]
        ]}
        for comet in _catalogue()["comets"]
    ]


def comet_details(comet_id: str) -> dict:
    comet = _comet(comet_id)
    records = [record for record in historical_records()["records"] if record["identification"].get("comet") == comet_id]
    return {
        **{key: value for key, value in comet.items() if key != "path"},
        "records": records,
    }


def find_perihelion(dt: Union[datetime, Moment], backwards: bool = False) -> dict:
    """The next or previous passage of a bright comet of the catalogue at its least distance from the Sun."""
    dt = Moment.of(dt)
    # A couple of minutes on, so that the one found last time is not found again.
    found = []
    for comet in _catalogue()["comets"]:
        for passage in comet["passages"]:
            if not passage["bright"]:
                continue
            days = (Moment.parse(passage["perihelion_utc"]) - dt).total_seconds() / 86400.0
            if days < -0.002 if backwards else days > 0.002:
                found.append((abs(days), comet, passage))
    if not found:
        raise ValueError(f"The catalogue has no {'earlier' if backwards else 'later'} bright comet.")
    _, comet, passage = min(found, key=lambda item: item[0])
    if not FIRST_MOMENT <= Moment.parse(passage["perihelion_utc"]) <= LAST_MOMENT:
        raise ValueError(OUT_OF_CALENDAR)
    return {"comet": comet["id"], "name": comet["name"], "perihelion_utc": passage["perihelion_utc"]}
