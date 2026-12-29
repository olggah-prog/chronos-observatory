"""What old systems of the sky would say about the weather of a day: Ptolemy, India, Babylon, the Greek star calendars, China and the Maya.

Only rules that a source gives and that can be calculated from the sky. The answer has facts, and the page puts them into words
(frontend/src/components/OldWeather.jsx). Which rules were left out, and where ours are simpler than the source, is in ARCHITECTURE.md.
"""
import json
import math
import os
from functools import lru_cache

import numpy as np

from astronomy import places
from astronomy.frames import ayanamsha
from astronomy.houses import angles_of_place
from astronomy.seasons import YEAR, meeting, sun_after, sun_near, turned_by
from astronomy.times import terrestrial
from astronomy.visibility import Twilights

from jyotish import LAHIRI, NAKSHATRA
from moments import Moment

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "old_weather")
SIDEREAL = "fagan_bradley"
UNIX_EPOCH = 2440587.5
MONTH = 29.530589
TITHI = 12.0  # degrees that the Moon gains on the Sun
FIVE = ("Saturn", "Jupiter", "Mars", "Venus", "Mercury")


def seconds(jd: float) -> int:
    return round((jd - UNIX_EPOCH) * 86400)


def longitude(name: str, jd: float, zodiac: str = "tropical") -> float:
    return places.ecliptic(name, jd, zodiac)[0]


def moon_ahead(jd: float) -> float:
    """How far the Moon is past the new moon, 0 to 360."""
    return (longitude("Moon", jd) - longitude("Sun", jd)) % 360.0


def moon_at(angle: float, near: float) -> float:
    """The moment closest to `near` when the Moon is so far past the Sun."""
    return meeting(lambda jd: turned_by(moon_ahead(jd) - angle), near, 360.0 / MONTH)


def phase_until(angle: float, jd: float) -> float:
    """The last moment up to `jd` when it was."""
    found = moon_at(angle, jd - ((moon_ahead(jd) - angle) % 360.0) / 360.0 * MONTH)
    return found if found <= jd else moon_at(angle, found - MONTH)


def phase_after(angle: float, jd: float) -> float:
    found = moon_at(angle, jd + ((angle - moon_ahead(jd)) % 360.0) / 360.0 * MONTH)
    return found if found > jd else moon_at(angle, found + MONTH)


# --- Ptolemy, Tetrabiblos II.12: signs begin at the equinox -------------------------------------------------------------------

HOUSES = ("Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter")  # I.17
EXALTATIONS = {0: "Sun", 1: "Moon", 3: "Jupiter", 5: "Mercury", 6: "Saturn", 9: "Mars", 11: "Venus"}  # I.19
# I.18: of fire, earth, air and water, by day and by night. In water Mars rules, with Venus by day and the Moon by night.
TRIPLICITIES = ((("Sun",), ("Jupiter",)), (("Venus",), ("Moon",)), (("Saturn",), ("Mercury",)), (("Mars", "Venus"), ("Mars", "Moon")))
ASPECTS = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}


