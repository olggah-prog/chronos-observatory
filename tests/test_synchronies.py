import json
import os
import re
import unittest

from astronomy import places
from events_of_history import LANGUAGES, all_events, day_number, events_around
from moments import Moment
from people_search import people_on_days
from sky_engine import _zodiac_name
from synchronies import ASPECTS, TRIANGLE_ORBS, TRIANGLES, standing, synchronies

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data")


def ask(day, end, zodiac="sidereal", language="en"):
    return synchronies(day, Moment.parse(day + "T00:00:00+00:00"), Moment.parse(end + "T00:00:00+00:00"), zodiac, language)


def longitude(body, utc, zodiac="sidereal"):
    return places.ecliptic(body, [Moment.parse(utc).julian_day], _zodiac_name(zodiac))[0, 0]


def off(value):
    return abs((value + 180.0) % 360.0 - 180.0)


class SkyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.days = [ask("1961-04-12", "1961-04-13"), ask("1914-06-28", "1914-06-29"), ask("2026-12-29", "2026-12-30"), ask("1914-07-03", "1914-07-04"), ask("1914-06-22", "1914-06-23")]
        cls.sky = [event for answer in cls.days for event in answer["sky"]]

    def of(self, kind):
        found = [event for event in self.sky if event["kind"] == kind]
        self.assertTrue(found, kind)
        return found

    def test_aspects_are_exact_at_their_time(self):
        angles = {name: angle for angle, name in ASPECTS.items()}
        for event in self.of("aspect"):
            with self.subTest(event=event):
                apart = off(longitude(event["planet1"], event["utc"]) - longitude(event["planet2"], event["utc"]))
                self.assertAlmostEqual(apart, angles[event["type"]], delta=0.002)  # the time is given to the minute

    def test_no_aspect_is_missed(self):
        """Counted again by looking at every hour of the 7 days."""
        import numpy as np
        first = Moment.parse("1961-04-09T00:00:00+00:00").julian_day
        hours = first + np.arange(0, 7 * 24 + 1) / 24
        bodies = ("Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")
        along = {body: places.ecliptic(body, hours, _zodiac_name("sidereal"))[:, 0] for body in bodies}
        count = 0
        for i, one in enumerate(bodies):
            for other in bodies[i + 1:]:
                for angle in {turn for a in ASPECTS for turn in (a, -a % 360)}:
                    apart = (along[one] - along[other] - angle + 180) % 360 - 180
                    count += int(np.sum((np.sign(apart[1:]) != np.sign(apart[:-1])) & (np.abs(apart[1:] - apart[:-1]) < 90)))
        self.assertEqual(count, sum(event["kind"] == "aspect" for event in self.days[0]["sky"]))

    def test_planets_stand_still_at_their_stations(self):
        for event in self.of("station"):
            moment = Moment.parse(event["utc"]).julian_day
            before, there, after = places.ecliptic(event["body"], [moment - 2, moment, moment + 2], _zodiac_name("sidereal"))[:, 0]
            with self.subTest(event=event):
                turns = ((there - before + 180) % 360 - 180, (after - there + 180) % 360 - 180)
                self.assertTrue(turns[0] > 0 > turns[1] if event["retrograde"] else turns[0] < 0 < turns[1])

    def test_signs_and_phases(self):
        for event in self.of("sign"):
            self.assertLess(min(longitude(event["body"], event["utc"]) % 30, 30 - longitude(event["body"], event["utc"]) % 30), 0.002)
        for event in self.of("phase"):
            angle = {"New Moon": 0, "First Quarter": 90, "Full Moon": 180, "Last Quarter": 270}[event["name"]]
            self.assertLess(off(longitude("Moon", event["utc"]) - longitude("Sun", event["utc"]) - angle), 0.01)

    def test_an_eclipse_is_not_said_again_as_a_phase(self):
        sky = ask("1999-08-11", "1999-08-12")["sky"]
        self.assertTrue(any(event["kind"] == "eclipse" and event["body"] == "Sun" and event["utc"].startswith("1999-08-11") for event in sky))
        self.assertFalse(any(event["kind"] == "phase" and event["name"] == "New Moon" for event in sky))

    def test_what_the_planets_form_on_a_day(self):
        seen = set()
        for month in range(1, 13):
            for year in (1936, 1962, 1984, 2000, 2026):
                noon = Moment.parse(f"{year}-{month:02d}-10T12:00:00+00:00")
                found = standing(noon, _zodiac_name("sidereal"))
                triangles = [event for event in found if event["kind"] == "triangle"]
                self.assertEqual(len({(event["type"], frozenset(sum(event["corners"], []))) for event in triangles}), len(triangles))
                for event in found:
                    seen.add(event.get("type") if event["kind"] == "triangle" else event["kind"])
                    with self.subTest(event=event):
                        where = {event[name]: longitude(event[name], event["utc"]) for name in ("planet1", "planet2") if name in event}
                        if event["kind"] == "triangle":
                            one, middle, other = (longitude(corner[0], event["utc"]) for corner in event["corners"])
                            for (a, b), angle in zip(((one, other), (one, middle), (middle, other)), TRIANGLES[event["type"]]):
                                self.assertLessEqual(abs(off(a - b) - angle), TRIANGLE_ORBS[angle])
                        elif event["kind"] == "close":
                            self.assertAlmostEqual(off(where[event["planet1"]] - where[event["planet2"]]), event["orb"], delta=0.01)
                        else:
                            self.assertGreaterEqual(len(event["bodies"]), 4)
        self.assertLessEqual({"retrogrades", "Triangle", "T-square", "Small trine"}, seen)

    def test_stations_come_last_and_conjunctions_before_other_aspects(self):
        weights = {kind: [event["weight"] for event in self.sky if event["kind"] == kind] for kind in ("station", "sign", "phase")}
        self.assertLess(max(weights["station"]), min(weights["sign"] + weights["phase"]))
        aspects = [event for event in self.sky if event["kind"] == "aspect"]
        self.assertGreater(min(event["weight"] for event in aspects if event["type"] == "conjunction"), 6)

    def test_refuses_what_is_no_day(self):
        start = Moment.parse("1961-04-12T00:00:00+00:00")
        for day, end in (("1961-04-12", "1961-04-12"), ("1961-04-12", "1961-05-12"), ("1961-05-12", "1961-04-13")):
            with self.subTest(day=day, end=end), self.assertRaises(ValueError):
                synchronies(day, start, Moment.parse(end + "T00:00:00+00:00"))
        with self.assertRaises(ValueError):
            ask("1961-04-12", "1961-04-13", "draconic")


