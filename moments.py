"""Moments of time that reach back before year 1, where Python's datetime ends."""
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Union

from astronomy.times import julian_day

# The Gregorian calendar repeats exactly every 400 years, also in its weekdays.
_CYCLE_YEARS = 400
_SHIFT_YEARS = 12 * _CYCLE_YEARS
_SHIFT = timedelta(days=12 * 146097)
_YEAR = re.compile(r"([+-]\d{6}|\d{4})(?=-)")


@dataclass(frozen=True, order=True)
class Moment:
    """A moment in UTC, from about 4800 BC.

    Text is in ISO 8601 as JavaScript writes it: the Gregorian calendar at all times, and years
    before 1 counted as 0 (1 BC), -000001 (2 BC) and so on.
    """
    _shifted: datetime  # 4800 years later, so that it fits into a datetime

    @classmethod
    def of(cls, value: Union[datetime, "Moment"]) -> "Moment":
        if isinstance(value, Moment):
            return value
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Datetime must include a timezone.")
        return cls(value.astimezone(timezone.utc) + _SHIFT)

    @classmethod
    def parse(cls, text: str) -> "Moment":
        shifted = _parse_shifted(text, _SHIFT_YEARS)
        if shifted.tzinfo is None:
            raise ValueError("Datetime must include a timezone.")
        return cls(shifted.astimezone(timezone.utc))

    @classmethod
    def nearest_minute(cls, julian_day: float) -> "Moment":
        noon = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)
        return cls(noon + _SHIFT + timedelta(minutes=round((julian_day - 2451545.0) * 1440)))

    @property
    def julian_day(self) -> float:
        t = self._shifted
        return julian_day(
            t.year - _SHIFT_YEARS, t.month, t.day,
            t.hour + t.minute / 60.0 + t.second / 3600.0 + t.microsecond / 3_600_000_000.0,
        )

    def isoformat(self) -> str:
        year = self._shifted.year - _SHIFT_YEARS
        return (f"{year:04d}" if year >= 0 else f"{year:07d}") + self._shifted.isoformat()[4:]

    def __add__(self, time: timedelta) -> "Moment":
        return Moment(self._shifted + time)

    def __sub__(self, other: "Moment") -> timedelta:
        return self._shifted - other._shifted


def _parse_shifted(text: str, years: int) -> datetime:
    year = _YEAR.match(text)
    if not year:
        raise ValueError("Invalid date.")
    shifted = int(year[1]) + years
    if not 1 <= shifted <= 9999:
        raise ValueError("Date is out of range.")
    return datetime.fromisoformat(f"{shifted:04d}{text[year.end():]}")


def parse_local(text: str) -> datetime:
    """A local time for finding its UTC offset.

    One before year 1 comes back as the same day some centuries later, still long before time
    zones, when every place kept its own local mean time.
    """
    year = _YEAR.match(text)
    if not year or int(year[1]) >= 1:
        return datetime.fromisoformat(text)
    return _parse_shifted(text, _CYCLE_YEARS * (1 - int(year[1]) // _CYCLE_YEARS))
