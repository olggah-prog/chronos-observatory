from datetime import datetime, timedelta, timezone
from typing import Optional, Union

import math
import os
import swisseph as swe

from moments import Moment

EPHE_PATH = os.getenv("EPHE_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "ephe"))
swe.set_ephe_path(EPHE_PATH)
swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
AYANAMSHA_NAME = "fagan_bradley"
SIDEREAL_FLAG = swe.FLG_SWIEPH | swe.FLG_SPEED | swe.FLG_SIDEREAL

PLANETS = {
    "Sun":     swe.SUN,
    "Moon":    swe.MOON,
    "Mercury": swe.MERCURY,
    "Venus":   swe.VENUS,
    "Mars":    swe.MARS,
    "Jupiter": swe.JUPITER,
    "Saturn":  swe.SATURN,
    "Uranus":  swe.URANUS,
    "Neptune": swe.NEPTUNE,
    "Pluto":   swe.PLUTO,
    "NNode":   swe.MEAN_NODE,
}

ZODIAC_SIGNS = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

INNER_PLANETS = {"Mercury", "Venus"}

FIXED_STARS = [
    "Aldebaran",
    "Regulus",
    "Antares",
    "Fomalhaut",
    "Spica",
    "Alcyone",
    "Sirius",
    "Vega",
    "Arcturus",
    "Achernar",
    "Pollux",
    "Deneb",
]


def _zodiac_sign(longitude: float) -> str:
    return ZODIAC_SIGNS[int(longitude / 30) % 12]


def _angular_diff(a: float, b: float) -> float:
    diff = abs(a - b) % 360
    return diff if diff <= 180 else 360 - diff


def _is_applying(planet_speed: float, planet_lon: float, star_lon: float) -> bool:
    diff = (star_lon - planet_lon) % 360
    if planet_speed >= 0:
        return diff < 180
    return diff > 180


def _get_fixed_stars(jd: float, planet_data: list, orb: float = 2.0) -> dict:
    swe.set_ephe_path(os.getenv("EPHE_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "ephe")))
    ayanamsha_value = round(swe.get_ayanamsa(jd), 6)
    stars = []
    conjunctions = []

    for name in FIXED_STARS:
        try:
            ret, xx, serr = swe.fixstar2(name, jd, swe.FLG_SWIEPH | swe.FLG_SPEED)
            ayan = swe.get_ayanamsa(jd)
            ret = tuple([ret[0] - ayan] + list(ret[1:]))
            star_lon = float(ret[0])
            star_lat = float(ret[1])
            star_dist = float(ret[2])

            stars.append({
                "name":      name,
                "lon":       round(star_lon, 4),
                "lat":       round(star_lat, 4),
                "dist_pc":   round(star_dist, 4),
                "zodiac_sign": _zodiac_sign(star_lon),
            })

            for p in planet_data:
                p_lon   = p["longitude"]
                p_speed = p["speed_deg_per_day"]
                diff    = _angular_diff(p_lon, star_lon)
                if diff <= orb:
                    conjunctions.append({
                        "star":       name,
                        "planet":     p["name"],
                        "orb":        round(diff, 4),
                        "applying":   _is_applying(p_speed, p_lon, star_lon),
                        "star_lon":   round(star_lon, 4),
                        "planet_lon": round(p_lon, 4),
                    })
        except Exception as e:
            print("[fixed_stars] " + name + ": " + str(e))
            continue

    return {
        "meta": {
            "ayanamsha":       AYANAMSHA_NAME,
            "ayanamsha_value": ayanamsha_value,
            "zodiac":          "sidereal",
            "orb":             orb,
        },
        "stars":        stars,
        "conjunctions": sorted(conjunctions, key=lambda x: x["orb"]),
    }



MAJOR_ASPECTS = (
    {"name": "conjunction", "angle": 0.0, "orb": 10.0},
    {"name": "opposition",  "angle": 180.0, "orb": 8.0},
    {"name": "trine",       "angle": 120.0, "orb": 6.0},
    {"name": "square",      "angle": 90.0, "orb": 6.0},
    {"name": "sextile",     "angle": 60.0, "orb": 4.0},
)

MINOR_ASPECT_ORB = 2.0
MINOR_ASPECTS = tuple(
    {"name": name, "angle": angle, "orb": MINOR_ASPECT_ORB}
    for name, angle in (
        ("semisextile", 30.0),
        ("semisquare", 45.0),
        ("quintile", 72.0),
        ("sesquiquadrate", 135.0),
        ("biquintile", 144.0),
        ("quincunx", 150.0),
    )
)

DECLINATION_ORB = 1.0  # degrees, for parallels and contraparallels

# Stars shown on the cosmogram, by their designation in ephe/sefstars.txt: the brightest
# ones and those near the ecliptic or long used in astrology.
COSMOGRAM_STARS = {
    "Achernar": "alEri",
    "Acrab": "be-1Sco",
    "Aldebaran": "alTau",
    "Algenib": "gaPeg",
    "Algol": "bePer",
    "Algorab": "deCrv",
    "Alkaid": "etUMa",
    "Altair": "alAql",
    "Antares": "alSco",
    "Arcturus": "alBoo",
    "Beehive": "M44",  # an open star cluster, also called Praesepe
    "Betelgeuse": "alOri",
    "Canopus": "alCar",
    "Capella": "alAur",
    "Castor": "alGem",
    "Dabih": "beCap",
    "Deneb": "alCyg",
    "Deneb Algedi": "deCap",
    "Denebola": "beLeo",
    "Fomalhaut": "alPsA",
    "Hamal": "alAri",
    "Markab": "alPeg",
    "Mirach": "beAnd",
    "Nunki": "siSgr",
    "Pleiades": "etTau",  # the cluster stands at Alcyone, its brightest star
    "Pollux": "beGem",
    "Procyon": "alCMi",
    "Regulus": "alLeo",
    "Rigel": "beOri",
    "Sargas": "thSco",
    "Scheat": "bePeg",
    "Shaula": "laSco",
    "Sirius": "alCMa",
    "Spica": "alVir",
    "Vega": "alLyr",
    "Vindemiatrix": "epVir",
    "Zubenelgenubi": "al-2Lib",
    "Zubeneshamali": "beLib",
}
# The other stars with well-known names in the twelve constellations of the zodiac and in Ophiuchus, which
# the ecliptic crosses too. The page shows them only when they are chosen, and `risings.py` leaves them out.
MORE_STARS = {
    # Aries
    "Sheratan": "beAri",
    "Bharani": "41Ari",
    "Mesarthim": "gaAri",
    "Botein": "deAri",
    # Taurus
    "Elnath": "beTau",
    "Tianguan": "zeTau",
    "Chamukuy": "th-2Tau",
    "Ain": "epTau",
    "Prima Hyadum": "gaTau",
    "Secunda Hyadum": "de-1Tau",
    # Gemini
    "Alhena": "gaGem",
    "Tejat": "muGem",
    "Mebsuta": "epGem",
    "Propus": "etGem",
    "Alzirr": "xiGem",
    "Wasat": "deGem",
    "Mekbuda": "zeGem",
    # Cancer
    "Tarf": "beCnc",
    "Asellus Australis": "deCnc",
    "Acubens": "alCnc",
    "Asellus Borealis": "gaCnc",
    "Tegmine": "zeCnc",
    # Leo
    "Algieba": "ga-1Leo",
    "Zosma": "deLeo",
    "Ras Elased Australis": "epLeo",
    "Chertan": "thLeo",
    "Adhafera": "zeLeo",
    "Subra": "omiLeo",
    "Rasalas": "muLeo",
    "Alterf": "laLeo",
    # Virgo
    "Porrima": "gaVir",
    "Heze": "zeVir",
    "Minelauva": "deVir",
    "Zavijava": "beVir",
    "Zaniah": "etVir",
    "Syrma": "ioVir",
    "Kang": "kaVir",
    "Khambalia": "laVir",
    # Libra
    "Brachium": "siLib",
    "Zubenelhakrabi": "gaLib",
    # Scorpius
    "Dschubba": "deSco",
    "Larawag": "epSco",
    "Girtab": "kaSco",
    "Lesath": "upSco",
    "Paikauhale": "taSco",
    "Alniyat": "siSco",
    "Fang": "piSco",
    "Xamidimura": "mu-1Sco",
    "Pipirima": "mu-2Sco",
    "Iklil": "rhSco",
    "Jabbah": "nuSco",
    # Ophiuchus
    "Rasalhague": "alOph",
    "Sabik": "etOph",
    "Yed Prior": "deOph",
    "Cebalrai": "beOph",
    "Yed Posterior": "epOph",
    "Marfik": "laOph",
    # Sagittarius
    "Kaus Australis": "epSgr",
    "Ascella": "zeSgr",
    "Kaus Media": "deSgr",
    "Kaus Borealis": "laSgr",
    "Albaldah": "piSgr",
    "Alnasl": "ga-2Sgr",
    "Polis": "muSgr",
    "Rukbat": "alSgr",
    "Arkab Prior": "be-1Sgr",
    "Arkab Posterior": "be-2Sgr",
    "Terebellum": "omeSgr",
    "Ainalrami": "nu-1Sgr",
    # Capricornus
    "Algedi": "al-2Cap",
    "Nashira": "gaCap",
    "Alshat": "nuCap",
    # Aquarius
    "Sadalsuud": "beAqr",
    "Sadalmelik": "alAqr",
    "Skat": "deAqr",
    "Albali": "epAqr",
    "Sadachbia": "gaAqr",
    "Ancha": "thAqr",
    "Situla": "kaAqr",
    # Pisces
    "Alpherg": "etPsc",
    "Alrescha": "alPsc",
    "Torcular": "omiPsc",
    "Fumalsamakah": "bePsc",
    "Revati": "zePsc",
}
STAR_ORB = 2.0  # the same as in _get_fixed_stars

SUPPORTED_HOUSE_SYSTEMS = {"P", "W", "A", "K", "R", "C"}
SUPPORTED_ZODIACS = {"sidereal", "tropical"}


def _house_number(longitude: float, cusps: list) -> int:
    """Return the house containing a longitude, using Swiss Ephemeris cusp order."""
    if len(cusps) != 12:
        raise ValueError("Exactly 12 house cusps are required.")

    normalized = [float(cusp) % 360.0 for cusp in cusps]
    arcs = [
        (normalized[(index + 1) % 12] - cusp) % 360.0
        for index, cusp in enumerate(normalized)
    ]
    if any(arc <= 1e-10 for arc in arcs) or not math.isclose(
        sum(arcs), 360.0, rel_tol=0.0, abs_tol=1e-6
    ):
        raise ValueError("House cusps are not in valid cyclic zodiac order.")

    longitude %= 360.0
    for index, cusp in enumerate(normalized):
        offset = (longitude - cusp) % 360.0
        if offset < arcs[index]:
            return index + 1

    # Valid cyclic cusps cover the full circle; this is a defensive guard.
    raise ValueError("Unable to assign longitude to a house.")


def _get_aspects(planet_data: list, definitions: tuple) -> list:
    aspects = []
    for index, first in enumerate(planet_data):
        for second in planet_data[index + 1:]:
            separation = _angular_diff(first["longitude"], second["longitude"])
            for aspect in definitions:
                orb = abs(separation - aspect["angle"])
                if orb <= aspect["orb"]:
                    aspects.append({
                        "planet1": first["name"],
                        "planet2": second["name"],
                        "type": aspect["name"],
                        "angle": aspect["angle"],
                        "separation": round(separation, 4),
                        "orb": round(orb, 4),
                    })
    return _sorted_aspects(aspects)


def _get_major_aspects(planet_data: list) -> list:
    return _get_aspects(planet_data, MAJOR_ASPECTS)


def _get_minor_aspects(planet_data: list) -> list:
    return _get_aspects(planet_data, MINOR_ASPECTS)


def _get_declination_aspects(planet_data: list) -> list:
    """Parallels: two bodies equally far from the celestial equator on the same side of it.
    Contraparallels: the same on opposite sides."""
    aspects = []
    for index, first in enumerate(planet_data):
        for second in planet_data[index + 1:]:
            one, other = first["declination"], second["declination"]
            orb = round(abs(abs(one) - abs(other)), 4)
            if orb <= DECLINATION_ORB:
                aspects.append({
                    "planet1": first["name"],
                    "planet2": second["name"],
                    "type": "parallel" if (one < 0) == (other < 0) else "contraparallel",
                    "declination1": one,
                    "declination2": other,
                    "orb": orb,
                })
    return _sorted_aspects(aspects)


def _sorted_aspects(aspects: list) -> list:
    return sorted(aspects, key=lambda item: (item["orb"], item["planet1"], item["planet2"]))


def _get_point_conjunctions(planets: list, angles: dict) -> list:
    """Conjunctions with the chart angles and the South Node, which take part in no other aspects."""
    orb = next(aspect["orb"] for aspect in MAJOR_ASPECTS if aspect["name"] == "conjunction")
    south_node = next(p for p in planets if p["name"] == "SNode")
    pairs = [(body, south_node) for body in planets if body["name"] not in ("NNode", "SNode")]
    pairs += [
        (body, {"name": name.upper(), "longitude": longitude})
        for body in planets for name, longitude in angles.items()
    ]
    conjunctions = []
    for body, target in pairs:
        separation = round(_angular_diff(body["longitude"], target["longitude"]), 4)
        if separation <= orb:
            conjunctions.append({
                "planet1": body["name"],
                "planet2": target["name"],
                "type": "conjunction",
                "angle": 0.0,
                "separation": separation,
                "orb": separation,
            })
    return conjunctions


def _use_ephemeris() -> None:
    """Point Swiss Ephemeris at its data; to be called before every calculation.

    The path is kept per thread, and the server answers from worker threads. The folder has the star
    catalogue and the planet files for the years before 1 AD, where the built-in ephemeris is less
    exact and ends in 3000 BC. From 1 AD on there are no files, so the built-in one is used.
    """
    swe.set_ephe_path(EPHE_PATH)


def _get_cosmogram_stars(jd: float, flag: int) -> list:
    stars = []
    for name, designation in {**COSMOGRAM_STARS, **MORE_STARS}.items():
        values = swe.fixstar2_ut("," + designation, jd, flag)[0]
        longitude = round(values[0] % 360.0, 6)
        stars.append({
            "name": name,
            "longitude": longitude,
            "latitude": round(values[1], 6),
            "magnitude": round(swe.fixstar2_mag("," + designation)[0], 2),
            "zodiac_sign": _zodiac_sign(longitude),
        })
    return stars


def _get_star_conjunctions(stars: list, planets: list, angles: dict) -> list:
    """Conjunctions in longitude of the stars with planets, nodes and chart angles."""
    bodies = [(p["name"], p["longitude"]) for p in planets]
    bodies += [(name.upper(), longitude) for name, longitude in angles.items()]
    conjunctions = []
    for star in stars:
        for name, longitude in bodies:
            orb = round(_angular_diff(star["longitude"], longitude), 4)
            if orb <= STAR_ORB:
                conjunctions.append({"star": star["name"], "body": name, "orb": orb})
    return sorted(conjunctions, key=lambda item: (item["orb"], item["star"], item["body"]))


# For the search in moment_when_moved: the greatest daily motion of a body in degrees, a little
# rounded up, and the shortest step in days, small next to the time the body stands still.
BODY_MOTION = {
    "Sun": (1.05, 0.25), "Moon": (15.6, 0.02), "Mercury": (2.3, 0.25), "Venus": (1.3, 0.5),
    "Mars": (0.85, 0.5), "Jupiter": (0.26, 1.0), "Saturn": (0.15, 1.0), "Uranus": (0.08, 1.0),
    "Neptune": (0.05, 1.0), "Pluto": (0.06, 1.0), "NNode": (0.06, 1.0),
}
SIDEREAL_DAY = 0.99726957  # days; after it the same degrees rise and culminate
FIRST_MOMENT = Moment.parse("-004000-12-01T00:00:00+00:00")  # 3 January 4000 BC in the Julian calendar
LAST_MOMENT = Moment.parse("2999-12-29T00:00:00+00:00")
OUT_OF_CALENDAR = "The calendar of this page covers the years from 4000 BC to 2999 AD."
MAX_TURN = 1080.0
MAX_ECLIPSE_SPAN = timedelta(days=370)


def moment_when_moved(
    dt: Union[datetime, Moment], body: str, turn: float, zodiac: str = "sidereal", keep_horizon: bool = False,
) -> Moment:
    """Return the moment when a body stands `turn` degrees of longitude away from its place at `dt`.

    Forward through the zodiac is forward in time (for the nodes, backward). A retrograde
    planet first moves along its present path; where that path turns round, the search goes on
    in the usual direction, so a retrograde loop that the body cannot follow is passed over.

    With `keep_horizon` the result is a whole number of sidereal days away, so that the
    Ascendant and houses stay, and the body is within half a day's motion of the asked place.
    The result is always a whole number of minutes away from `dt`.
    """
    body = "NNode" if body == "SNode" else body
    if body not in PLANETS:
        raise ValueError("Unknown body.")
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")
    if not math.isfinite(turn) or abs(turn) > MAX_TURN:
        raise ValueError("The body cannot be moved that far at once.")
    _use_ephemeris()
    dt = Moment.of(dt)
    first = (FIRST_MOMENT - dt) / timedelta(days=1)
    last = (LAST_MOMENT - dt) / timedelta(days=1)
    start = dt.julian_day
    flag = SIDEREAL_FLAG if zodiac == "sidereal" else swe.FLG_SWIEPH | swe.FLG_SPEED
    fastest, shortest_step = BODY_MOTION[body]
    usual = -1 if body == "NNode" else 1
    wanted = 1 if turn >= 0 else -1
    goal = abs(turn)

    def place(days):
        values, _ = swe.calc_ut(start + days, PLANETS[body], flag)
        return values[0], values[3]

    def search(direction, only_unusual):
        """Days to the first moment the goal is reached; None if the unusual motion ends before."""
        days, passed = 0.0, 0.0
        longitude, _ = place(0.0)
        while passed < goal:
            # The body cannot pass the goal within a step, unless it is the shortest one.
            step = min(max((goal - passed) / fastest, shortest_step), 90.0 / fastest)
            next_days = days + direction * step
            if not first <= next_days <= last:
                raise ValueError(OUT_OF_CALENDAR)
            next_longitude, speed = place(next_days)
            next_passed = passed + wanted * ((next_longitude - longitude + 180.0) % 360.0 - 180.0)
            if next_passed >= goal:
                near, far = days, next_days
                while abs(far - near) > 1e-5:
                    middle = (near + far) / 2
                    moved = wanted * ((place(middle)[0] - longitude + 180.0) % 360.0 - 180.0)
                    if passed + moved < goal:
                        near = middle
                    else:
                        far = middle
                return far
            if only_unusual and speed * usual >= 0:
                return None
            days, passed, longitude = next_days, next_passed, next_longitude
        return days

    days = None
    if place(0.0)[1] * usual < 0:
        days = search(-wanted * usual, only_unusual=True)
    if days is None:
        days = search(wanted * usual, only_unusual=False)
    if keep_horizon:
        days = round(days / SIDEREAL_DAY) * SIDEREAL_DAY
    return dt + timedelta(minutes=round(days * 1440))


ECLIPSE_NAMES = (
    # Hybrid comes first: its bit stands for "annular here, total there".
    (swe.ECL_ANNULAR_TOTAL, "hybrid"), (swe.ECL_TOTAL, "total"), (swe.ECL_ANNULAR, "annular"),
    (swe.ECL_PARTIAL, "partial"), (swe.ECL_PENUMBRAL, "penumbral"),
)


def _eclipse_name(flags: int) -> str:
    return next(name for bit, name in ECLIPSE_NAMES if flags & bit)


def _find_eclipse(jd: float, body: str, backwards: bool = False) -> tuple:
    """The nearest eclipse of the Sun or Moon anywhere on Earth: its type and the moment it is greatest."""
    search = swe.sol_eclipse_when_glob if body == "Sun" else swe.lun_eclipse_when
    flags, times = search(jd, swe.FLG_SWIEPH, 0, backwards)
    return _eclipse_name(flags), times[0]


def find_eclipse(dt: Union[datetime, Moment], backwards: bool = False) -> dict:
    """The next or previous eclipse of either kind, as seen from the whole Earth, to the nearest minute."""
    _use_ephemeris()
    dt = Moment.of(dt)
    jd = dt.julian_day
    # A couple of minutes on, so that the eclipse found last time is not found again.
    start = jd + (-0.002 if backwards else 0.002)
    found = [(*_find_eclipse(start, body, backwards), body) for body in ("Sun", "Moon")]
    name, greatest, body = min(found, key=lambda item: abs(item[1] - jd))
    days = greatest - jd
    if not (FIRST_MOMENT - dt) / timedelta(days=1) <= days <= (LAST_MOMENT - dt) / timedelta(days=1):
        raise ValueError(OUT_OF_CALENDAR)
    return {"body": body, "type": name, "greatest_utc": Moment.nearest_minute(greatest).isoformat()}


def list_eclipses(start: Union[datetime, Moment], end: Union[datetime, Moment]) -> list:
    """All eclipses, as seen from the whole Earth, that are greatest from `start` until before `end`."""
    start, end = max(Moment.of(start), FIRST_MOMENT), min(Moment.of(end), LAST_MOMENT)
    if end - start > MAX_ECLIPSE_SPAN:
        raise ValueError("Ask for the eclipses of no more than about a year at once.")
    _use_ephemeris()
    eclipses = []
    for body in ("Sun", "Moon"):
        jd = start.julian_day - 0.002  # the search may leave out an eclipse at its very start
        while True:
            name, greatest = _find_eclipse(jd, body)
            moment = Moment.nearest_minute(greatest)
            if moment >= end:
                break
            if moment >= start:
                eclipses.append((moment, {"body": body, "type": name, "greatest_utc": moment.isoformat()}))
            jd = greatest + 10.0  # the next one is at least a lunar month away
    return [eclipse for _, eclipse in sorted(eclipses, key=lambda item: item[0])]


def _get_eclipse(jd: float) -> Optional[dict]:
    """The eclipse going on at this moment anywhere on Earth, or None.

    `type` is what the eclipse becomes at its greatest, `now` what it is at this moment.
    `cover` is the disc that hides the Sun (the Moon) or falls on the Moon (the Earth's umbra), in
    radii of the eclipsed disc, with north up and east on the left; None while there is only penumbra.
    The Sun is given as seen from the place on Earth where most of it is covered.
    """
    sun = swe.calc_ut(jd, swe.SUN, swe.FLG_SWIEPH)[0]
    moon = swe.calc_ut(jd, swe.MOON, swe.FLG_SWIEPH)[0]
    ahead = (moon[0] - sun[0] + 90.0) % 360.0 - 90.0  # -90 to 270: 0 new, 180 full
    body = "Sun" if ahead < 90.0 else "Moon"
    ahead -= 0.0 if body == "Sun" else 180.0
    if abs(ahead) > 3.0 or abs(moon[1]) > 2.0:
        return None

    apart = math.hypot(ahead, moon[1])
    if body == "Sun":
        flags, _, how = swe.sol_eclipse_where(jd, swe.FLG_SWIEPH)
        if not flags or how[0] <= 0:
            return None
        now, magnitude, penumbra = _eclipse_name(flags), how[0], None
        radius = how[1]
        # In a central eclipse the discs share one centre at the best place.
        distance = 0.0 if now in ("total", "annular", "hybrid") else 1.0 + radius - 2.0 * magnitude
        x, y = -ahead, -moon[1]
    else:
        # The returned flags depend on the place, the magnitudes do not.
        _, how = swe.lun_eclipse_how(jd, (0.0, 0.0, 0.0), swe.FLG_SWIEPH)
        magnitude, penumbra = how[0], how[1]
        if penumbra <= 0:
            return None
        now = "total" if magnitude >= 1 else "partial" if magnitude > 0 else "penumbral"
        moon_radius = math.degrees(math.asin(1737.4 / (moon[2] * 149597870.7)))
        distance = apart / moon_radius
        radius = 2.0 * magnitude - 1.0 + distance
        x, y = ahead, moon[1]

    name, greatest = _find_eclipse(jd - 0.5, body)
    scale = distance / apart if apart else 0.0
    return {
        "body": body,
        "type": name,
        "now": now,
        "greatest_utc": Moment.nearest_minute(greatest).isoformat(),
        "magnitude": round(magnitude, 4),
        "penumbral_magnitude": None if penumbra is None else round(penumbra, 4),
        "cover": None if now == "penumbral" else {
            "x": round(x * scale, 4), "y": round(y * scale, 4), "radius": round(radius, 4),
        },
    }


# Where the Sun stands on the tropical ecliptic at the solstices and equinoxes. They are named
# by month, because the seasons are opposite in the two hemispheres.
SEASON_POINTS = (
    ("March equinox", 0.0), ("June solstice", 90.0),
    ("September equinox", 180.0), ("December solstice", 270.0),
)


def find_season(dt: Union[datetime, Moment], backwards: bool = False) -> dict:
    """The next or previous solstice or equinox, to the nearest minute."""
    _use_ephemeris()
    dt = Moment.of(dt)
    jd = dt.julian_day
    # A couple of minutes on, so that the one found last time is not found again.
    # They are at most 94 days apart, so the previous one is always among those of the last 100 days.
    start = jd - 100.0 if backwards else jd + 0.002
    found = [(swe.solcross_ut(degree, start, swe.FLG_SWIEPH), name) for name, degree in SEASON_POINTS]
    exact, name = max(item for item in found if item[0] < jd - 0.002) if backwards else min(found)
    days = exact - jd
    if not (FIRST_MOMENT - dt) / timedelta(days=1) <= days <= (LAST_MOMENT - dt) / timedelta(days=1):
        raise ValueError(OUT_OF_CALENDAR)
    return {"name": name, "exact_utc": Moment.nearest_minute(exact).isoformat()}


def _get_season_points(jd: float, sidereal: bool) -> list:
    """The places of the solstices and equinoxes in the zodiac, and when the Sun is there, nearest to `jd`."""
    sun = swe.calc_ut(jd, swe.SUN, swe.FLG_SWIEPH)[0][0]
    # With nutation, as in the sidereal longitudes of the planets.
    shift = swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1] if sidereal else 0.0
    points = []
    for name, degree in SEASON_POINTS:
        # The Sun is never more than a few days away from its mean motion.
        about = jd + ((degree - sun + 180.0) % 360.0 - 180.0) / 360.0 * 365.2422
        exact = swe.solcross_ut(degree, about - 10.0, swe.FLG_SWIEPH)
        points.append({
            "name": name,
            "longitude": round((degree - shift) % 360.0, 6),
            "exact_utc": Moment.nearest_minute(exact).isoformat(),
        })
    return points


# The White Moon, or Selena, of astrologers: a second moon of the Earth that does not exist, on a perfect circle.
# Mean longitude of date at J2000 and its motion in a Julian century, from seorbel.txt of Swiss Ephemeris.
SELENA = (242.2205555, 5143.5418158)


def _get_points(jd: float, flag: int, asc: float, vertex: float, geopos: tuple) -> list:
    """Points used by astrologers that are calculated, with no body in the sky at them.

    Those with `needs_place` are counted from the horizon, so without a time and place they mean nothing.
    Black Moon Lilith is the apogee of the Moon's orbit: `Lilith` of its mean orbit, `TrueLilith`
    of the orbit that the Moon would follow if nothing but the Earth pulled at it from this moment on.
    """
    points = []

    def add(name, longitude, speed=None, **more):
        longitude = round(longitude % 360.0, 6) % 360.0
        points.append({
            "name": name, "longitude": longitude, "zodiac_sign": _zodiac_sign(longitude),
            "speed_deg_per_day": None if speed is None else round(speed, 8),
            "needs_place": speed is None, **more,
        })

    for name, point_id in (("Lilith", swe.MEAN_APOG), ("TrueLilith", swe.OSCU_APOG)):
        values = swe.calc_ut(jd, point_id, flag)[0]
        add(name, values[0], values[3])

    epoch, motion = SELENA
    centuries = (jd + swe.deltat_ex(jd, swe.FLG_SWIEPH) - 2451545.0) / 36525.0
    nutation = swe.calc_ut(jd, swe.ECL_NUT, 0)[0][2]
    shift = swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1] if flag & swe.FLG_SIDEREAL else 0.0
    add("Selena", epoch + motion * centuries + nutation - shift, motion / 36525.0)

    sun, moon = (swe.calc_ut(jd, body, flag)[0][0] for body in (swe.SUN, swe.MOON))
    place = swe.calc_ut(jd, swe.SUN, swe.FLG_SWIEPH)[0][:3]
    # The true height of the Sun's centre, without refraction.
    by_day = swe.azalt(jd, swe.ECL2HOR, geopos, 0.0, 0.0, place)[1] >= 0
    ahead = moon - sun if by_day else sun - moon
    add("Fortune", asc + ahead, by_day=by_day)
    add("Spirit", asc - ahead, by_day=by_day)
    add("Vertex", vertex)
    return points


def get_cosmogram_snapshot(
    dt: Union[datetime, Moment],
    observer_lat: float,
    observer_lon: float,
    house_system: str = "P",
    zodiac: str = "sidereal",
) -> dict:
    """Return a cosmogram snapshot, separate from the live-sky endpoint."""
    dt = Moment.of(dt)
    if (
        not math.isfinite(observer_lat)
        or not math.isfinite(observer_lon)
        or not -90 <= observer_lat <= 90
        or not -180 <= observer_lon <= 180
    ):
        raise ValueError("Latitude/longitude out of range.")
    house_system = house_system.upper()
    if house_system not in SUPPORTED_HOUSE_SYSTEMS:
        raise ValueError(
            "Unsupported house system. Choose one of: P, W, A, K, R, C."
        )
    if zodiac not in SUPPORTED_ZODIACS:
        raise ValueError("Unsupported zodiac. Choose sidereal or tropical.")
    sidereal = zodiac == "sidereal"
    planet_flag = SIDEREAL_FLAG if sidereal else swe.FLG_SWIEPH | swe.FLG_SPEED
    house_flag = swe.FLG_SIDEREAL if sidereal else 0

    _use_ephemeris()
    jd = dt.julian_day
    planets = []
    exact_longitudes = []
    for name, planet_id in PLANETS.items():
        values, _ = swe.calc_ut(jd, planet_id, planet_flag)
        lon, lat, distance, speed = values[:4]
        exact_longitudes.append(float(lon) % 360.0)
        # Counted from the equator of the date, whatever the zodiac.
        declination = swe.calc_ut(jd, planet_id, swe.FLG_SWIEPH | swe.FLG_EQUATORIAL)[0][1]
        planets.append({
            "name": name,
            "longitude": round(lon % 360.0, 6),
            "latitude": round(lat, 6),
            "declination": round(declination, 6),
            "distance_au": round(distance, 8),
            "speed_deg_per_day": round(speed, 8),
            "zodiac_sign": _zodiac_sign(lon % 360.0),
            "retrograde": speed < 0,
        })

    node = next((p for p in planets if p["name"] == "NNode"), None)
    if node:
        exact_longitudes.append((exact_longitudes[list(PLANETS).index("NNode")] + 180.0) % 360.0)
        planets.append({
            **node,
            "name": "SNode",
            "longitude": round((node["longitude"] + 180.0) % 360.0, 6),
            "declination": -node["declination"],
            "zodiac_sign": _zodiac_sign((node["longitude"] + 180.0) % 360.0),
        })

    try:
        cusps, ascmc = swe.houses_ex(
            jd, observer_lat, observer_lon, house_system.encode("ascii"),
            house_flag,
        )
    except Exception as exc:
        if house_system in ("P", "K") and abs(observer_lat) > 66:
            raise ValueError(
                "This house system does not work near the poles. Choose Whole Sign and calculate again."
            ) from exc
        raise ValueError(
            f"House system {house_system!r} cannot be calculated at this location/time: {exc}"
        ) from exc

    houses = [
        {"number": index + 1, "cusp": round(cusp % 360.0, 6)}
        for index, cusp in enumerate(cusps)
    ]

    # Assign against the unrounded Swiss Ephemeris cusps. Exact cusp
    # positions belong to the house that starts at that cusp.
    raw_cusps = [float(cusp) % 360.0 for cusp in cusps]
    for body, exact_longitude in zip(planets, exact_longitudes):
        body["house"] = _house_number(exact_longitude, raw_cusps)

    asc = round(ascmc[0] % 360.0, 6)
    mc = round(ascmc[1] % 360.0, 6)
    angles = {
        "asc": asc, "dsc": round((asc + 180.0) % 360.0, 6),
        "mc": mc, "ic": round((mc + 180.0) % 360.0, 6),
    }

    points = _get_points(jd, planet_flag, ascmc[0], ascmc[3], (observer_lon, observer_lat, 0.0))
    for point in points:
        point["house"] = _house_number(point["longitude"], raw_cusps)

    # The South Node mirrors the North Node, so it takes part only in conjunctions.
    aspect_bodies = [p for p in planets if p["name"] != "SNode"]
    stars = _get_cosmogram_stars(jd, planet_flag)

    return {
        "timestamp_utc": dt.isoformat(),
        "julian_day": round(jd, 8),
        "observer": {"lat": observer_lat, "lon": observer_lon},
        "meta": {
            "zodiac": zodiac,
            "ayanamsha": AYANAMSHA_NAME if sidereal else None,
            "ayanamsha_value": round(swe.get_ayanamsa_ut(jd), 6) if sidereal else None,
            "house_system": house_system,
            "coordinate_frame": "geocentric",
            "aspect_set": "major",
            "minor_aspect_orb": MINOR_ASPECT_ORB,
            "declination_orb": DECLINATION_ORB,
            "star_orb": STAR_ORB,
        },
        "planets": planets,
        "points": points,
        "angles": angles,
        "houses": houses,
        "aspects": _sorted_aspects(
            _get_major_aspects(aspect_bodies) + _get_point_conjunctions(planets, angles)
        ),
        "minor_aspects": _get_minor_aspects(aspect_bodies),
        "declination_aspects": _get_declination_aspects(aspect_bodies),
        "stars": stars,
        "star_conjunctions": _get_star_conjunctions(stars, planets, angles),
        "eclipse": _get_eclipse(jd),
        "season_points": _get_season_points(jd, sidereal),
    }

def get_star_field_data(jd, lat, lon):
    try:
        from star_field import get_star_field
        return get_star_field(jd, lat, lon, mag_limit=5.5)
    except Exception as e:
        print(f"[star_field] error: {e}")
        return []

def get_sky_snapshot(
    dt: Optional[datetime] = None,
    observer_lat: float = 54.35,
    observer_lon: float = 18.65,
) -> dict:
    if dt is None:
        dt = datetime.now(timezone.utc)

    jd = swe.julday(
        dt.year, dt.month, dt.day,
        dt.hour + dt.minute / 60.0 + dt.second / 3600.0,
    )

    geopos = [observer_lon, observer_lat, 0.0]

    sun_ecl = swe.calc_ut(jd, swe.SUN, SIDEREAL_FLAG)
    sun_lon = sun_ecl[0][0]

    planets = []
    for name, planet_id in PLANETS.items():
        ecl = swe.calc_ut(jd, planet_id, SIDEREAL_FLAG)
        lon   = ecl[0][0]
        lat   = ecl[0][1]
        dist  = ecl[0][2]
        speed = ecl[0][3]

        # Horizontal coordinates use the tropical ecliptic of date.
        # Keep sidereal longitude for the cosmogram, but never feed it to ECL2HOR.
        tropical, _ = swe.calc_ut(jd, planet_id, swe.FLG_SWIEPH | swe.FLG_SPEED)
        xaz = swe.azalt(jd, swe.ECL2HOR, geopos, 1013.25, 15.0,
                        [tropical[0], tropical[1], tropical[2]])
        azimuth  = round(xaz[0], 2)
        altitude = round(xaz[1], 2)
        above_horizon = altitude > 0

        delta      = (lon - sun_lon + 360.0) % 360.0
        elongation = round(delta if delta <= 180.0 else 360.0 - delta, 2)
        eastern    = delta <= 180.0

        if name in ("Sun", "NNode"):
            visible = above_horizon
        else:
            visible = above_horizon and elongation > 10.0

        entry = {
            "name":                name,
            "longitude":           round(lon, 4),
            "latitude":            round(lat, 4),
            "distance_au":         round(dist, 6),
            "speed_deg_per_day":   round(speed, 6),
            "zodiac_sign":         _zodiac_sign(lon),
            "retrograde":          speed < 0,
            "altitude":            altitude,
            "azimuth":             azimuth,
            "above_horizon":       above_horizon,
            "elongation_from_sun": elongation,
            "visible":             visible,
        }

        if name in INNER_PLANETS:
            entry["morning_star"] = not eastern
            entry["evening_star"] = eastern

        if name == "Moon":
            pheno = swe.pheno_ut(jd, planet_id, swe.FLG_SWIEPH)
            entry["illumination_pct"] = round(pheno[1] * 100, 1)

        planets.append(entry)

    nnode = next((p for p in planets if p["name"] == "NNode"), None)
    if nnode:
        slon = (nnode["longitude"] + 180.0) % 360.0
        tropical_slon = (slon + swe.get_ayanamsa_ut(jd)) % 360.0
        sxaz = swe.azalt(jd, swe.ECL2HOR, geopos, 1013.25, 15.0,
                         [tropical_slon, 0.0, 1.0])
        salt = round(sxaz[1], 2)
        planets.append({
            "name":                "SNode",
            "longitude":           round(slon, 4),
            "latitude":            0.0,
            "distance_au":         nnode["distance_au"],
            "speed_deg_per_day":   nnode["speed_deg_per_day"],
            "zodiac_sign":         _zodiac_sign(slon),
            "retrograde":          nnode["retrograde"],
            "altitude":            salt,
            "azimuth":             round(sxaz[0], 2),
            "above_horizon":       salt > 0,
            "elongation_from_sun": 0.0,
            "visible":             salt > 0,
        })

    try:
        # Sidereal Placidus angles, consistent with the planet longitudes above.
        cusps, ascmc = swe.houses_ex(
            jd, observer_lat, observer_lon, b"P", swe.FLG_SIDEREAL
        )
        asc = round(ascmc[0] % 360, 3)
        mc  = round(ascmc[1] % 360, 3)
    except Exception as exc:
        raise RuntimeError(f"Unable to calculate sidereal Placidus houses: {exc}")

    angles = {"asc": asc, "dsc": round((asc + 180) % 360, 3),
              "mc":  mc,  "ic":  round((mc  + 180) % 360, 3)}

    for key, lon in [("asc", asc), ("dsc", angles["dsc"]),
                     ("mc",  mc),  ("ic",  angles["ic"])]:
        try:
            # Convert the sidereal ecliptic longitude back to tropical-of-date
            # before converting it to the local horizon system.
            tropical_lon = (lon + swe.get_ayanamsa_ut(jd)) % 360.0
            xaz = swe.azalt(jd, swe.ECL2HOR, geopos, 1013.25, 15.0,
                            [tropical_lon, 0.0, 1.0])
            angles[key + "_az"]  = round(xaz[0], 2)
            angles[key + "_alt"] = round(xaz[1], 2)
        except Exception:
            angles[key + "_az"]  = 0.0
            angles[key + "_alt"] = -90.0

    stars_data = _get_fixed_stars(jd, planets)

    return {
        "timestamp_utc": dt.isoformat(),
        "julian_day":    round(jd, 6),
        "observer":      {"lat": observer_lat, "lon": observer_lon},
        "meta":          stars_data["meta"],
        "angles":        angles,
        "planets":       planets,
        "stars":         stars_data["stars"],
        "star_field":    get_star_field_data(jd, observer_lat, observer_lon),
        "conjunctions":  stars_data["conjunctions"],
    }
