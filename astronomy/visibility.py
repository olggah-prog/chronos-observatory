"""Whether a star or planet can be seen with the naked eye in the twilight, and on which day it is seen for the first or last time.

How bright the sky is and how faint a point of light the eye finds in it is worked out by the formulas of Bradley E. Schaefer: Astronomy
and the Limits of Vision, Vistas in Astronomy 36 (1993), and To the Visual Limits, Sky & Telescope, May 1998. They are for the middle of the
visible light, clear air at sea level (15 °C, humidity 40 %) and usual eyesight. The search for the days is our own.
"""
from copy import copy

import numpy as np

from . import brightness, frames, places, stars
from .times import sidereal_angle, terrestrial

HUMIDITY, WARMTH = 40.0, 15.0
TURN_PER_DAY = 360.98564736629
SUNRISE = -0.833  # altitude of the Sun when its edge is on the horizon
DARK = -20.0  # altitude of the Sun below which the twilight is over
STEPS = 32  # looks in one twilight
# By how many magnitudes a practised observer finds fainter points of light than the formulas say: when a body is awaited, and when its
# place is known from the evening or morning before. Fitted to 189 sightings in the Astronomical Diaries of Babylon (see ARCHITECTURE.md).
PRACTICE_FIRST, PRACTICE_LAST = 1.0, 2.0


def _dim(altitude, latitude: float, month) -> tuple:
    """What the air takes away: magnitudes for one air mass, and for light that comes from this altitude."""
    up = np.sin(np.radians(np.maximum(altitude, 0.0)))
    season = np.radians((month - 3.0) * 30.0)
    phi = np.radians(latitude)
    gas = 0.1066
    dust = 0.1 * (1.0 - 0.32 / np.log(HUMIDITY / 100.0)) ** 1.33 * (1.0 + 0.33 * np.sign(latitude) * np.sin(season))
    ozone = 0.031 * (3.0 + 0.4 * (phi * np.cos(season) - np.cos(3.0 * phi))) / 3.0
    water = 0.031 * 0.94 * HUMIDITY / 100.0 * np.exp(WARMTH / 15.0)
    through_gas = 1.0 / (up + 0.0286 * np.exp(-10.5 * up))
    through_dust = 1.0 / (up + 0.0123 * np.exp(-24.5 * up))
    through_ozone = 1.0 / np.sqrt(1.0 - (1.0 - up ** 2) / (1.0 + 20.0 / 6378.0) ** 2)
    return gas + dust + ozone + water, (gas + water) * through_gas + dust * through_dust + ozone * through_ozone


def _air_mass(altitude):
    up = np.sin(np.radians(altitude))
    return np.where(altitude > 0.0, 1.0 / (np.maximum(up, 0.0) + 0.025 * np.exp(-11.0 * np.maximum(up, 0.0))), 40.0)


def _scattered(apart):
    """How much of the light of a body reaches a point of the sky this many degrees away from it."""
    apart = np.maximum(apart, 0.5)
    return 6.2e7 / apart ** 2 + 10.0 ** (6.15 - apart / 40.0) + 10.0 ** 5.36 * (1.06 + np.cos(np.radians(apart)) ** 2)