def _claims(planet: str, place: float, by_day: bool, jd: float) -> int:
    """In how many ways a planet is at home in a place of the zodiac: house, exaltation, triplicity, or an aspect from its own sign."""
    sign = int(place // 30) % 12
    apart = (int(longitude(planet, jd) // 30) - sign) % 12
    return sum((HOUSES[sign] == planet, EXALTATIONS.get(sign) == planet, planet in TRIPLICITIES[sign % 4][0 if by_day else 1], apart in (0, 2, 3, 4, 6, 8, 9, 10)))


def ruler_of(jd: float, luminary: float, lat: float, lon: float) -> str:
    """Which of the five planets rules a new or full moon at a place: the one with most claims to the place of the luminary and to the angle that follows it."""
    asc, mc = angles_of_place(jd, lat, lon)[:2]
    corners = (asc, mc, (asc + 180.0) % 360.0, (mc + 180.0) % 360.0)
    following = min(corners, key=lambda corner: (corner - luminary) % 360.0)
    by_day = (longitude("Sun", jd) - asc) % 360.0 >= 180.0
    here = {planet: _claims(planet, luminary, by_day, jd) for planet in FIVE}
    there = {planet: _claims(planet, following, by_day, jd) for planet in FIVE}
    house = HOUSES[int(luminary // 30) % 12]
    return max(FIVE, key=lambda planet: (here[planet] + there[planet], here[planet], planet == house))


def _syzygy(jd: float, kind: str, lat: float, lon: float) -> dict:
    moon, height = places.ecliptic("Moon", jd)[:2]
    return {
        "kind": kind, "utc": seconds(jd), "sign": int(moon // 30) % 12, "part": int(moon % 30 // 10),
        "north": height >= 0, "ruler": ruler_of(jd, moon, lat, lon),
    }


def ptolemy(jd: float, lat: float, lon: float) -> dict:
    cardinal = sun_near(longitude("Sun", jd) // 90 * 90.0, jd - (longitude("Sun", jd) % 90) / 360 * YEAR)
    new, full = phase_until(0.0, cardinal), phase_until(180.0, cardinal)
    kind, angle = ("new", 0.0) if new > full else ("full", 180.0)
    quarter = _syzygy(max(new, full), kind, lat, lon)
    month = _syzygy(phase_until(angle, jd), kind, lat, lon)
    around = [(moment, name) for name, angle in (("new", 0.0), ("first", 90.0), ("full", 180.0), ("last", 270.0))
              for moment in (phase_until(angle, jd), phase_after(angle, jd))]
    moment, name = min(around, key=lambda item: abs(item[0] - jd))
    return {"quarter": quarter, "month": month, "phase": {"kind": name, "utc": seconds(moment), "days": round(moment - jd, 2)}, "moon": _next_aspect(jd)}


def _next_aspect(jd: float) -> dict:
    """The planet that the Moon comes to next, by one of the five aspects."""
    best = None
    for planet in FIVE:
        ahead = (longitude(planet, jd) - longitude("Moon", jd)) % 360.0
        for turned in (0, 60, 90, 120, 180, 240, 270, 300, 360):
            if 0 < (way := ahead - turned) and (best is None or way < best[0]):
                best = way, planet, turned % 360
    way, planet, turned = best
    moment = meeting(lambda at: turned_by(longitude("Moon", at) - longitude(planet, at) + turned), jd + way / 12.6, 12.6)
    return {"planet": planet, "aspect": ASPECTS[min(turned, 360 - turned)], "utc": seconds(moment)}


# --- India: Brihat Samhita 21 and 28, Krishi-Parashara ------------------------------------------------------------------------

PURVA_ASHADHA = 19  # from 0 for Ashvini
SEED_DAYS = (8, 6, 16, 24, 20, 3)  # 21.30, from Margashirsha to Vaishakha
ABUNDANT = (24, 25, 19, 20, 3)  # 21.28
MANY_DAYS = (23, 8, 5, 14, 9)  # 21.29
MARGASHIRSHA = 8  # from 0 for Chaitra
TITHIS = 195  # of 21.7. The Moon is then in the same nakshatra again, which is so for lunar days and not for days of the Sun.
YEAR_RULERS = ("Saturn", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus")


def _nakshatra(jd: float) -> int:
    return int(longitude("Moon", jd, LAHIRI) / NAKSHATRA) % 27


def _lunar_month(jd: float) -> tuple:
    """The month from new moon to new moon, from 0 for Chaitra, and the moment it began. It is named after the sign that the Sun enters in it."""
    start = phase_until(0.0, jd)
    return (int(longitude("Sun", start, LAHIRI) // 30) + 1) % 12, start


def _seeds(jd: float) -> dict:
    """Whether clouds of this moment carry the rain of the coming season, and of which."""
    month, start = _lunar_month(jd)
    after = (month - MARGASHIRSHA) % 12
    in_season = after < 6
    if after == 0:
        # It begins when the Moon comes to Purva Ashadha after the new moon.
        gone = (PURVA_ASHADHA * NAKSHATRA - longitude("Moon", start, LAHIRI)) % 360.0
        in_season = jd - start >= gone / 13.2
    nakshatra = _nakshatra(jd)
    kind = "abundant" if nakshatra in ABUNDANT else "days" if nakshatra in MANY_DAYS else None
    return {"carries": in_season, "nakshatra": nakshatra, "month": month, "kind": kind if in_season else None,
            "days": SEED_DAYS[after] if in_season and kind == "days" else None}


def _tithis_away(jd: float, count: int) -> float:
    return moon_at((moon_ahead(jd) + count * TITHI) % 360.0, jd + count * TITHI / 360.0 * MONTH)


def _shaka_year(jd: float) -> int:
    """The year of the Shaka era that began with the new moon of Chaitra."""
    month, start = _lunar_month(jd)
    middle = start + (5.5 - month) * MONTH  # about September, so that the count of the years of the Sun cannot slip
    return math.floor((middle - 1721060.0) / 365.2425) - 78


def india(jd: float) -> dict:
    seeds = _seeds(jd)
    other = _tithis_away(jd, TITHIS if seeds["carries"] else -TITHIS)
    signs = []
    place = {name: longitude(name, jd) for name in FIVE + ("Sun", "Moon")}
    apart = lambda one, other_one: abs(turned_by(place[one] - place[other_one]))
    for one, other_one in (("Mercury", "Venus"), ("Mercury", "Jupiter"), ("Venus", "Jupiter")):
        if apart(one, other_one) <= 1.0:
            signs.append({"kind": "conjunction", "planets": [one, other_one]})
    if apart("Mars", "Saturn") <= 1.0:
        signs.append({"kind": "fire", "planets": ["Mars", "Saturn"]})
    if min(abs(turned_by(moon_ahead(jd) - angle)) for angle in (0.0, 180.0)) <= TITHI / 2:
        signs.append({"kind": "new" if abs(turned_by(moon_ahead(jd))) < 90 else "full"})
    if min(abs(turned_by(place["Sun"] - angle)) for angle in (90.0, 270.0)) <= 0.5:
        signs.append({"kind": "solstice"})
    if int(longitude("Sun", jd, LAHIRI) / NAKSHATRA) == 5:
        signs.append({"kind": "ardra"})
    sides = [turned_by(place[name] - place["Sun"]) for name in FIVE]
    if max(map(abs, sides)) <= 30.0 and (min(sides) > 0 or max(sides) < 0):
        signs.append({"kind": "one_side"})
    then = _seeds(other)
    return {"seeds": seeds, "other_utc": seconds(other), "other_carries": then["carries"], "other_kind": then["kind"], "other_days": then["days"],
            "signs": signs, "ruler": YEAR_RULERS[(3 * _shaka_year(jd) + 2) % 7]}


# --- Babylon: MUL.APIN II, and AO 6449 (TU 19) from Uruk ----------------------------------------------------------------------

CAPRICORN, SCORPIO, PISCES = 9, 7, 11
WINTER = (225.0, 315.0)  # of the Sun, from the equinox: the months 9 to 11 of the ideal year, whose equinox is on the 15th of month 1
MERCURY_LIMIT = 62.0


def babylon(jd: float, lat: float, lon: float) -> dict:
    sun = longitude("Sun", jd)
    season = "winter" if WINTER[0] <= sun < WINTER[1] else "wind_spring" if sun >= 315.0 or sun < 45.0 else "heat" if sun < 135.0 else "wind_autumn"
    place = {name: longitude(name, jd, SIDEREAL) for name in FIVE}
    sign = {name: int(value // 30) % 12 for name, value in place.items()}
    cold = [name for name in FIVE if sign[name] in (CAPRICORN, SCORPIO) or (sign[name] == PISCES and place[name] % 30 < 15.0)]
    signs = [{"kind": "cold", "planets": cold}] if cold else []
    for other, kind in (("Mercury", "heavy_rain"), ("Saturn", "rain")):
        apart = (sign[other] - sign["Jupiter"]) % 12
        if apart in (0, 6):
            signs.append({"kind": kind, "planets": ["Jupiter", other], "opposite": apart == 6})
    if season == "winter" and abs(lat) <= MERCURY_LIMIT and (seen := _mercury_appeared(math.floor(jd), round(lat, 1), round(lon, 1))):
        signs.append({"kind": "mercury", "utc": seconds(seen)})
    return {"season": season, "signs": signs}


@lru_cache(maxsize=256)
def _mercury_appeared(day: int, lat: float, lon: float):
    """When Mercury was seen for the first time in the last seven days, or None."""
    twilights = Twilights(day - 25.0, day + 2.0, lat, lon)  # it has to be unseen before
    found = [jd for morning in (True, False) for jd in twilights.turning_points("Mercury", False, morning, True) if day - 7.0 <= jd <= day + 1.0]
    return max(found, default=None)


# --- The Greek star calendars, collected by Geminus ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _greek_days() -> tuple:
    """(sign, day, share of the sign that has passed when it begins, [[who, weather], ...]) from Aries on."""
    with open(os.path.join(DATA, "geminus.json"), encoding="utf-8") as file:
        signs = json.load(file)["signs"]
    found = []
    for number, sign in enumerate(signs):
        for day in sorted({entry[0] for entry in sign["entries"]}):
            found.append((number, day, (day - 1) / sign["days"], [[who, words] for at, who, words in sign["entries"] if at == day]))
    return tuple(found), tuple(sign["days"] for sign in signs)


def greece(jd: float) -> dict:
    entries, lengths = _greek_days()
    sun = longitude("Sun", jd)
    sign = int(sun // 30) % 12
    day = int(sun % 30 / 30 * lengths[sign]) + 1

    def told(index):
        number, at, share, said = entries[index % len(entries)]
        # The middle of the day, so that it does not fall on the one before.
        degree = (number + share + 0.5 / lengths[number]) * 30.0
        return {"sign": number, "day": at, "said": said, "utc": seconds(sun_near(degree, jd + turned_by(degree - sun) / 360 * YEAR))}

    here = [(number, at) for number, at, _, _ in entries]
    before = max((i for i, key in enumerate(here) if key <= (sign, day)), default=len(here) - 1)
    is_today = here[before] == (sign, day)
    return {"sign": sign, "day": day, "today": told(before)["said"] if is_today else None, "before": told(before - 1 if is_today else before), "after": told(before + 1)}


# --- China: the 72 pentads ----------------------------------------------------------------------------------------------------

# Those that tell of the weather, as degrees of the Sun from the equinox at which they begin.
PENTADS = (5, 10, 25, 105, 125, 130, 135, 140, 155, 180, 190, 225, 230, 240, 245, 250, 310, 315)


def china(jd: float) -> dict:
    sun = longitude("Sun", jd)
    last = max((degree for degree in PENTADS if degree <= sun), default=PENTADS[-1])
    following = PENTADS[(PENTADS.index(last) + 1) % len(PENTADS)]
    return {"now": last, "is_now": (sun - last) % 360.0 < 5.0, "since_utc": seconds(sun_after(last, jd - YEAR + 1.0) if (sun - last) % 360 > 359 else sun_near(last, jd - ((sun - last) % 360) / 360 * YEAR)),
            "next": following, "next_utc": seconds(sun_after(following, jd))}


# --- The Maya: the bearer of the year -----------------------------------------------------------------------------------------

CORRELATION = 584283  # as in frontend/src/utils/maya.js
SECOND_OF_POP = 2


def maya(local_day: int) -> dict:
    """`local_day` is the Julian day number of the date at the place. The year begins with the second day of Pop, as in the time of Landa."""
    day = local_day - CORRELATION
    start = day - (day + 348 - SECOND_OF_POP) % 365
    return {"bearer": (start - 1) % 20, "codex_bearer": (start - 2) % 20, "first_day": start + CORRELATION, "last_day": start + 364 + CORRELATION}


def old_weather(dt, lat: float, lon: float, local_day: int) -> dict:
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Latitude/longitude out of range.")
    jd = Moment.of(dt).julian_day
    return {"ptolemy": ptolemy(jd, lat, lon), "india": india(jd), "babylon": babylon(jd, lat, lon), "greece": greece(jd), "china": china(jd), "maya": maya(local_day)}
