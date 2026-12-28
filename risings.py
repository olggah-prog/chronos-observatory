"""Risings and settings at a place: parans, and heliacal and acronychal risings and settings.

Parans: two bodies stand at the same time on two of the four angles of a place, that is on the horizon
(rising or setting) or on the meridian (culminating or opposite to it). It is the bodies themselves that
stand there, not their degrees of the ecliptic. The horizon is that of the Ascendant: geocentric and without refraction.

Heliacal rising: the first morning when a body can be seen again before sunrise. Heliacal setting: the last evening
when it can be seen after sunset. Mercury and Venus, which are never opposite the Sun, also have a first evening and
a last morning. Whether a body can be seen is decided by the visibility model of B. Schaefer (`astronomy.visibility`).

Acronychal rising: the body rises as the Sun sets. Acronychal setting: it sets as the Sun rises, which some authors
call cosmical. Here nothing is asked about visibility, only which day the two are closest to each other.
"""
import math
from datetime import timedelta
from functools import lru_cache

import numpy as np

from astronomy import places, stars
from astronomy.frames import nutation
from astronomy.times import sidereal_angle, terrestrial
from astronomy.visibility import Track, Twilights

from moments import Moment
from sky_engine import COSMOGRAM_STARS, FIRST_MOMENT, LAST_MOMENT, PLANETS

ANGLES = ("ASC", "MC", "DSC", "IC")
PARAN_ORB = 0.5  # degrees that the sky turns between the two, about two minutes of time
PARAN_BODIES = [name for name in PLANETS if name != "NNode"]
MAX_PARAN_SPAN = timedelta(days=2)
MAX_YEAR_SPAN = timedelta(days=370)

TURN_PER_DAY = 360.98564736629
STAR_HORIZON = -34 / 60  # the altitude at which a body is seen on the horizon, because of refraction
SUN_HORIZON = -50 / 60  # the same for the upper edge of the Sun

# Uranus, Neptune and Pluto are left out, being too faint for the naked eye.
# Whether it is at dawn, and whether the body appears (or is seen for the last time).
HELIACAL_EVENTS = {
    "heliacal_rising": (True, True), "heliacal_setting": (False, False), "evening_first": (False, True), "morning_last": (True, False),
}
HELIACAL_PLANETS = {
    "Mercury": tuple(HELIACAL_EVENTS), "Venus": tuple(HELIACAL_EVENTS),
    **{name: ("heliacal_rising", "heliacal_setting") for name in ("Mars", "Jupiter", "Saturn")},
}
# In the light nights near the poles the seasons of visibility fall apart, and Mercury can fail to appear for years.
HELIACAL_LIMIT = 65.0
MERCURY_LIMIT = 62.0
ACRONYCHAL_PLANETS = ("Mars", "Jupiter", "Saturn")


def _planet_place(name: str, start: float, end: float):
    """The place of a body as a function of the time, for the days from `start` to `end`."""
    step = 0.125 if name == "Moon" else 1.0
    days = np.arange(start - 2.0, end + 2.0 + step, step)
    track = Track(days, places.equatorial(name, days))
    return lambda jd: tuple(track(jd).tolist())


def _star_place(name: str, jd: float):
    # In a year a star moves by less than the sky turns in some seconds.
    place = tuple(stars.equatorial((name,), jd)[0, :2].tolist())
    return lambda _: place


def _wrap(degrees: float) -> float:
    return (degrees + 180.0) % 360.0 - 180.0


def _sidereal_angle(jd: float, lon: float) -> float:
    return float(sidereal_angle(jd, nutation(float(terrestrial(jd))))) + lon


def _angle_at(angle: str, place: tuple, lat: float, horizon: float):
    """The local sidereal angle at which a body stands on an angle; None if it never rises or sets."""
    right_ascension, declination = place
    if angle == "MC":
        return right_ascension
    if angle == "IC":
        return right_ascension + 180.0
    phi, delta = math.radians(lat), math.radians(declination)
    below = math.cos(phi) * math.cos(delta)
    cosine = (math.sin(math.radians(horizon)) - math.sin(phi) * math.sin(delta)) / below if below > 1e-9 else 2.0
    if abs(cosine) > 1.0:
        return None
    half_arc = math.degrees(math.acos(cosine))
    return right_ascension + (-half_arc if angle == "ASC" else half_arc)


def _crossings(place, angle: str, start: float, end: float, lat: float, lon: float, horizon: float = 0.0) -> list:
    """All moments from `start` until before `end`, as Julian days, when the body stands on the angle."""
    found = []
    search = start
    while search < end:
        jd, last_step = search, None
        for _ in range(12):
            target = _angle_at(angle, place(jd), lat, horizon)
            if target is None:
                break
            ahead = target - _sidereal_angle(jd, lon)
            last_step = (ahead % 360.0 if last_step is None else _wrap(ahead)) / TURN_PER_DAY
            jd += last_step
            if abs(last_step) < 1e-7:
                break
        if target is None:
            search += 1.0
            continue
        if start <= jd < end and (not found or jd - found[-1] > 0.5):
            found.append(jd)
        search = max(search, jd) + 0.6
    return found


def _check_place(lat: float, lon: float) -> None:
    if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Latitude/longitude out of range.")