def faintest(altitude, sun_altitude, sun_apart, moon_altitude, moon_apart, moon_magnitude, latitude: float, month):
    """The magnitude, as it would be without air, of the faintest star that is seen at this altitude.

    `sun_apart` and `moon_apart` are how far the star is from the Sun and the Moon. Nothing is seen below the horizon.
    """
    one, dimmed = _dim(altitude, latitude, month)
    lost = 1.0 - 10.0 ** (-0.4 * one * _air_mass(altitude))
    zenith_distance = 90.0 - altitude
    night = 1e-13 * (0.4 + 0.6 / np.sqrt(1.0 - 0.96 * np.sin(np.radians(zenith_distance)) ** 2)) * (1.0 - lost)

    through = 10.0 ** (-0.4 * one * _air_mass(moon_altitude))
    moonlight = 10.0 ** (-0.4 * (moon_magnitude + 11.05 + 43.27)) * lost * (_scattered(moon_apart) * through + 440000.0 * (1.0 - through))
    moonlight = np.where(moon_altitude > 0.0, moonlight, 0.0)

    sun_apart = np.maximum(sun_apart, 1.0)
    twilight = 10.0 ** (-0.4 * (-26.74 + 11.05 + 32.5 - sun_altitude - zenith_distance / (360.0 * one))) * 100.0 / sun_apart * lost
    through = 10.0 ** (-0.4 * one * _air_mass(sun_altitude))
    day = 10.0 ** (-0.4 * (-26.74 + 11.05 + 43.27)) * lost * (_scattered(sun_apart) * through + 440000.0 * (1.0 - through))

    glow = (night + moonlight + np.minimum(twilight, day)) / 1.11e-15  # nanolamberts
    least = np.where(glow < 1500.0, 10.0 ** -9.80 * (1.0 + np.sqrt(10.0 ** -1.90 * glow)) ** 2,
                     10.0 ** -8.35 * (1.0 + np.sqrt(10.0 ** -5.90 * glow)) ** 2)
    return np.where(altitude > 0.0, -16.57 - 2.5 * np.log10(least) - dimmed, -99.0)


def _refracted(altitude):
    """The altitude at which a body is seen, by Sæmundsson's formula."""
    low = np.maximum(altitude, -1.9)
    return altitude + np.where(altitude > -1.9, 1.02 / 60.0 / np.tan(np.radians(low + 10.3 / (low + 5.11))), 0.0)


def _altitude(place, latitude: float, turned):
    right_ascension, declination = np.radians(place[..., 0]), np.radians(place[..., 1])
    phi, hour_angle = np.radians(latitude), np.radians(turned) - right_ascension
    return np.degrees(np.arcsin(np.sin(phi) * np.sin(declination) + np.cos(phi) * np.cos(declination) * np.cos(hour_angle)))


def _apart(one, other):
    cosine = np.sum(frames.direction(one[..., 0], one[..., 1]) * frames.direction(other[..., 0], other[..., 1]), axis=-1)
    return np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0)))


class Track:
    """Right ascension and declination at any time, from places a day or less apart."""

    def __init__(self, days: np.ndarray, found: np.ndarray):
        self.days, self.declination = days, found[:, 1]
        self.right_ascension = np.unwrap(found[:, 0], period=360.0)

    def __call__(self, jd):
        return np.stack([np.interp(jd, self.days, self.right_ascension), np.interp(jd, self.days, self.declination)], axis=-1)


