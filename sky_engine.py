from datetime import datetime, timedelta, timezone
from typing import Optional, Union

import math

from astronomy import eclipses, places, stars
from astronomy.frames import about_x, angles as directions, ayanamsha, centuries, direction, nutation
from astronomy.houses import angles_of_place, horizontal, houses as house_cusps
from astronomy.seasons import sun_after, sun_near
from astronomy.brightness import illuminated
from astronomy.times import terrestrial
from moments import Moment

AYANAMSHA_NAME = "fagan_bradley"
PLANETS = ("Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "NNode")

ZODIAC_SIGNS = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

AU_PER_PARSEC = 206264.806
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
    ayanamsha_value = round(ayanamsha(terrestrial(jd), mean=True), 6)
    found = []
    conjunctions = []

    names = ["Pleiades" if name == "Alcyone" else name for name in FIXED_STARS]
    for name, (star_lon, star_lat, star_dist) in zip(FIXED_STARS, stars.ecliptic(names, jd, AYANAMSHA_NAME).tolist()):
        found.append({
            "name":      name,
            "lon":       round(star_lon, 4),
            "lat":       round(star_lat, 4),
            "dist_pc":   round(star_dist / AU_PER_PARSEC, 4),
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

    return {
        "meta": {
            "ayanamsha":       AYANAMSHA_NAME,
            "ayanamsha_value": ayanamsha_value,
            "zodiac":          "sidereal",
            "orb":             orb,
        },
        "stars":        found,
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

# Stars shown on the cosmogram: the brightest ones and those near the ecliptic or long used in astrology.
# Their places are in data/ephemeris/stars.json, which tools/build_star_data.py makes.
COSMOGRAM_STARS = (
    "Achernar",
    "Acrab",
    "Aldebaran",
    "Algenib",
    "Algol",
    "Algorab",
    "Alkaid",
    "Altair",
    "Antares",
    "Arcturus",
    "Beehive",  # an open star cluster, also called Praesepe
    "Betelgeuse",
    "Canopus",
    "Capella",
    "Castor",
    "Dabih",
    "Deneb",
    "Deneb Algedi",
    "Denebola",
    "Fomalhaut",
    "Hamal",
    "Markab",
    "Mirach",
    "Nunki",
    "Pleiades",  # the cluster stands at Alcyone, its brightest star
    "Pollux",
    "Procyon",
    "Regulus",
    "Rigel",
    "Sargas",
    "Scheat",
    "Shaula",
    "Sirius",
    "Spica",
    "Vega",
    "Vindemiatrix",
    "Zubenelgenubi",
    "Zubeneshamali",
)
# The other stars with well-known names in the twelve constellations of the zodiac and in Ophiuchus, which
# the ecliptic crosses too. The page shows them only when they are chosen, and `risings.py` leaves them out.
MORE_STARS = (
    # Aries
    "Sheratan",
    "Bharani",
    "Mesarthim",
    "Botein",
    # Taurus
    "Elnath",
    "Tianguan",
    "Chamukuy",
    "Ain",
    "Prima Hyadum",
    "Secunda Hyadum",
    # Gemini
    "Alhena",
    "Tejat",
    "Mebsuta",
    "Propus",
    "Alzirr",
    "Wasat",
    "Mekbuda",
    # Cancer
    "Tarf",
    "Asellus Australis",
    "Acubens",
    "Asellus Borealis",
    "Tegmine",
    # Leo
    "Algieba",
    "Zosma",
    "Ras Elased Australis",
    "Chertan",
    "Adhafera",
    "Subra",
    "Rasalas",
    "Alterf",
    # Virgo
    "Porrima",
    "Heze",
    "Minelauva",
    "Zavijava",
    "Zaniah",
    "Syrma",
    "Kang",
    "Khambalia",
    # Libra
    "Brachium",
    "Zubenelhakrabi",
    # Scorpius
    "Dschubba",
    "Larawag",
    "Girtab",
    "Lesath",
    "Paikauhale",
    "Alniyat",
    "Fang",
    "Xamidimura",
    "Pipirima",
    "Iklil",
    "Jabbah",
    # Ophiuchus
    "Rasalhague",
    "Sabik",
    "Yed Prior",
    "Cebalrai",
    "Yed Posterior",
    "Marfik",
    # Sagittarius
    "Kaus Australis",
    "Ascella",
    "Kaus Media",
    "Kaus Borealis",
    "Albaldah",
    "Alnasl",
    "Polis",
    "Rukbat",
    "Arkab Prior",
    "Arkab Posterior",
    "Terebellum",
    "Ainalrami",
    # Capricornus
    "Algedi",
    "Nashira",
    "Alshat",
    # Aquarius
    "Sadalsuud",
    "Sadalmelik",
    "Skat",
    "Albali",
    "Sadachbia",
    "Ancha",
    "Situla",
    # Pisces
    "Alpherg",
    "Alrescha",
    "Torcular",
    "Fumalsamakah",
    "Revati",
)
STAR_ORB = 2.0  # the same as in _get_fixed_stars

SUPPORTED_HOUSE_SYSTEMS = {"P", "W", "A", "K", "R", "C"}
SUPPORTED_ZODIACS = {"sidereal", "tropical"}


def _house_number(longitude: float, cusps: list) -> int:
    """Return the house containing a longitude; cusps in order from the first house."""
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


def _zodiac_name(zodiac: str) -> str:
    """The zodiac of the site as `astronomy` calls it."""
    return AYANAMSHA_NAME if zodiac == "sidereal" else zodiac


def _get_cosmogram_stars(jd: float, zodiac: str) -> list:
    names = (*COSMOGRAM_STARS, *MORE_STARS)
    found = []
    for name, (longitude, latitude, _) in zip(names, stars.ecliptic(names, jd, zodiac).tolist()):
        longitude = round(longitude % 360.0, 6)
        found.append({
            "name": name,
            "longitude": longitude,
            "latitude": round(latitude, 6),
            "magnitude": round(stars.magnitude(name), 2),
            "zodiac_sign": _zodiac_sign(longitude),
        })
    return found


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
    dt = Moment.of(dt)
    first = (FIRST_MOMENT - dt) / timedelta(days=1)
    last = (LAST_MOMENT - dt) / timedelta(days=1)
    start = dt.julian_day
    zodiac = _zodiac_name(zodiac)
    fastest, shortest_step = BODY_MOTION[body]
    usual = -1 if body == "NNode" else 1
    wanted = 1 if turn >= 0 else -1
    goal = abs(turn)

    def place(days):
        return places.ecliptic(body, start + days, zodiac)[0]

    def speed(days):
        return places.speed(body, start + days, zodiac)

    def search(direction, only_unusual):
        """Days to the first moment the goal is reached; None if the unusual motion ends before."""
        days, passed = 0.0, 0.0
        longitude = place(0.0)
        while passed < goal:
            # The body cannot pass the goal within a step, unless it is the shortest one.
            step = min(max((goal - passed) / fastest, shortest_step), 90.0 / fastest)
            next_days = days + direction * step
            if not first <= next_days <= last:
                raise ValueError(OUT_OF_CALENDAR)
            next_longitude = place(next_days)
            next_passed = passed + wanted * ((next_longitude - longitude + 180.0) % 360.0 - 180.0)
            if next_passed >= goal:
                near, far = days, next_days
                while abs(far - near) > 1e-5:
                    middle = (near + far) / 2
                    moved = wanted * ((place(middle) - longitude + 180.0) % 360.0 - 180.0)
                    if passed + moved < goal:
                        near = middle
                    else:
                        far = middle
                return far
            if only_unusual and speed(next_days) * usual >= 0:
                return None
            days, passed, longitude = next_days, next_passed, next_longitude
        return days

    days = None
    if speed(0.0) * usual < 0:
        days = search(-wanted * usual, only_unusual=True)
    if days is None:
        days = search(wanted * usual, only_unusual=False)
    if keep_horizon:
        days = round(days / SIDEREAL_DAY) * SIDEREAL_DAY
    return dt + timedelta(minutes=round(days * 1440))


def find_eclipse(dt: Union[datetime, Moment], backwards: bool = False) -> dict:
    """The next or previous eclipse of either kind, as seen from the whole Earth, to the nearest minute."""
    dt = Moment.of(dt)
    jd = dt.julian_day
    # A couple of minutes on, so that the eclipse found last time is not found again.
    start = jd + (-0.002 if backwards else 0.002)
    found = min((eclipses.next_eclipse(body, start, backwards) for body in ("Sun", "Moon")), key=lambda item: abs(item.greatest - jd))
    greatest = found.greatest
    days = greatest - jd
    if not (FIRST_MOMENT - dt) / timedelta(days=1) <= days <= (LAST_MOMENT - dt) / timedelta(days=1):
        raise ValueError(OUT_OF_CALENDAR)
    return {"body": found.body, "type": found.kind, "greatest_utc": Moment.nearest_minute(greatest).isoformat()}


def list_eclipses(start: Union[datetime, Moment], end: Union[datetime, Moment]) -> list:
    """All eclipses, as seen from the whole Earth, that are greatest from `start` until before `end`."""
    start, end = max(Moment.of(start), FIRST_MOMENT), min(Moment.of(end), LAST_MOMENT)
    if end - start > MAX_ECLIPSE_SPAN:
        raise ValueError("Ask for the eclipses of no more than about a year at once.")
    found = []
    for body in ("Sun", "Moon"):
        jd = start.julian_day - 0.002  # the search may leave out an eclipse at its very start
        while True:
            eclipse = eclipses.next_eclipse(body, jd)
            moment = Moment.nearest_minute(eclipse.greatest)
            if moment >= end:
                break
            if moment >= start:
                found.append((moment, {"body": body, "type": eclipse.kind, "greatest_utc": moment.isoformat()}))
            jd = eclipse.greatest + 10.0  # the next one is at least a lunar month away
    return [eclipse for _, eclipse in sorted(found, key=lambda item: item[0])]


def _get_eclipse(jd: float) -> Optional[dict]:
    """The eclipse going on at this moment anywhere on Earth, or None.

    `type` is what the eclipse becomes at its greatest, `now` what it is at this moment.
    `cover` is the disc that hides the Sun (the Moon) or falls on the Moon (the Earth's umbra), in
    radii of the eclipsed disc, with north up and east on the left; None while there is only penumbra.
    The Sun is given as seen from the place on Earth where most of it is covered.
    """
    sun, moon = places.ecliptic("Sun", jd), places.ecliptic("Moon", jd)
    ahead = (moon[0] - sun[0] + 90.0) % 360.0 - 90.0  # -90 to 270: 0 new, 180 full
    body = "Sun" if ahead < 90.0 else "Moon"
    ahead -= 0.0 if body == "Sun" else 180.0
    if abs(ahead) > 3.0 or abs(moon[1]) > 2.0:
        return None

    going_on = eclipses.solar_now(jd) if body == "Sun" else eclipses.lunar_now(jd)
    if not going_on:
        return None
    apart = math.hypot(ahead, moon[1])
    now, magnitude, penumbra = going_on["kind"], going_on["magnitude"], going_on.get("penumbral_magnitude")
    if body == "Sun":
        radius = going_on["ratio"]
        # In a central eclipse the discs share one centre at the best place.
        distance = 0.0 if now in ("total", "annular") else 1.0 + radius - 2.0 * magnitude
        x, y = -ahead, -moon[1]
    else:
        distance = going_on["distance"]
        radius = 2.0 * magnitude - 1.0 + distance
        x, y = ahead, moon[1]

    whole = eclipses.next_eclipse(body, jd - 0.5)
    scale = distance / apart if apart else 0.0
    return {
        "body": body,
        "type": whole.kind,
        "now": now,
        "greatest_utc": Moment.nearest_minute(whole.greatest).isoformat(),
        "magnitude": round(max(magnitude, 0.0), 4),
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
    dt = Moment.of(dt)
    jd = dt.julian_day
    # A couple of minutes on, so that the one found last time is not found again.
    # They are at most 94 days apart, so the previous one is always among those of the last 100 days.
    start = jd - 100.0 if backwards else jd + 0.002
    found = [(sun_after(degree, start), name) for name, degree in SEASON_POINTS]
    exact, name = max(item for item in found if item[0] < jd - 0.002) if backwards else min(found)
    days = exact - jd
    if not (FIRST_MOMENT - dt) / timedelta(days=1) <= days <= (LAST_MOMENT - dt) / timedelta(days=1):
        raise ValueError(OUT_OF_CALENDAR)
    return {"name": name, "exact_utc": Moment.nearest_minute(exact).isoformat()}


def _get_season_points(jd: float, sidereal: bool) -> list:
    """The places of the solstices and equinoxes in the zodiac, and when the Sun is there, nearest to `jd`."""
    sun = places.ecliptic("Sun", jd)[0]
    # With nutation, as in the sidereal longitudes of the planets.
    shift = ayanamsha(terrestrial(jd)) if sidereal else 0.0
    points = []
    for name, degree in SEASON_POINTS:
        # The Sun is never more than a few days away from its mean motion.
        about = jd + ((degree - sun + 180.0) % 360.0 - 180.0) / 360.0 * 365.2422
        exact = sun_near(degree, about)
        points.append({
            "name": name,
            "longitude": round((degree - shift) % 360.0, 6),
            "exact_utc": Moment.nearest_minute(exact).isoformat(),
        })
    return points


# The White Moon, or Selena, of astrologers: a second moon of the Earth that does not exist, on a perfect circle.
# Mean longitude of date at J2000 and its motion in a Julian century, the convention that all programs share.
# It is a round of just under seven years; nothing in the sky can confirm it.
SELENA = (242.2205555, 5143.5418158)


def _get_points(jd: float, zodiac: str, asc: float, vertex: float, latitude: float, longitude: float) -> list:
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

    for name in places.APSIDES:
        add(name, places.ecliptic(name, jd, zodiac)[0], places.speed(name, jd, zodiac))

    epoch, motion = SELENA
    jd_tt = float(terrestrial(jd))
    shift = 0.0 if zodiac == "tropical" else ayanamsha(jd_tt, zodiac)
    add("Selena", epoch + motion * centuries(jd_tt) + nutation(jd_tt)[0] - shift, motion / 36525.0)

    sun, moon = (places.ecliptic(body, jd, zodiac)[0] for body in ("Sun", "Moon"))
    # The true height of the Sun's centre, without refraction.
    turned = angles_of_place(jd, latitude, longitude)[3]
    by_day = horizontal(*places.equatorial("Sun", jd)[:2], latitude, turned)[1] >= 0
    ahead = moon - sun if by_day else sun - moon
    add("Fortune", asc + ahead, by_day=by_day)
    add("Spirit", asc - ahead, by_day=by_day)
    add("Vertex", vertex)
    return points


def get_chart_planets(jd: float, zodiac: str) -> tuple:
    """The planets and nodes of a chart, without houses, and their longitudes before rounding."""
    frame = _zodiac_name(zodiac)
    planets = []
    exact_longitudes = []
    for name in PLANETS:
        lon, lat, distance = places.ecliptic(name, jd, frame)
        speed = places.speed(name, jd, frame)
        exact_longitudes.append(float(lon) % 360.0)
        # Counted from the equator of the date, whatever the zodiac.
        declination = places.equatorial(name, jd)[1]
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
        exact_longitudes.append((exact_longitudes[PLANETS.index("NNode")] + 180.0) % 360.0)
        planets.append({
            **node,
            "name": "SNode",
            "longitude": round((node["longitude"] + 180.0) % 360.0, 6),
            "declination": -node["declination"],
            "zodiac_sign": _zodiac_sign((node["longitude"] + 180.0) % 360.0),
        })
    return planets, exact_longitudes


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
    frame = _zodiac_name(zodiac)

    jd = dt.julian_day
    planets, exact_longitudes = get_chart_planets(jd, zodiac)

    try:
        cusps, exact_asc, exact_mc, vertex = house_cusps(jd, observer_lat, observer_lon, house_system, frame)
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

    # Assign against the unrounded cusps. Exact cusp
    # positions belong to the house that starts at that cusp.
    raw_cusps = [float(cusp) % 360.0 for cusp in cusps]
    for body, exact_longitude in zip(planets, exact_longitudes):
        body["house"] = _house_number(exact_longitude, raw_cusps)

    asc = round(exact_asc, 6)
    mc = round(exact_mc, 6)
    angles = {
        "asc": asc, "dsc": round((asc + 180.0) % 360.0, 6),
        "mc": mc, "ic": round((mc + 180.0) % 360.0, 6),
    }

    points = _get_points(jd, frame, exact_asc, vertex, observer_lat, observer_lon)
    for point in points:
        point["house"] = _house_number(point["longitude"], raw_cusps)

    # The South Node mirrors the North Node, so it takes part only in conjunctions.
    aspect_bodies = [p for p in planets if p["name"] != "SNode"]
    star_places = _get_cosmogram_stars(jd, frame)

    return {
        "timestamp_utc": dt.isoformat(),
        "julian_day": round(jd, 8),
        "observer": {"lat": observer_lat, "lon": observer_lon},
        "meta": {
            "zodiac": zodiac,
            "ayanamsha": AYANAMSHA_NAME if sidereal else None,
            "ayanamsha_value": round(ayanamsha(terrestrial(jd), mean=True), 6) if sidereal else None,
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
        "stars": star_places,
        "star_conjunctions": _get_star_conjunctions(star_places, planets, angles),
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

def _horizontal(longitude: float, jd: float, latitude: float, turned: float) -> tuple:
    """Azimuth and altitude of a degree of the sidereal ecliptic."""
    jd_tt = float(terrestrial(jd))
    tropical = longitude + ayanamsha(jd_tt, AYANAMSHA_NAME)
    right_ascension, declination, _ = directions(about_x(-nutation(jd_tt)[2]) @ direction(tropical, 0.0))
    return horizontal(float(right_ascension), float(declination), latitude, turned)


def get_sky_snapshot(
    dt: Optional[datetime] = None,
    observer_lat: float = 54.35,
    observer_lon: float = 18.65,
) -> dict:
    if dt is None:
        dt = datetime.now(timezone.utc)

    jd = Moment.of(dt).julian_day
    turned = angles_of_place(jd, observer_lat, observer_lon)[3]

    sun_lon = places.ecliptic("Sun", jd, AYANAMSHA_NAME)[0]

    planets = []
    for name in PLANETS:
        lon, lat, dist = places.ecliptic(name, jd, AYANAMSHA_NAME)
        speed = places.speed(name, jd, AYANAMSHA_NAME)
        xaz = horizontal(*places.equatorial(name, jd)[:2], observer_lat, turned)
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
            entry["illumination_pct"] = round(illuminated(name, jd) * 100, 1)

        planets.append(entry)

    nnode = next((p for p in planets if p["name"] == "NNode"), None)
    if nnode:
        slon = (nnode["longitude"] + 180.0) % 360.0
        sxaz = _horizontal(slon, jd, observer_lat, turned)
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
        _, asc, mc, _ = house_cusps(jd, observer_lat, observer_lon, "P", AYANAMSHA_NAME)
        asc, mc = round(asc, 3), round(mc, 3)
    except Exception as exc:
        raise RuntimeError(f"Unable to calculate sidereal Placidus houses: {exc}")

    angles = {"asc": asc, "dsc": round((asc + 180) % 360, 3),
              "mc":  mc,  "ic":  round((mc  + 180) % 360, 3)}

    for key, lon in [("asc", asc), ("dsc", angles["dsc"]),
                     ("mc",  mc),  ("ic",  angles["ic"])]:
        xaz = _horizontal(lon, jd, observer_lat, turned)
        angles[key + "_az"]  = round(xaz[0], 2)
        angles[key + "_alt"] = round(xaz[1], 2)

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
