"""Eclipses of the Sun and Moon, as seen from the whole Earth.

The method is Bessel's, as in the Explanatory Supplement to the Astronomical Almanac: the shadow of the Moon is a cone, and what counts is
how it lies on the plane through the centre of the Earth that is square to its axis. The sizes of the Moon and of the Earth's
shadow are those of NASA's canons of eclipses (Espenak and Meeus 2006 and 2009), so that the kinds of eclipses agree with theirs.
"""
import math
from dataclasses import dataclass
from typing import Optional

import erfa
import numpy as np

from . import places
from .times import epoch, terrestrial, universal

EARTH = 6378.137  # km, at the equator
SHORTER = 1.0 - 1.0 / 298.257  # the way to the pole, in parts of that to the equator
SUN = 696000.0  # km
MOON_FOR_PENUMBRA = 0.272508  # of the Earth's radius
MOON_FOR_UMBRA = 0.272281  # a little less, because of the valleys at its edge
MOON = 0.2725076
AIR = 1.01  # by so much the air makes the shadow of the Earth larger (Danjon)

LUNATION = 29.530588861
NEW_MOON = 2451550.09766  # a mean new moon, Terrestrial Time
FARTHEST = 1.75  # degrees of latitude of the Moon beyond which there is no eclipse


@dataclass(frozen=True)
class Eclipse:
    """Times are Julian days of Universal Time. For a solar one `begins` and `ends` are the first and last touch of the penumbra on the
    Earth; for a lunar one those of the umbra on the Moon, or of the penumbra if the umbra never reaches it."""
    body: str
    kind: str
    greatest: float
    begins: float
    ends: float


def _unit(vectors: np.ndarray) -> tuple:
    length = np.linalg.norm(vectors, axis=-1)
    return vectors / length[..., None], length


def _solar_shadow(jd_tt: np.ndarray) -> dict:
    """How the shadow of the Moon lies, in radii of the Earth.

    `miss`: how far its axis passes from the centre of the Earth; `edge`: how far the Earth itself reaches in that direction; `outer` and
    `inner`: the radii of the penumbra and the umbra on the plane through the centre, `inner` below zero where the Sun is wholly
    covered; `rise_outer` and `rise_inner`: how much smaller they get for each radius nearer to the Moon.
    """
    sun, moon = places.vectors("Sun", jd_tt) / EARTH, places.vectors("Moon", jd_tt) / EARTH
    axis, apart = _unit(moon - sun)
    before = -np.sum(moon * axis, axis=-1)
    off = moon + before[:, None] * axis
    miss = np.linalg.norm(off, axis=-1)
    # The outline of the flattened Earth, seen along the axis, is an ellipse, shortest towards the pole.
    pole = erfa.ltpequ(epoch(jd_tt))
    slope = np.sum(pole * axis, axis=-1)
    towards = np.sum(pole * off, axis=-1) / np.maximum(miss, 1e-9) / np.sqrt(1.0 - slope ** 2)
    shortest = np.sqrt(slope ** 2 + SHORTER ** 2 * (1.0 - slope ** 2))
    edge = 1.0 / np.sqrt((1.0 - towards ** 2) + (towards / shortest) ** 2)
    sine_outer, sine_inner = (SUN / EARTH + MOON_FOR_PENUMBRA) / apart, (SUN / EARTH - MOON_FOR_UMBRA) / apart
    rise_outer, rise_inner = (sine / np.sqrt(1.0 - sine ** 2) for sine in (sine_outer, sine_inner))
    return {
        "miss": miss, "edge": edge, "rise_outer": rise_outer, "rise_inner": rise_inner,
        "outer": before * rise_outer + MOON_FOR_PENUMBRA / np.sqrt(1.0 - sine_outer ** 2),
        "inner": before * rise_inner - MOON_FOR_UMBRA / np.sqrt(1.0 - sine_inner ** 2),
    }