class EarthTests(unittest.TestCase):
    def test_the_file_is_whole(self):
        events = all_events()
        self.assertGreater(len(events), 5000)
        self.assertEqual(len({event.id for event in events}), len(events))
        for event in events:
            self.assertTrue(re.fullmatch(r"Q\d+", event.id) and event.names[0] and event.begin < event.end, event)
            self.assertEqual(len(event.names), 1 + len(LANGUAGES), event.id)

    def test_known_days(self):
        def titles(day, part="day", language="en"):
            return [event["title"] for event in events_around(day, language)[part]]
        self.assertIn("Vostok 1", " ".join(titles("1961-04-12")))
        self.assertTrue(any("Pearl Harbor" in title for title in titles("1941-12-07")))
        self.assertTrue(any("Перл-Харбор" in title for title in titles("1941-12-07", "day", "ru")))

    def test_what_is_near_is_near(self):
        for day in ("1961-04-12", "1500-01-01", "-000043-03-13", "-003500-01-01"):
            answer = events_around(day)
            for event in answer["near"]:
                away = abs(day_number(event["at"]) - day_number(day))
                self.assertTrue(0 < away <= 3 == answer["within"], event)

    def test_people(self):
        born = people_on_days(day_number("1879-03-14"))["born"]
        self.assertEqual(born[0]["id"], "Q937")
        died = people_on_days(day_number("1914-06-28"))["died"]
        self.assertTrue(all(person["at"] == "1914-06-28" for person in died))
        self.assertEqual(people_on_days(day_number("-003500-01-01")), {"born": [], "died": []})

    def test_the_same_event_of_our_page_is_known(self):
        """The ids in history.json and times.json name events that are in the file, so that nothing stands in the list twice."""
        known = {event.id for event in all_events()}
        for name in ("history.json", "times.json"):
            with open(os.path.join(DATA, name), encoding="utf-8") as source:
                ids = {number for event in json.load(source) for number in event.get("wikidata", [])}
            self.assertTrue(ids)
            self.assertEqual(ids - known, set(), name)


if __name__ == "__main__":
    unittest.main()
