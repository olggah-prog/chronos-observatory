"""The horizon of a place: Ascendant, Midheaven, Vertex, houses, and altitudes.

The formulas are those of the textbooks of spherical astronomy; for the houses, of the authors of each system as given, for example, in
R. W. Holden, The Elements of House Division (1977). All directions are geocentric and without refraction.
"""
import math

from . import frames
from .times import sidereal_angle, terrestrial

SYSTEMS = {"P": "Placidus", "K": "Koch", "R": "Regiomontanus", "C": "Campanus", "A": "Equal", "W": "Whole sign"}


def _sin(x):
    return math.sin(math.radians(x))


def _cos(x):
    return math.cos(math.radians(x))


def _tan(x):
    return math.tan(math.radians(x))


def _rising(turned: float, pole: float, tilt: float) -> float:
    """The degree of the ecliptic that rises at a place with this height of the pole, when the sky is turned so far.

    At the pole 0 it is the degree on the hour circle that is six hours east of the meridian.
    """
    pole = min(max(pole, -89.999999), 89.999999)
    return math.degrees(math.atan2(_cos(turned), -(_sin(turned) * _cos(tilt) + _tan(pole) * _sin(tilt)))) % 360.0


def _on_meridian(turned: float, tilt: float) -> float:
    return math.degrees(math.atan2(_sin(turned), _cos(turned) * _cos(tilt))) % 360.0


def _placidus(turned: float, latitude: float, tilt: float, part: float, below: bool) -> float:
    """The degree that has gone `part` of its own way from the horizon to the meridian: from ASC up to MC, or `below` down to IC."""
    right_ascension = turned + (180.0 - 90.0 * part if below else 90.0 * part)
    for _ in range(200):
        longitude = _on_meridian(right_ascension, tilt)
        declination = math.degrees(math.asin(_sin(tilt) * _sin(longitude)))
        # Half of the time above the horizon, or below it, in degrees that the sky turns.
        half_arc = math.degrees(math.acos(min(1.0, max(-1.0, -_tan(latitude) * _tan(declination)))))
        following = turned + (180.0 - (180.0 - half_arc) * part if below else half_arc * part)
        done = abs(following - right_ascension) < 1e-11
        right_ascension = following
        if done:
            break
    return _on_meridian(right_ascension, tilt)


def _quadrant_cusps(system: str, turned: float, latitude: float, tilt: float, asc: float, mc: float) -> list:
    """Cusps 11, 12, 2 and 3."""
    if system == "P":
        return [_placidus(turned, latitude, tilt, *step) for step in ((1 / 3, False), (2 / 3, False), (2 / 3, True), (1 / 3, True))]
    if system == "K":
        # The time that the degree of the MC took from the horizon to the meridian, in three parts, before and after now.
        declination = math.degrees(math.asin(_sin(tilt) * _sin(mc)))
        half_arc = 90.0 + math.degrees(math.asin(_tan(latitude) * _tan(declination)))
        return [_rising(turned + half_arc * part, latitude, tilt) for part in (-2 / 3, -1 / 3, 1 / 3, 2 / 3)]
    cusps = []
    for part in (30.0, 60.0, 120.0, 150.0):
        if system == "R":
            along, pole = part, math.degrees(math.atan(_tan(latitude) * _sin(part)))
        else:
            # Campanus divides the prime vertical; from there the circle through the north and south points goes on to the equator.
            along = math.degrees(math.atan2(_sin(part) * _cos(latitude), _cos(part)))
            pole = math.degrees(math.asin(_sin(latitude) * _sin(part)))
        cusps.append(_rising(turned + along - 90.0, pole, tilt))
    return cusps


def _ascendant(turned: float, latitude: float, tilt: float, mc: float) -> float:
    asc = _rising(turned, latitude, tilt)
    # Beyond the polar circles it can be the setting degree that is east of the upper MC; the Ascendant follows the MC.
    return (asc + 180.0) % 360.0 if (asc - mc) % 360.0 > 180.0 else asc


def ascendant_of(mc: float, latitude: float, tilt: float) -> float:
    """The tropical Ascendant of a place when this tropical degree is on its Midheaven."""
    turned = math.degrees(math.atan2(_sin(mc) * _cos(tilt), _cos(mc)))
    return _ascendant(turned, latitude, tilt, mc)


def angles_of_place(jd: float, latitude: float, longitude: float) -> tuple:
    """Tropical Ascendant, Midheaven and Vertex, how far the sky is turned over the place, and the true obliquity."""
    nutation = frames.nutation(float(terrestrial(jd)))
    tilt = nutation[2]
    turned = (float(sidereal_angle(jd, nutation)) + longitude) % 360.0
    mc = _on_meridian(turned, tilt)
    asc = _ascendant(turned, latitude, tilt, mc)
    colatitude = 90.0 - latitude if latitude >= 0 else -90.0 - latitude
    vertex = _rising(turned + 180.0, colatitude, tilt)
    # The ecliptic crosses the circle through east, zenith and west twice. In the tropics the formula can give the eastern crossing.
    ascension = math.degrees(math.atan2(_sin(vertex) * _cos(tilt), _cos(vertex)))
    if _sin(turned - ascension) < 0:
        vertex = (vertex + 180.0) % 360.0
    return asc, mc, vertex, turned, tilt


def houses(jd: float, latitude: float, longitude: float, system: str = "P", zodiac: str = "tropical") -> tuple:
    """Twelve cusps, then the Ascendant, Midheaven and Vertex, in the chosen zodiac.

    Placidus and Koch have no houses where the Sun can stay up all day, and raise a ValueError there.
    """
    asc, mc, vertex, turned, tilt = angles_of_place(jd, latitude, longitude)
    if system in ("P", "K") and abs(latitude) >= 90.0 - tilt:
        raise ValueError("Placidus and Koch houses do not exist beyond the polar circles.")
    shift = 0.0 if zodiac == "tropical" else float(frames.ayanamsha(float(terrestrial(jd)), zodiac))
    asc, mc, vertex = ((value - shift) % 360.0 for value in (asc, mc, vertex))
    if system == "W":
        first = math.floor(asc / 30.0) * 30.0
        cusps = [(first + 30.0 * number) % 360.0 for number in range(12)]
    elif system == "A":
        cusps = [(asc + 30.0 * number) % 360.0 for number in range(12)]
    elif system in SYSTEMS:
        eleventh, twelfth, second, third = (
            (value - shift) % 360.0 for value in _quadrant_cusps(system, turned, latitude, tilt, asc, (mc + shift) % 360.0)
        )
        half = [asc, second, third, (mc + 180.0) % 360.0, (eleventh + 180.0) % 360.0, (twelfth + 180.0) % 360.0]
        cusps = half + [(value + 180.0) % 360.0 for value in half]
    else:
        raise ValueError(f"Unknown house system: {system}.")
    return cusps, asc, mc, vertex


def horizontal(right_ascension: float, declination: float, latitude: float, turned: float) -> tuple:
    """Azimuth from the south through the west, and altitude, when the sky over the place is `turned` so far."""
    hour_angle = turned - right_ascension
    x = _cos(declination) * _cos(hour_angle)
    y = _cos(declination) * _sin(hour_angle)
    z = _sin(declination)
    south, up = x * _sin(latitude) - z * _cos(latitude), x * _cos(latitude) + z * _sin(latitude)
    return math.degrees(math.atan2(y, south)) % 360.0, math.degrees(math.atan2(up, math.hypot(south, y)))