def _at_best_place(shadow: dict) -> tuple:
    """The radii of the penumbra and umbra where they come nearest to the Earth's surface."""
    high = np.sqrt(np.maximum(0.0, 1.0 - (shadow["miss"] / shadow["edge"]) ** 2))
    return shadow["outer"] - high * shadow["rise_outer"], shadow["inner"] - high * shadow["rise_inner"]


def _lunar_shadow(jd_tt: np.ndarray) -> dict:
    """How the Moon stands in the shadow of the Earth, in degrees: `miss` is from the centre of the shadow to that of the Moon."""
    (sun, sun_far), (moon, moon_far) = (_unit(places.vectors(name, jd_tt)) for name in ("Sun", "Moon"))
    miss = np.degrees(np.arctan2(np.linalg.norm(np.cross(moon, sun), axis=-1), -np.sum(moon * sun, axis=-1)))
    parallax = AIR * np.degrees(np.arcsin(EARTH / moon_far)) + np.degrees(np.arcsin(EARTH / sun_far))
    half_sun = np.degrees(np.arcsin(SUN / sun_far))
    return {
        "miss": miss, "outer": parallax + half_sun, "inner": parallax - half_sun,
        "moon": np.degrees(np.arcsin(MOON * EARTH / moon_far)),
    }


def _shadow(body: str, jd_tt) -> dict:
    return (_solar_shadow if body == "Sun" else _lunar_shadow)(np.atleast_1d(np.asarray(jd_tt, dtype=float)))


def _lowest(body: str, middle: float) -> float:
    """When the shadow is nearest to the centre of the Earth or of the Moon: the square of that distance is almost a parabola."""
    step = 0.04
    for _ in range(4):
        before, now, after = _shadow(body, middle + step * np.array([-1.0, 0.0, 1.0]))["miss"] ** 2
        bend = before - 2.0 * now + after
        if bend <= 0:
            break
        middle += min(max(step * (before - after) / (2.0 * bend), -0.1), 0.1)
        step = max(step / 4.0, 0.002)
    return middle


def _touch(body: str, middle: float, reach, direction: int) -> float:
    """When `miss` becomes as large as `reach` of the shadow, before (-1) or after (1) the middle."""
    near, far = middle, middle + direction * 0.25
    for _ in range(4):
        days = np.linspace(near, far, 17)
        shadow = _shadow(body, days)
        outside = np.nonzero(shadow["miss"] >= reach(shadow))[0]
        first = outside[0] if len(outside) else 16
        near, far = days[max(first - 1, 0)], days[first]
    return (near + far) / 2.0


def _solar(middle: float) -> Optional[tuple]:
    shadow = {key: value[0] for key, value in _shadow("Sun", middle).items()}
    if shadow["miss"] >= shadow["edge"] + shadow["outer"]:
        return None
    _, inner = _at_best_place(shadow)
    if shadow["miss"] >= shadow["edge"] + abs(shadow["inner"]):
        kind = "partial"
    elif inner >= 0:
        kind = "annular"
    else:
        # At the ends of its way the axis meets the Earth at the horizon, which is farther from the Moon: there it can still be annular.
        central = shadow["miss"] < shadow["edge"]
        ends = [_touch("Sun", middle, lambda item: item["edge"], direction) for direction in (-1, 1)] if central else []
        kind = "hybrid" if ends and max(_shadow("Sun", ends)["inner"]) > 0 else "total"
    return kind, lambda item: item["edge"] + item["outer"]


def _lunar(middle: float) -> Optional[tuple]:
    shadow = {key: value[0] for key, value in _shadow("Moon", middle).items()}
    if shadow["miss"] >= shadow["outer"] + shadow["moon"]:
        return None
    if shadow["miss"] >= shadow["inner"] + shadow["moon"]:
        return "penumbral", lambda item: item["outer"] + item["moon"]
    kind = "total" if shadow["miss"] <= shadow["inner"] - shadow["moon"] else "partial"
    return kind, lambda item: item["inner"] + item["moon"]


