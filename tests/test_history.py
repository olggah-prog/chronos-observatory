import json
import os
import unittest

from astronomy.times import GREGORIAN, JULIAN, julian_day
from city_search import local_utc_offsets
from moments import Moment, parse_local

PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "history.json")
GROUPS = {"war", "politics", "space", "discovery", "disaster"}

# The clock of the source is not the one that the time zone of the place has for that day.
OTHER_CLOCK = {
    "sputnik", "gagarin", "tereshkova",  # Moscow time
    "october-revolution",  # Petrograd had its own time, half an hour behind Moscow, and an hour of summer time
    "tunguska",  # UTC+7 in the source
    "barbarossa",  # German summer time
    "ww2-end-europe",  # Central European Time, though Germany had summer time
}
# Mean time of the place itself; the time zone has that of its main city.
MEAN_TIME = {"columbus", "luther", "us-independence", "krakatoa"}


def seconds(offset):
    parts = [int(part) for part in offset[1:].split(":")]
    return (-1 if offset[0] == "-" else 1) * sum(part * unit for part, unit in zip(parts, (3600, 60, 1)))


class HistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PATH, encoding="utf-8") as source:
            cls.events = json.load(source)
        cls.by_id = {event["id"]: event for event in cls.events}

    def moment(self, event):
        return Moment.parse(event["local"] + ":00" + event["offset"])

    def test_events_are_whole_and_in_order(self):
        self.assertEqual(len(self.by_id), len(self.events))
        moments = [self.moment(event) for event in self.events]
        self.assertEqual(moments, sorted(moments))
        for event in self.events:
            with self.subTest(event=event["id"]):
                self.assertIn(event["group"], GROUPS)
                self.assertIn(event["time"], ("known", "about", "unknown"))
                self.assertTrue(event["title"] and event["note"] and event["source"]["title"])
                self.assertTrue(event["source"]["url"].startswith("https://"))
                if event["time"] == "unknown":
                    self.assertTrue(event["local"].endswith("T12:00"))

    def test_offsets_are_those_of_the_place(self):
        for event in self.events:
            place = event["place"]
            with self.subTest(event=event["id"]):
                if event["id"] in MEAN_TIME:
                    self.assertAlmostEqual(seconds(event["offset"]), place["longitude"] * 240, delta=1)
                elif event["id"] not in OTHER_CLOCK and place["timezone"]:
                    self.assertIn(event["offset"], local_utc_offsets(parse_local(event["local"]), place["timezone"]))

    def test_moments_given_in_utc_by_the_sources(self):
        cases = {
            "gagarin": "1961-04-12T06:07", "sputnik": "1957-10-04T19:28", "tereshkova": "1963-06-16T09:29",
            "moon-landing": "1969-07-20T20:17", "challenger": "1986-01-28T16:39", "pearl-harbor": "1941-12-07T18:18",
            "trinity": "1945-07-16T11:29", "san-francisco": "1906-04-18T13:12", "titanic": "1912-04-15T02:38",
            "tsunami-2004": "2004-12-26T00:58", "ww1-end": "1918-11-11T11:00",
        }
        for event, utc in cases.items():
            with self.subTest(event=event):
                self.assertEqual(self.moment(self.by_id[event]), Moment.parse(utc + ":00+00:00"))

    def test_old_days_are_those_of_the_julian_calendar(self):
        for event, date in {"caesar": (-43, 3, 15), "constantinople": (1453, 5, 29), "columbus": (1492, 10, 12), "luther": (1517, 10, 31)}.items():
            with self.subTest(event=event):
                year, month, day = self.by_id[event]["local"].split("T")[0].rsplit("-", 2)
                self.assertEqual(julian_day(int(year), int(month), int(day), 12, GREGORIAN), julian_day(*date, 12, JULIAN))


if __name__ == "__main__":
    unittest.main()
