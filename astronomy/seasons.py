"""When the Sun is at a degree of the tropical ecliptic."""
from . import places

YEAR = 365.2422  # days


def turned_by(angle: float) -> float:
    return (angle + 180.0) % 360.0 - 180.0


def meeting(ahead, near: float, rate: float) -> float:
    """The moment close to `near` when the angle `ahead` of it is zero. It grows by about `rate` degrees a day."""
    angle = ahead(near)
    for _ in range(12):
        step = -angle / rate
        near += step
        if abs(step) < 1e-4:
            break
        before, angle = angle, ahead(near)
        rate = turned_by(angle - before) / step
    return near


def sun_near(longitude: float, near: float) -> float:
    """The moment closest to `near`, in Universal Time, when the Sun is at this longitude."""
    return meeting(lambda jd: turned_by(places.ecliptic("Sun", jd)[0] - longitude), near, 360.0 / YEAR)


def sun_after(longitude: float, start: float) -> float:
    """The first moment from `start` on when it is there."""
    ahead = (longitude - places.ecliptic("Sun", start)[0]) % 360.0
    found = sun_near(longitude, start + ahead / 360.0 * YEAR)
    return found if found >= start else sun_near(longitude, found + YEAR)