def _syzygy(body: str, number: int) -> Optional[float]:
    """The new or full moon of a lunation in Terrestrial Time, or None if the Moon is then too far from the ecliptic."""
    goal = 0.0 if body == "Sun" else 180.0
    jd_tt = NEW_MOON + LUNATION * (number + goal / 360.0)
    # The mean lunation is slowly changing: 0.0001337 days a century squared.
    jd_tt += 0.00015437 * ((jd_tt - 2451545.0) / 36525.0) ** 2
    for step in range(6):
        sun, moon = (places.ecliptic_tt(name, jd_tt) for name in ("Sun", "Moon"))
        if step == 0 and abs(moon[1]) > 3.2:
            return None
        ahead = (moon[0] - sun[0] - goal + 180.0) % 360.0 - 180.0
        jd_tt -= ahead / 12.19
        if abs(ahead) < 0.01:
            break
    return jd_tt if abs(moon[1]) < FARTHEST else None


def _find(body: str, number: int, details: bool) -> Optional[Eclipse]:
    about = _syzygy(body, number)
    if about is None:
        return None
    middle = _lowest(body, about)
    found = (_solar if body == "Sun" else _lunar)(middle)
    if found is None:
        return None
    kind, reach = found
    greatest = float(universal(middle))
    begins, ends = (float(universal(_touch(body, middle, reach, way))) for way in (-1, 1)) if details else (greatest, greatest)
    return Eclipse(body, kind, greatest, begins, ends)


def next_eclipse(body: str, jd: float, backwards: bool = False, details: bool = False) -> Eclipse:
    """The first eclipse of the Sun or Moon that is greatest after `jd`, or the last one before it.

    Only with `details` are its beginning and end worked out.
    """
    way = -1 if backwards else 1
    number = round((float(terrestrial(jd)) - NEW_MOON) / LUNATION) - 2 * way
    for _ in range(40):
        eclipse = _find(body, number, details)
        if eclipse and (eclipse.greatest - jd) * way > 0:
            return eclipse
        number += way
    raise RuntimeError("No eclipse found.")


def solar_now(jd: float) -> Optional[dict]:
    """The solar eclipse of this moment at the place on the Earth where most of the Sun is covered, or None.

    `magnitude` is how much of the Sun's diameter is covered, and `ratio` the size of the Moon's disc, the Sun's being 1.
    """
    shadow = {key: value[0] for key, value in _shadow("Sun", terrestrial(jd)).items()}
    past = shadow["miss"] - shadow["edge"]
    if past >= shadow["outer"]:
        return None
    outer, inner = (float(value) for value in _at_best_place(shadow))
    ratio = (outer - inner) / (outer + inner)
    if past < abs(inner):
        return {"kind": "total" if inner < 0 else "annular", "magnitude": (1.0 + ratio) / 2.0, "ratio": ratio}
    return {"kind": "partial", "magnitude": float((outer - max(past, 0.0)) / (outer + inner)), "ratio": ratio}


def lunar_now(jd: float) -> Optional[dict]:
    """The lunar eclipse of this moment, or None: how much of the Moon's diameter is in the umbra and in the penumbra."""
    shadow = {key: float(value[0]) for key, value in _shadow("Moon", terrestrial(jd)).items()}
    across = 2.0 * shadow["moon"]
    penumbral = (shadow["outer"] + shadow["moon"] - shadow["miss"]) / across
    if penumbral <= 0:
        return None
    umbral = (shadow["inner"] + shadow["moon"] - shadow["miss"]) / across
    kind = "total" if umbral >= 1 else "partial" if umbral > 0 else "penumbral"
    return {"kind": kind, "magnitude": umbral, "penumbral_magnitude": penumbral, "distance": shadow["miss"] / shadow["moon"]}
