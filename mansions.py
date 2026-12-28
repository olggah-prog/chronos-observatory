"""The lunar mansions of China and the nakshatras of India, as ancient astronomers divided the sky.

China: 28 mansions (xiu) of unequal width. Each begins at its own star and reaches to the star of the next one,
counted along the equator. The stars are those of the Han dynasty, see `data/comets/lunar_mansions.json`.

India: 27 nakshatras, counted along the ecliptic from the star of Dhanishtha, beta Delphini, as in the Vedanga
Jyotisha. They are either equal, as there, or of three lengths, as in the system of Garga, see `data/nakshatras.json`.
Both are tied to a star, so neither depends on an ayanamsha.
"""
import json
import math
import os
from functools import lru_cache

from astronomy.frames import about_x, angles, ayanamsha, direction, nutation
from astronomy.times import terrestrial

from comet_engine import _mansion_edges, lunar_mansion, lunar_mansions, star_of_date, year_of

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")


@lru_cache(maxsize=1)
def _nakshatra_table() -> dict:
    with open(os.path.join(DATA, "nakshatras.json"), encoding="utf-8") as file:
        return json.load(file)


def nakshatra_starts(first: float, unequal: bool) -> list:
    """Where each nakshatra begins, when the one that the circle begins with starts at the longitude `first`."""
    table = _nakshatra_table()
    parts = [item["garga"] if unequal else 1.0 for item in table["nakshatras"]]
    before = table["starts_at"] - 1
    return [(first + (sum(parts[:index]) - sum(parts[:before])) * 360.0 / 27.0) % 360.0 for index in range(27)]


def _on_ecliptic(right_ascension: float, tilt: float) -> float:
    """The longitude at which the ecliptic crosses the hour circle of this right ascension."""
    angle = math.radians(right_ascension)
    return math.degrees(math.atan2(math.sin(angle), math.cos(angle) * math.cos(math.radians(tilt)))) % 360.0


def mansions_at(jd: float, planets: list, zodiac: str = "sidereal") -> dict:
    """Both divisions at a Julian day in Universal Time, with longitudes in the chosen zodiac.

    `places` says in which Chinese mansion each of the `planets` of the chart stands. That is decided on the equator,
    so near an edge a body far from the ecliptic, such as the Moon, can be in the mansion next to the one drawn at its longitude.
    """
    year = year_of(jd)
    jd_tt = float(terrestrial(jd))
    tilt = nutation(jd_tt)[2]
    shift = float(ayanamsha(jd_tt)) if zodiac == "sidereal" else 0.0

    def shown(longitude):
        return round((longitude - shift) % 360.0, 4) % 360.0

    edges = _mansion_edges(year)
    chinese = [{
        **{key: item[key] for key in ("number", "chinese", "pinyin", "meaning", "han_width")},
        "star": item["leading_star"],
        "longitude": shown(_on_ecliptic(edge, tilt)),
        "width": round((after - edge) % 360.0, 2),
    } for item, edge, after in zip(lunar_mansions(), edges, edges[1:] + edges[:1])]

    table = _nakshatra_table()
    stars = [star_of_date(item, year)[0] for item in table["nakshatras"]]
    first = stars[table["starts_at"] - 1]
    indian = [{
        **{key: item[key] for key in ("number", "name", "short", "sanskrit", "deity", "star")},
        "star_longitude": shown(star), "equal": shown(equal), "unequal": shown(unequal),
    } for item, star, equal, unequal in zip(table["nakshatras"], stars, nakshatra_starts(first, False), nakshatra_starts(first, True))]

    places = {}
    for body in planets:
        right_ascension = float(angles(about_x(-tilt) @ direction(body["longitude"] + shift, body["latitude"]))[0])
        found = lunar_mansion(right_ascension, jd)
        places[body["name"]] = {"number": found["number"], "degrees": found["degrees"]}
    return {"chinese": chinese, "indian": indian, "places": places}
