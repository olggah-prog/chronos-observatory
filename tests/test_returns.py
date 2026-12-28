import unittest

import numpy as np

from astronomy import places
from main import planet_return, planet_returns
from moments import Moment
from returns import NO_EARLIER, _passes, find_return, list_returns
from sky_engine import _zodiac_name

BIRTH = Moment.parse("1879-03-14T10:50:00+00:00")  # Albert Einstein, Ulm


def apart(first, second):
    return abs((first - second + 180.0) % 360.0 - 180.0)


class ReturnTests(unittest.TestCase):
    def test_the_planet_is_back_at_its_place(self):
        for zodiac in ("sidereal", "tropical"):
            for body, years in (("Sun", 100), ("Moon", 1), ("Saturn", 100)):
                found = list_returns(BIRTH, body, BIRTH, Moment.parse(f"{1879 + years}-03-20T00:00:00+00:00"), zodiac)
                self.assertTrue(found)
                name = _zodiac_name(zodiac)
                for item in found:
                    here = places.ecliptic(body, Moment.parse(item["exact_utc"]).julian_day, name)[0]
                    self.assertLess(apart(here, places.ecliptic(body, BIRTH.julian_day, name)[0]), 0.006)  # half a minute of the Moon

    def test_numbers(self):
        end = Moment.parse("1979-03-20T00:00:00+00:00")
        suns = list_returns(BIRTH, "Sun", BIRTH, end, "tropical")
        self.assertEqual([item["number"] for item in suns], list(range(1, 101)))
        # At 100 the Sun of the equinoxes is back within a day of the birthday, that of the stars more than a day later.
        self.assertEqual(suns[-1]["exact_utc"][:7], "1979-03")
        saturns = list_returns(BIRTH, "Saturn", BIRTH, end)
        self.assertEqual({item["number"] for item in saturns}, {1, 2, 3})
        moons = list_returns(BIRTH, "Moon", BIRTH, Moment.parse("1880-03-14T00:00:00+00:00"))
        self.assertEqual([item["number"] for item in moons], list(range(1, 14)))

    def test_three_passes(self):
        """Of 30 births most are followed by one pass or three, and with three the middle one is retrograde."""
        kinds = set()
        for i in range(30):
            birth = BIRTH + (Moment.parse("1880-03-14T00:00:00+00:00") - BIRTH) * i
            found = list_returns(birth, "Saturn", birth, birth + (LONG - SHORT) / 2.5)
            for number in {item["number"] for item in found}:
                group = [item for item in found if item["number"] == number]
                if group[-1]["pass"] != group[0]["passes"]:
                    continue  # cut by the end of the time
                kinds.add(len(group))
                self.assertEqual([item["pass"] for item in group], list(range(1, len(group) + 1)))
                self.assertEqual([item["retrograde"] for item in group], [bool(k % 2) for k in range(len(group))])
        self.assertEqual(kinds, {1, 3})

    def test_no_pass_is_missed(self):
        """Compared with a search in steps of a day."""
        for i in range(12):
            place = i * 30.0 + 7.0
            start = BIRTH.julian_day
            days = np.arange(start, start + 11000.0)
            away = (places.ecliptic("Saturn", days, "tropical")[:, 0] - place + 180.0) % 360.0 - 180.0
            crossed = ((away[:-1] >= 0) != (away[1:] >= 0)) & (np.abs(away[1:] - away[:-1]) < 180.0)
            found = _passes("Saturn", place, start, days[-1], "tropical")
            self.assertEqual(len(found), int(crossed.sum()))
            self.assertLess(np.max(np.abs(found - days[:-1][crossed]), initial=0.0), 1.01)

    def test_one_after_another(self):
        for body in ("Sun", "Moon", "Saturn"):
            forward = []
            dt = BIRTH
            for _ in range(6):
                found = find_return(BIRTH, body, dt)
                forward.append(found)
                dt = Moment.parse(found["exact_utc"])
            self.assertEqual(forward, list_returns(BIRTH, body, BIRTH, dt + (LONG - SHORT) / 40000)[:6])
            for earlier in reversed(forward[:-1]):
                found = find_return(BIRTH, body, dt, backwards=True)
                self.assertEqual(found, earlier)
                dt = Moment.parse(found["exact_utc"])
            with self.assertRaisesRegex(ValueError, NO_EARLIER):
                find_return(BIRTH, body, dt, backwards=True)

    def test_far_from_the_birth(self):
        """The numbers stay whole circles through the whole calendar."""
        old = Moment.parse("-003900-01-01T00:00:00+00:00")
        for zodiac in ("sidereal", "tropical"):
            for body in ("Sun", "Saturn", "Moon"):
                late = Moment.parse("2900-01-01T00:00:00+00:00")
                first = find_return(old, body, late, zodiac=zodiac)
                second = first
                while second["number"] == first["number"]:
                    second = find_return(old, body, Moment.parse(second["exact_utc"]), zodiac=zodiac)
                self.assertEqual(second["number"], first["number"] + 1)

    def test_answers_of_the_server(self):
        found = planet_return(birth="1879-03-14T10:50:00+00:00", body="Saturn", dt="1900-01-01T00:00:00+00:00", backwards=False, zodiac="sidereal")
        self.assertEqual((found["number"], found["exact_utc"][:3]), (1, "190"))
        listed = planet_returns(birth="1879-03-14T10:50:00+00:00", body="Saturn", start="1879-03-14T10:50:00+00:00", end="1950-01-01T00:00:00+00:00", zodiac="sidereal")
        self.assertEqual(listed["returns"][0], found)


SHORT = Moment.parse("1900-01-01T00:00:00+00:00")
LONG = Moment.parse("2000-01-01T00:00:00+00:00")

if __name__ == "__main__":
    unittest.main()