class Twilights:
    """All dawns and dusks at a place, from one day before `start` to one after `end`."""

    def __init__(self, start: float, end: float, latitude: float, longitude: float, with_moon: bool = True):
        first = np.floor(start) - 1.0
        self.days = np.arange(first, end + 3.0)
        track = np.arange(first - 1.0, end + 5.0)
        self.track = track
        self.sun = Track(track, places.equatorial("Sun", track))
        if with_moon:  # it takes most of the time, and is not needed where nothing is asked with it
            often = np.arange(first - 1.0, end + 5.0, 0.25)
            self.moon = Track(often, places.equatorial("Moon", often))
            self.moon_magnitude = brightness.magnitude("Moon", track)
        nutation = frames.nutation(terrestrial(track))
        self.turned = np.unwrap(sidereal_angle(track, nutation), period=360.0) + 360.0 * np.arange(len(track))
        self._stand_at(latitude, longitude)

    def _stand_at(self, latitude: float, longitude: float) -> None:
        self.latitude, self.longitude = latitude, longitude
        self.looks = {morning: self._times(self.days, morning, STEPS) for morning in (True, False)}

    def elsewhere(self, latitude: float, longitude: float) -> "Twilights":
        """The same days at another place, without working out the Sun and the Moon again."""
        other = copy(self)
        other._stand_at(latitude, longitude)
        return other

    def sky(self, jd):
        """The local sidereal angle."""
        return np.interp(jd, self.track, self.turned) + self.longitude

    def _times(self, days: np.ndarray, morning: bool, steps: int) -> np.ndarray:
        """`steps` moments in the dawn or dusk of each day, or NaN where the Sun does not set."""
        # The Sun is lowest at local midnight; there it is 180 degrees from the meridian.
        midnight = days + 0.5 - self.longitude / 360.0
        for _ in range(3):
            midnight = midnight - ((self.sky(midnight) - self.sun(midnight)[..., 0]) % 360.0 - 180.0) / TURN_PER_DAY
        phi, delta = np.radians(self.latitude), np.radians(self.sun(midnight)[..., 1])
        ends = []
        for altitude in (DARK, SUNRISE):
            cosine = (np.sin(np.radians(altitude)) - np.sin(phi) * np.sin(delta)) / (np.cos(phi) * np.cos(delta))
            from_midnight = 180.0 - np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0)))
            ends.append(np.where(cosine >= 1.0, np.nan, from_midnight) if altitude == SUNRISE else from_midnight)
        away = ends[0][:, None] + (ends[1] - ends[0])[:, None] * np.linspace(0.0, 1.0, steps)
        return midnight[:, None] + (away if morning else -away) / TURN_PER_DAY

    def ease(self, place, magnitude, jd: np.ndarray, with_moon: bool = True) -> np.ndarray:
        """By how many magnitudes a body is brighter than the faintest that can be seen."""
        turned, sun = self.sky(jd), self.sun(jd)
        moon = self.moon(jd) if with_moon else sun  # below the horizon it gives no light, wherever it is
        body = place(jd)
        altitude = _refracted(_altitude(body, self.latitude, turned))
        month = 1.0 + ((jd - 2451544.5) / 30.436875) % 12.0
        limit = faintest(
            altitude, _altitude(sun, self.latitude, turned), _apart(body, sun),
            _altitude(moon, self.latitude, turned) if with_moon else np.full(jd.shape, -1.0), _apart(body, moon),
            np.interp(jd, self.track, self.moon_magnitude) if with_moon else 0.0, self.latitude, month,
        )
        return np.where(np.isnan(jd), -99.0, limit - magnitude(jd))

    def body(self, name: str, is_star: bool) -> tuple:
        """Its place and its magnitude, as functions of the time."""
        if is_star:
            found = stars.equatorial((name,), float(self.days.mean()))[0, :2]
            return lambda jd: np.broadcast_to(found, jd.shape + (2,)), lambda jd: stars.magnitude(name)
        bright = brightness.magnitude(name, self.track)
        return Track(self.track, places.equatorial(name, self.track)), lambda jd: np.interp(jd, self.track, bright)

    def turning_points(self, name: str, is_star: bool, morning: bool, appears: bool, magnitude: float = None, with_moon: bool = True) -> list:
        """The days when a body is seen at dawn (or dusk) for the first time, or for the last time, as the moments when it is seen best.

        `magnitude` is in place of its own, and without the Moon the days are those of an average month.
        """
        place, own = self.body(name, is_star)
        magnitude = own if magnitude is None else lambda jd, given=magnitude: given
        if is_star and abs(float(place(self.days[:1])[0, 1])) >= 90.0 - abs(self.latitude):
            return []  # it never rises or never sets
        looks = self.looks[morning]
        practice = PRACTICE_FIRST if appears else PRACTICE_LAST
        # The light of the Moon comes and goes, so the season is found without it, and then the day with it.
        season = self.ease(place, magnitude, looks, with_moon=False).max(axis=1) > -practice
        seen = self.ease(place, magnitude, looks).max(axis=1) > -practice if with_moon else season
        found = []
        for number in np.nonzero(season[1:] != season[:-1])[0]:
            # In the light nights of the north a body can also come out of the midnight twilight, far from the Sun.
            after_sun = (place(self.days[number:number + 1]) - self.sun(self.days[number:number + 1]))[0, 0] * (-1.0 if morning else 1.0)
            if season[number + 1] != appears or (after_sun + 180.0) % 360.0 - 180.0 < (-75.0 if is_star else -45.0):
                continue
            near = np.arange(number + 1, len(season)) if appears else np.arange(number, -1, -1)
            within = near[np.cumprod(season[near]).astype(bool) & seen[near]]
            if len(within):
                jd = self._times(self.days[within[:1]], morning, 240)
                found.append(float(jd[0, np.argmax(self.ease(place, magnitude, jd, with_moon)[0])]))
        return found