def list_parans(start: Moment, end: Moment, lat: float, lon: float) -> list:
    """Parans of planets with each other and with stars, from `start` until before `end`, in order of time.

    Those of two stars are left out: at one place they are the same every day for years.
    """
    _check_place(lat, lon)
    start, end = max(start, FIRST_MOMENT), min(end, LAST_MOMENT)
    if end - start > MAX_PARAN_SPAN:
        raise ValueError("Ask for the parans of no more than two days at once.")
    first, last = start.julian_day, end.julian_day
    longest = PARAN_ORB / TURN_PER_DAY
    bodies = [(name, False, _planet_place(name, first, last)) for name in PARAN_BODIES]
    bodies += [(name, True, _star_place(name, first)) for name in COSMOGRAM_STARS]
    moments = sorted(
        ((jd, name, is_star, angle) for name, is_star, place in bodies for angle in ANGLES
         for jd in _crossings(place, angle, first - longest, last + longest, lat, lon)),
        key=lambda item: item[0],
    )
    order = {name: index for index, (name, _, _) in enumerate(bodies)}
    closest = {}
    for index, one in enumerate(moments):
        for other in moments[index + 1:]:
            apart = other[0] - one[0]
            if apart > longest:
                break
            middle = (one[0] + other[0]) / 2
            if one[1] == other[1] or (one[2] and other[2]) or not first <= middle < last:
                continue
            a, b = sorted((one, other), key=lambda item: order[item[1]])
            key = (a[1], a[3], b[1], b[3])
            if key not in closest or apart < closest[key][0]:
                closest[key] = (apart, middle, b[2])
    return [
        {
            "body1": body1, "angle1": angle1, "body2": body2, "angle2": angle2, "star": is_star,
            "orb": round(apart * TURN_PER_DAY, 4), "middle_utc": Moment.nearest_minute(middle).isoformat(),
        }
        for (body1, angle1, body2, angle2), (apart, middle, is_star) in sorted(closest.items(), key=lambda item: item[1][1])
    ]


def _heliacal(start: float, end: float, lat: float, lon: float):
    left_out = heliacal_left_out(lat)
    if left_out == "all":
        return
    bodies = [(name, False, kinds) for name, kinds in HELIACAL_PLANETS.items() if name != left_out]
    bodies += [(name, True, ("heliacal_rising", "heliacal_setting")) for name in COSMOGRAM_STARS]
    twilights = Twilights(start, end, lat, lon)
    for name, is_star, kinds in bodies:
        for kind in kinds:
            morning, appears = HELIACAL_EVENTS[kind]
            for jd in twilights.turning_points(name, is_star, morning, appears):
                if start <= jd < end:
                    yield jd, kind, name, is_star


def _acronychal(start: float, end: float, lat: float, lon: float):
    sun = _planet_place("Sun", start, end)
    bodies = [(name, False, _planet_place(name, start, end)) for name in ACRONYCHAL_PLANETS]
    bodies += [(name, True, _star_place(name, (start + end) / 2)) for name in COSMOGRAM_STARS]
    for sun_angle, angle, kind in (("DSC", "ASC", "acronychal_rising"), ("ASC", "DSC", "acronychal_setting")):
        # A day more on both sides, so that every day has neighbours.
        days = _crossings(sun, sun_angle, start - 1.5, end + 1.5, lat, lon, SUN_HORIZON)
        turned = [_sidereal_angle(jd, lon) for jd in days]
        for name, is_star, place in bodies:
            previous = None
            for jd, sidereal in zip(days, turned):
                target = _angle_at(angle, place(jd), lat, STAR_HORIZON)
                late = None if target is None else _wrap(sidereal - target)  # by how much the body was there before the Sun
                if late is not None and previous and jd - previous[0] < 1.5 and previous[1] < 0 <= late and late - previous[1] < 20:
                    nearest = jd if late < -previous[1] else previous[0]
                    if start <= nearest < end:
                        yield nearest, kind, name, is_star
                previous = None if late is None else (jd, late)


@lru_cache(maxsize=64)
def _risings(start: Moment, end: Moment, lat: float, lon: float) -> tuple:
    span = start.julian_day, end.julian_day, lat, lon
    found = sorted([*_heliacal(*span), *_acronychal(*span)], key=lambda item: item[0])
    return tuple(
        {"kind": kind, "body": body, "star": is_star, "utc": Moment.nearest_minute(jd).isoformat()}
        for jd, kind, body, is_star in found
    )


def heliacal_left_out(lat: float) -> str:
    """Whose heliacal risings and settings are not calculated at this latitude: "all", "Mercury" or "" for nobody's."""
    return "all" if abs(lat) > HELIACAL_LIMIT else "Mercury" if abs(lat) > MERCURY_LIMIT else ""


def list_risings(start: Moment, end: Moment, lat: float, lon: float) -> list:
    """Heliacal and acronychal risings and settings from `start` until before `end`, in order of time."""
    _check_place(lat, lon)
    start, end = max(start, FIRST_MOMENT), min(end, LAST_MOMENT)
    if end - start > MAX_YEAR_SPAN:
        raise ValueError("Ask for the risings of no more than about a year at once.")
    # About ten kilometres: that changes the times by less than a minute or so, and the answers can be kept.
    return list(_risings(start, end, round(lat, 1), round(lon, 1)))
